// lib/auth/normalize-auth-response.js
// ─── Normalización de expires_at frente a desfase de reloj ───────────────────
// Supabase Auth devuelve expires_at como epoch absoluto de su servidor.
// @supabase/auth-js compara ese valor con Date.now() del cliente. Si el reloj
// local está adelantado (p. ej. ~1 h), el token parece expirar en segundos y
// auth-js renueva en cada petición; la rotación constante del refresh token
// provoca "refresh_token_already_used" y el cierre de la sesión.
//
// Convertimos expires_at a "epoch del reloj local" usando expires_in (duración
// real del token) en el momento de la respuesta. Así el margen de renovación
// se calcula con tiempo transcurrido real, sin depender del reloj del sistema.
// El JWT en sí no se modifica: Supabase sigue validando su exp real.

const AUTH_PATH = /\/auth\/v1\//;

export function normalizeAuthPayload(payload, nowMs = Date.now()) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return payload;
  }
  if (typeof payload.expires_at !== "number") return payload;

  const expiresIn = Number(payload.expires_in);
  if (Number.isFinite(expiresIn) && expiresIn > 0) {
    return {
      ...payload,
      expires_at: Math.floor(nowMs / 1000) + Math.floor(expiresIn),
    };
  }
  return payload;
}

function getRequestInfo(input, init) {
  const rawUrl =
    typeof input === "string"
      ? input
      : typeof URL !== "undefined" && input instanceof URL
        ? input.toString()
        : input?.url ?? "";
  const method = (
    init?.method ??
    (typeof Request !== "undefined" && input instanceof Request
      ? input.method
      : "GET")
  ).toUpperCase();
  return { rawUrl, method };
}

export function createAuthResponseNormalizingFetch(
  baseFetch = globalThis.fetch,
) {
  const fetchImpl = baseFetch.bind(globalThis);

  return async function normalizedAuthFetch(input, init) {
    const response = await fetchImpl(input, init);
    const { rawUrl, method } = getRequestInfo(input, init);

    if (!response.ok || method !== "POST" || !AUTH_PATH.test(rawUrl)) {
      return response;
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("json")) return response;

    let payload;
    try {
      payload = await response.clone().json();
    } catch {
      return response;
    }

    if (
      !payload ||
      typeof payload !== "object" ||
      typeof payload.expires_at !== "number" ||
      typeof payload.access_token !== "string"
    ) {
      return response;
    }

    const normalized = normalizeAuthPayload(payload);
    if (normalized === payload) return response;

    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-encoding");
    return new Response(JSON.stringify(normalized), {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
}
