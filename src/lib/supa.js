// lib/supa.js
// Alias de compatibilidad para Client Components.
// En servidor devuelve null: usar createServerSupabase() por petición.

import { getSupabaseClient } from "@/lib/supabase";

export function createClient() {
  return getSupabaseClient();
}

export const supabase = getSupabaseClient();
