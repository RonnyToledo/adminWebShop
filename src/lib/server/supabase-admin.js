import "server-only";

import { createClient } from "@supabase/supabase-js";
import { monitoringFetch } from "@/lib/monitoring/capture";

let adminClient;

export function getAdminClient() {
  if (adminClient) return adminClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  }

  adminClient = createClient(url, serviceRoleKey, {
    global: { fetch: monitoringFetch() },
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  return adminClient;
}
