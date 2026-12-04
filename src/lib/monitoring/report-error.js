"use client";

const SOURCE = "rouadmin";
const recentFingerprints = new Set();

function normalizeError(value) {
  if (value instanceof Error) {
    return { message: value.message || value.name, stack: value.stack };
  }
  if (typeof value === "string") return { message: value };
  try {
    return { message: JSON.stringify(value) };
  } catch {
    return { message: "Unknown client error" };
  }
}

export function reportError(value, context = {}, accessToken = null) {
  if (typeof window === "undefined") return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return;

  const normalized = normalizeError(value);
  const message = normalized.message.slice(0, 2000);
  const fingerprint = `${context.error_type ?? "CLIENT_ERROR"}|${message}|${normalized.stack?.split("\n")[1] ?? ""}`;
  if (recentFingerprints.has(fingerprint)) return;
  recentFingerprints.add(fingerprint);
  if (recentFingerprints.size > 50) {
    const first = recentFingerprints.values().next().value;
    if (first) recentFingerprints.delete(first);
  }

  const payload = {
    error_type: context.error_type ?? "CLIENT_ERROR",
    severity: context.severity ?? "ERROR",
    message,
    stack_trace: normalized.stack?.slice(0, 12000),
    source: SOURCE,
    environment: process.env.NODE_ENV,
    store_id: context.store_id,
    route: context.route ?? window.location.pathname,
    method: context.method ?? "CLIENT",
    metadata: context.metadata ?? {},
    occurred_at: new Date().toISOString(),
  };

  void fetch(`${url.replace(/\/$/, "")}/functions/v1/error-ingest`, {
    method: "POST",
    mode: "cors",
    credentials: "omit",
    keepalive: true,
    headers: {
      "Content-Type": "application/json",
      apikey: anonKey,
      Authorization: `Bearer ${accessToken || anonKey}`,
    },
    body: JSON.stringify(payload),
  }).catch(() => {});
}
