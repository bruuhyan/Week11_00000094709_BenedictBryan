import { Camera } from "expo-camera";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Button,
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import MapView, { Marker, Region, UrlTile } from "react-native-maps";
import { supabase } from "../lib/supabase";

type Coordinates = {
  latitude: number;
  longitude: number;
};

type SavedRecord = {
  id: string;
  photo_url: string;
  latitude: number;
  longitude: number;
  created_at: string;
};

const { height } = Dimensions.get("window");

export default function Index() {
  const [image, setImage] = useState<string | null>(null);
  const [location, setLocation] = useState<Coordinates | null>(null);
  const [markerPosition, setMarkerPosition] = useState<Coordinates | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [savedRecord, setSavedRecord] = useState<SavedRecord | null>(null);

  // ─── AMBIL LOKASI SAAT INI ───────────────────────────────────────────────
  const getCurrentLocation = async (): Promise<Coordinates | null> => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission Denied", "Izin lokasi diperlukan!");
      return null;
    }
    const loc = await Location.getCurrentPositionAsync({});
    return {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
    };
  };

  // ─── OPEN CAMERA ─────────────────────────────────────────────────────────
  const openCamera = async () => {
    const permission = await Camera.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission Denied", "Izin kamera diperlukan!");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
      setSavedRecord(null); // reset record sebelumnya

      // Langsung ambil lokasi saat foto diambil
      const coords = await getCurrentLocation();
      if (coords) {
        setLocation(coords);
        setMarkerPosition(coords);
      }
    }
  };

  // ─── OPEN GALLERY ────────────────────────────────────────────────────────
  const openGallery = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission Denied", "Izin galeri diperlukan!");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
      setSavedRecord(null);

      const coords = await getCurrentLocation();
      if (coords) {
        setLocation(coords);
        setMarkerPosition(coords);
      }
    }
  };

  // ─── SAVE TO GALLERY (lokal) ─────────────────────────────────────────────
  const saveToGallery = async () => {
    if (!image) {
      Alert.alert("Error", "Tidak ada gambar untuk disimpan!");
      return;
    }
    const permission = await MediaLibrary.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission Denied", "Izin galeri diperlukan!");
      return;
    }
    await MediaLibrary.saveToLibraryAsync(image);
    Alert.alert("Berhasil", "Gambar disimpan ke galeri!");
  };

  // ─── UPLOAD KE SUPABASE ───────────────────────────────────────────────────
  const uploadToSupabase = async () => {
    if (!image) {
      Alert.alert("Error", "Pilih gambar terlebih dahulu!");
      return;
    }
    if (!location) {
      Alert.alert("Error", "Lokasi belum didapatkan. Coba ambil foto ulang.");
      return;
    }

    setIsLoading(true);

    try {
      // 1. Baca file sebagai base64
      const base64 = await FileSystem.readAsStringAsync(image, {
        encoding: "base64",
      });

      // 2. Konversi ke ArrayBuffer untuk upload
      const fileName = `photo_${Date.now()}.jpg`;
      const filePath = `uploads/${fileName}`;

      const byteCharacters = atob(base64);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);

      // 3. Upload foto ke Supabase Storage
      const { error: storageError } = await supabase.storage
        .from("photos")
        .upload(filePath, byteArray, {
          contentType: "image/jpeg",
          upsert: false,
        });

      if (storageError) throw storageError;

      // 4. Ambil public URL foto
      const { data: urlData } = supabase.storage
        .from("photos")
        .getPublicUrl(filePath);

      const photoUrl = urlData.publicUrl;

      // 5. Simpan record ke tabel database
      const { data, error: dbError } = await supabase
        .from("photo")
        .insert({
          photo_url: photoUrl,
          latitude: location.latitude,
          longitude: location.longitude,
        })
        .select()
        .single();

      if (dbError) throw dbError;

      setSavedRecord(data);
      Alert.alert(
        "Berhasil!",
        "Foto dan lokasi berhasil disimpan ke Supabase!",
      );
    } catch (error: any) {
      console.error("Upload error:", error);
      Alert.alert("Error", error.message || "Gagal upload ke Supabase");
    } finally {
      setIsLoading(false);
    }
  };

  // ─── MAP REGION ───────────────────────────────────────────────────────────
  const region: Region | undefined = location
    ? {
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }
    : undefined;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* ── HEADER ── */}
      <Text style={styles.title}>Photo + Location Logger</Text>
      <Text style={styles.subtitle}>Benedict Bryan - 00000094709</Text>

      {/* ── TOMBOL KAMERA & GALERI ── */}
      <View style={styles.buttonRow}>
        <View style={styles.button}>
          <Button title="Camera" onPress={openCamera} />
        </View>
        <View style={styles.button}>
          <Button title="Gallery" onPress={openGallery} />
        </View>
      </View>

      {/* ── PREVIEW FOTO ── */}
      {image && (
        <View style={styles.imageContainer}>
          <Image source={{ uri: image }} style={styles.image} />

          <View style={styles.buttonRow}>
            <View style={styles.button}>
              <Button title="Save Local" onPress={saveToGallery} />
            </View>
            <View style={styles.button}>
              {isLoading ? (
                <ActivityIndicator size="small" color="#0000ff" />
              ) : (
                <Button
                  title="Upload Supabase"
                  onPress={uploadToSupabase}
                  color="#22c55e"
                />
              )}
            </View>
          </View>
        </View>
      )}

      {/* ── INFO LOKASI ── */}
      {location && (
        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>📍 Lokasi Foto Diambil</Text>
          <Text style={styles.infoText}>
            Lat: {location.latitude.toFixed(6)}
          </Text>
          <Text style={styles.infoText}>
            Long: {location.longitude.toFixed(6)}
          </Text>
        </View>
      )}

      {/* ── PETA ── */}
      {location && region && (
        <View style={styles.mapContainer}>
          <MapView
            style={styles.map}
            initialRegion={region}
            scrollEnabled={true}
            zoomEnabled={true}
          >
            <UrlTile urlTemplate="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {markerPosition && (
              <Marker
                coordinate={markerPosition}
                title="Lokasi Foto"
                description="Foto diambil di sini"
              />
            )}
          </MapView>
        </View>
      )}

      {/* ── HASIL SIMPAN KE SUPABASE ── */}
      {savedRecord && (
        <View style={styles.savedBox}>
          <Text style={styles.savedTitle}>✅ Tersimpan di Supabase</Text>
          <Text style={styles.savedText}>ID: {savedRecord.id}</Text>
          <Text style={styles.savedText}>
            Waktu: {new Date(savedRecord.created_at).toLocaleString("id-ID")}
          </Text>
          <Text style={styles.savedText} numberOfLines={2}>
            URL: {savedRecord.photo_url}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    padding: 16,
    paddingTop: 60,
    paddingBottom: 40,
    backgroundColor: "#f5f5f5",
  },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 4,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: "#666",
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  button: {
    width: 140,
  },
  imageContainer: {
    alignItems: "center",
    marginBottom: 12,
  },
  image: {
    width: 300,
    height: 220,
    borderRadius: 12,
    marginBottom: 10,
  },
  infoBox: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 12,
    width: "100%",
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  infoTitle: {
    fontWeight: "700",
    fontSize: 14,
    marginBottom: 4,
  },
  infoText: {
    fontSize: 13,
    color: "#444",
  },
  mapContainer: {
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 16,
    elevation: 3,
  },
  map: {
    height: height * 0.35,
    width: "100%",
  },
  savedBox: {
    backgroundColor: "#dcfce7",
    borderRadius: 10,
    padding: 12,
    width: "100%",
    borderWidth: 1,
    borderColor: "#22c55e",
  },
  savedTitle: {
    fontWeight: "700",
    fontSize: 14,
    color: "#15803d",
    marginBottom: 4,
  },
  savedText: {
    fontSize: 12,
    color: "#166534",
    marginTop: 2,
  },
});
