// lib/supa.js
// ─── Alias de compatibilidad para llamadas legadas ─────────────────────────────
// Mantener un ÚNICO cliente browser (lib/supabase.js) evita dos GoTrueClient
// compitiendo por el mismo storage y causando desincronización de sesiones.

import { getSupabaseClient } from "@/lib/supabase";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { monitoringFetch } from "@/lib/monitoring/capture";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let serverClient = null;

function getEnv() {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase env vars are not configured.");
  }
}

export function createClient() {
  getEnv();

  if (typeof window === "undefined") {
    if (!serverClient) {
      serverClient = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
        global: { fetch: monitoringFetch() },
      });
    }
    return serverClient;
  }

  return getSupabaseClient();
}

export const supabase = createClient();
