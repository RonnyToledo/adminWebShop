// lib/auth/server-refresh-fetch.js
// ─── Deduplicación de refresh tokens en servidor ─────────────────────────────
// @supabase/auth-js renueva la sesión durante getSession/getUser/getClaims
// cuando el access token está dentro del margen de expiración. Varias
// peticiones paralelas (RSC, Server Actions, prefetch, Route Handlers) pueden
// llegar con la misma cookie y disparar refresh simultáneos con el mismo
// refresh token rotativo; la petición perdedora recibe un error no reintentable
// y @supabase/ssr limpia las cookies en su respuesta, cerrando la sesión.
//
// Este wrapper comparte la respuesta de un refresh en curso entre las
// peticiones del mismo proceso y reutiliza durante unos segundos el resultado
// exitoso para peticiones que aún traen la cookie anterior.

const REFRESH_CACHE_TTL_MS = 10_000;
const MAX_ENTRIES = 200;
const STORE_KEY = "__rou_auth_refresh_store__";

function getStore() {
  const existing = globalThis[STORE_KEY];
  if (existing) return existing;
  const store = { inflight: new Map(), recent: new Map() };
  globalThis[STORE_KEY] = store;
  return store;
}

const { inflight, recent } = getStore();

function isRefreshTokenRequest(input, init) {
  const url =
    typeof input === "string"
      ? input
      : typeof URL !== "undefined" && input instanceof URL
        ? input.toString()
        : input?.url;
  if (!url) return false;

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  return (
    parsed.pathname.endsWith("/token") &&
    parsed.searchParams.get("grant_type") === "refresh_token"
  );
}

function getRefreshTokenKey(input, init) {
  const body = init?.body;
  if (typeof body !== "string") return null;
  try {
    const parsed = JSON.parse(body);
    return typeof parsed?.refresh_token === "string"
      ? parsed.refresh_token
      : null;
  } catch {
    return null;
  }
}

function toResult(response, body) {
  const headers = [];
  response.headers.forEach((value, key) => {
    headers.push([key, value]);
  });
  return {
    status: response.status,
    statusText: response.statusText,
    headers,
    body,
  };
}

function fromResult(result) {
  const hasBody = result.body !== "" && ![204, 205, 304].includes(result.status);
  return new Response(hasBody ? result.body : null, {
    status: result.status,
    statusText: result.statusText,
    headers: result.headers,
  });
}

function pruneRecent(now) {
  for (const [key, entry] of recent) {
    if (entry.expiresAt <= now) recent.delete(key);
  }
  while (recent.size > MAX_ENTRIES) {
    const oldestKey = recent.keys().next().value;
    if (!oldestKey) break;
    recent.delete(oldestKey);
  }
}

import { createAuthResponseNormalizingFetch } from "./normalize-auth-response.js";

export function createServerAuthFetch(baseFetch = globalThis.fetch) {
  const fetchImpl = createAuthResponseNormalizingFetch(baseFetch);

  return async function serverAuthFetch(input, init) {
    const method = (
      init?.method ??
      (typeof Request !== "undefined" && input instanceof Request
        ? input.method
        : "GET")
    ).toUpperCase();

    if (method !== "POST" || !isRefreshTokenRequest(input, init)) {
      return fetchImpl(input, init);
    }

    const key = getRefreshTokenKey(input, init);
    if (!key) return fetchImpl(input, init);

    const now = Date.now();
    const cached = recent.get(key);
    if (cached && cached.expiresAt > now) {
      return fromResult(cached.result);
    }
    if (cached) recent.delete(key);

    let pending = inflight.get(key);
    if (!pending) {
      pending = (async () => {
        const response = await fetchImpl(input, init);
        const body = await response.text();
        const result = toResult(response, body);
        if (response.ok) {
          recent.set(key, {
            expiresAt: Date.now() + REFRESH_CACHE_TTL_MS,
            result,
          });
          pruneRecent(Date.now());
        }
        return result;
      })();
      inflight.set(key, pending);
      pending
        .catch(() => {})
        .finally(() => {
          if (inflight.get(key) === pending) inflight.delete(key);
        });
    }

    const result = await pending;
    return fromResult(result);
  };
}
