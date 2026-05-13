import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://sqphzgdjwkdrbjmpaser.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcGh6Z2Rqd2tkcmJqbXBhc2VyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgwMjMxNzEsImV4cCI6MjA5MzU5OTE3MX0.udMX6sdFD1yEZItQAGY0dWclm89gYi8y_8VZH3HlXCc";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
