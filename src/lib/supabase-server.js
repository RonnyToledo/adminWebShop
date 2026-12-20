import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { monitoringFetch } from "@/lib/monitoring/capture";
import { createServerAuthFetch } from "@/lib/auth/server-refresh-fetch";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const authFetch = createServerAuthFetch(monitoringFetch());

function assertEnv() {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase env vars are not configured.");
  }
}

export async function createServerSupabase() {
  assertEnv();
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: authFetch },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // En algunos Server Components la escritura de cookies no aplica.
        }
      },
    },
  });
}
