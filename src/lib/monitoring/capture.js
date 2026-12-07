const recentReports = new Map();
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function cleanText(value, maxLength) {
  return String(value)
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted]")
    .replace(/\b(password|secret|token|api[_-]?key)\s*[:=]\s*[^,\s;]+/gi, "$1=[redacted]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[redacted ip]")
    .replace(/([?&][^=\s#]+)=([^&#\s]*)/g, "$1=[redacted]")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .slice(0, maxLength);
}

function cleanMetadata(value, depth = 0) {
  if (depth > 3) return "[truncated]";
  if (typeof value === "string") return cleanText(value, 500);
  if (typeof value === "number" || typeof value === "boolean" || value === null) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) => cleanMetadata(item, depth + 1));
  }
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 20)
        .map(([key, item]) => [
          cleanText(key, 80),
          /(password|secret|token|authorization|cookie|email|phone|address|user_id|ip_address|^ip$)/i.test(key)
            ? "[redacted]"
            : cleanMetadata(item, depth + 1),
        ]),
    );
  }
  return String(value);
}

function splitError(error) {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack };
  }
  let message;
  try {
    message =
      typeof error === "string"
        ? error
        : JSON.stringify(error) ?? String(error);
  } catch {
    message = Object.prototype.toString.call(error);
  }
  return {
    name: typeof error,
    message,
    stack: undefined,
  };
}

export function buildErrorPayload(error, context = {}) {
  const parts = splitError(error);
  const route =
    context.route ??
    (typeof window !== "undefined" ? window.location.pathname : undefined);
  const requestId =
    context.request_id ??
    (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : undefined);

  return {
    error_type: cleanText(context.error_type ?? parts.name ?? "Error", 120),
    severity: context.severity ?? "ERROR",
    message: cleanText(parts.message || "Unknown error", 4000),
    ...(context.stack_trace
      ? { stack_trace: cleanText(context.stack_trace, 12000) }
      : parts.stack
        ? { stack_trace: cleanText(parts.stack, 12000) }
        : {}),
    source: "rouadmin",
    environment: cleanText(
      process.env.NEXT_PUBLIC_VERCEL_ENV ??
        process.env.NODE_ENV ??
        "production",
      40,
    ),
    ...(context.store_id && UUID_PATTERN.test(context.store_id)
      ? { store_id: context.store_id }
      : {}),
    ...(route ? { route: cleanText(route.split("?")[0], 300) } : {}),
    ...(context.method ? { method: cleanText(context.method, 12) } : {}),
    ...(requestId ? { request_id: cleanText(requestId, 120) } : {}),
    metadata: cleanMetadata(context.metadata ?? {}),
  };
}

function wasRecentlyReported(payload) {
  const now = Date.now();
  for (const [key, time] of recentReports) {
    if (now - time > 60_000) recentReports.delete(key);
  }
  const key = `${payload.source}|${payload.error_type}|${payload.message}|${payload.route ?? ""}`;
  const previous = recentReports.get(key);
  if (previous && now - previous < 2_000) return true;
  if (recentReports.size >= 1000) {
    const oldest = recentReports.keys().next().value;
    if (oldest) recentReports.delete(oldest);
  }
  recentReports.set(key, now);
  return false;
}

export async function forwardErrorPayload(payload, forwardedIp) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Missing Supabase monitoring configuration.");

  const headers = new Headers({
    "Content-Type": "application/json",
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  });
  if (forwardedIp && /^[0-9a-f:.]{2,45}$/i.test(forwardedIp)) {
    headers.set("x-real-ip", forwardedIp);
    headers.set("x-forwarded-for", forwardedIp);
  }

  const response = await fetch(
    `${url.replace(/\/$/, "")}/functions/v1/error-ingest`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    },
  );
  if (!response.ok) {
    throw new Error(`Supabase error-ingest returned HTTP ${response.status}.`);
  }
}

export async function captureServerError(error, context = {}) {
  const payload = buildErrorPayload(error, context);
  if (wasRecentlyReported(payload)) return;
  try {
    await forwardErrorPayload(payload);
  } catch (reportError) {
    console.error("[monitoring] Server error could not be reported:", reportError);
  }
}

export function reportError(error, context = {}) {
  const payload = buildErrorPayload(error, context);
  if (typeof window === "undefined") {
    void captureServerError(error, context);
    return;
  }
  if (wasRecentlyReported(payload)) return;

  void fetch("/api/monitoring/ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    keepalive: true,
  })
    .then((response) => {
      if (!response.ok) {
        console.warn(`[monitoring] Browser error report failed: HTTP ${response.status}.`);
      }
    })
    .catch((sendError) => {
      console.warn("[monitoring] Browser error report could not be sent:", sendError);
    });
}

export function monitoringFetch() {
  const baseFetch = globalThis.fetch.bind(globalThis);
  return async (input, init) => {
    const request = input instanceof Request ? input : null;
    const rawUrl =
      typeof input === "string" ? input : request?.url ?? String(input);
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    let endpoint = "/";
    try {
      endpoint = new URL(rawUrl, "https://supabase.local").pathname;
    } catch {
      endpoint = "/";
    }

    const isSignupRequest =
      method === "POST" && endpoint.endsWith("/auth/v1/signup");
    const startedAt = Date.now();

    try {
      const response = await baseFetch(input, init);
      if (isSignupRequest && process.env.NODE_ENV !== "production") {
        console.info("[auth/signup] HTTP response", {
          status: response.status,
          durationMs: Date.now() - startedAt,
          requestId:
            response.headers.get("sb-request-id") ??
            response.headers.get("x-request-id") ??
            response.headers.get("cf-ray"),
          errorCode: response.headers.get("x-sb-error-code"),
        });
      }
      return response;
    } catch (error) {
      if (isSignupRequest && process.env.NODE_ENV !== "production") {
        console.warn("[auth/signup] Network failure", {
          durationMs: Date.now() - startedAt,
          name: typeof error?.name === "string" ? error.name : "UnknownError",
        });
      }

      if (!(error instanceof Error && error.name === "AbortError")) {
        reportError(error, {
          error_type: "SUPABASE_NETWORK_ERROR",
          metadata: {
            service: "supabase",
            endpoint,
            method: init?.method ?? request?.method ?? "GET",
          },
        });
      }
      throw error;
    }
  };
}
