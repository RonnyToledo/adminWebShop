// lib/supabase.js
// ─── ÚNICO cliente browser para auth/UI. ──────────────────────────────────────

import { createBrowserClient } from "@supabase/ssr";
import { monitoringFetch } from "@/lib/monitoring/capture";
import { buildAuthCallbackUrl } from "@/lib/auth/auth-utils";

const AUTH_RESPONSE_PATH = /\/auth\/v1\//;

function normalizeAuthPayload(payload, nowMs = Date.now()) {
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

function createAuthResponseNormalizingFetch(baseFetch = globalThis.fetch) {
  const fetchImpl = baseFetch.bind(globalThis);
  return async function normalizedAuthFetch(input, init) {
    const response = await fetchImpl(input, init);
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
    if (!response.ok || method !== "POST" || !AUTH_RESPONSE_PATH.test(rawUrl)) {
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

const SESSION_TIMER_STARTED_KEY = "rou.session.startedAt";
const SESSION_TIMER_TICK_MS = 15000;
const SESSION_TIMER_LOG_MS = 60000;

function formatSessionDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function installSessionTimer(client) {
  if (process.env.NODE_ENV !== "development") return;
  if (typeof window === "undefined" || !client?.auth) return;
  if (window.__rouSessionTimerInstalled) return;
  window.__rouSessionTimerInstalled = true;

  const auth = client.auth;
  let wasActive = null;
  let lastExpiresAt = null;
  let lastLogAt = 0;

  const readStoredSession = async () => {
    const raw = await auth.storage.getItem(auth.storageKey).catch(() => null);
    if (!raw) return null;
    if (typeof raw === "object") return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };
  const readStartedAt = () => {
    try {
      const value = Number(window.sessionStorage.getItem(SESSION_TIMER_STARTED_KEY));
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  };
  const writeStartedAt = (value) => {
    try {
      if (value == null) window.sessionStorage.removeItem(SESSION_TIMER_STARTED_KEY);
      else window.sessionStorage.setItem(SESSION_TIMER_STARTED_KEY, String(value));
    } catch {}
  };

  const tick = async () => {
    const session = await readStoredSession();
    const active = Boolean(session?.access_token);
    if (!active) {
      if (wasActive === true) {
        const startedAt = readStartedAt();
        if (startedAt) {
          console.info(`[session-timer] sesión finalizada tras ${formatSessionDuration(Date.now() - startedAt)}`);
        }
        wasActive = false;
        lastExpiresAt = null;
      }
      writeStartedAt(null);
      return;
    }
    const now = Date.now();
    let startedAt = readStartedAt();
    if (!startedAt) {
      startedAt = now;
      writeStartedAt(startedAt);
    }
    const elapsed = now - startedAt;
    const expiresAt = typeof session.expires_at === "number" ? session.expires_at : null;
    const remaining = expiresAt != null ? Math.max(0, Math.round((expiresAt * 1000 - now) / 1000)) : null;
    if (wasActive !== true) {
      console.info(`[session-timer] sesión activa (${session.user?.email ?? "usuario"}) · duración ${formatSessionDuration(elapsed)} · token expira en ${remaining ?? "?"}s`);
      wasActive = true;
      lastLogAt = now;
      lastExpiresAt = expiresAt;
      return;
    }
    if (expiresAt != null && lastExpiresAt != null && expiresAt !== lastExpiresAt) {
      console.info(`[session-timer] token renovado · activa ${formatSessionDuration(elapsed)} · nuevo vencimiento en ${remaining ?? "?"}s`);
      lastExpiresAt = expiresAt;
      lastLogAt = now;
      return;
    }
    lastExpiresAt = expiresAt;
    if (now - lastLogAt >= SESSION_TIMER_LOG_MS) {
      console.info(`[session-timer] activa ${formatSessionDuration(elapsed)} · token expira en ${remaining ?? "?"}s`);
      lastLogAt = now;
    }
  };

  void tick();
  const intervalId = window.setInterval(() => { void tick(); }, SESSION_TIMER_TICK_MS);
  window.addEventListener("pagehide", () => window.clearInterval(intervalId), { once: true });
}

// Singleton: evita instanciar múltiples GoTrueClient en el browser (HMR safe)
let _browserClient = null;

function createAuthError(message, status, code, name = "AuthApiError") {
  const error = new Error(message);
  error.name = name;
  error.status = status;
  error.code = code;
  error.__isAuthError = true;
  return error;
}

/**
 * El refresco de tokens debe tener un único dueño: el servidor (proxy y
 * Route Handlers). @supabase/ssr fuerza autoRefreshToken=true en
 * createBrowserClient, lo que provoca que el ticker del navegador y el proxy
 * usen el mismo refresh token rotativo en paralelo; la petición perdedora
 * recibe un error no reintentable y @supabase/ssr limpia las cookies,
 * cerrando la sesión. Aquí se desactiva el ticker y se delega cualquier
 * renovación al servidor vía GET /api/login (que persiste las cookies).
 */
function installServerOwnedRefresh(client) {
  const auth = client.auth;
  if (!auth) return;

  auth.autoRefreshToken = false;
  try {
    void auth.stopAutoRefresh?.();
  } catch {}

  if (typeof auth._callRefreshToken !== "function") return;

  let pendingRefresh = null;

  // El storage de @supabase/ssr devuelve el JSON serializado de la sesión
  // (string), no el objeto. GoTrueClient lo parsea internamente en
  // getItemAsync; pasar el string a _isValidSession siempre falla y se
  // reportaba un error de renovación aunque el servidor hubiera renovado
  // correctamente. Por eso aquí se parsea antes de validar.
  const readSession = async () => {
    const raw = await auth.storage.getItem(auth.storageKey).catch(() => null);
    if (!raw) return null;
    if (typeof raw === "object") return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  auth._callRefreshToken = async function delegatedRefresh() {
    if (pendingRefresh) return pendingRefresh;

    pendingRefresh = (async () => {
      try {
        const response = await fetch("/api/login", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        if (response.status === 401) {
          await auth._removeSession();
          return {
            data: null,
            error: createAuthError("Sesión expirada", 401, "session_expired"),
          };
        }

        if (!response.ok) {
          return {
            data: null,
            error: createAuthError(
              "No se pudo renovar la sesión",
              503,
              "auth_temporarily_unavailable",
              "AuthRetryableFetchError",
            ),
          };
        }

        const latestSession = await readSession();
        if (latestSession && auth._isValidSession(latestSession)) {
          await auth._notifyAllSubscribers("TOKEN_REFRESHED", latestSession);
          return { data: latestSession, error: null };
        }

        return {
          data: null,
          error: createAuthError(
            "No se pudo renovar la sesión",
            503,
            "auth_temporarily_unavailable",
            "AuthRetryableFetchError",
          ),
        };
      } catch (error) {
        // Un fallo de red no debe cerrar la sesión: devolvemos un error
        // reintentable para que la siguiente validación lo vuelva a intentar.
        return {
          data: null,
          error: createAuthError(
            error?.message || "No se pudo renovar la sesión",
            503,
            "auth_temporarily_unavailable",
            "AuthRetryableFetchError",
          ),
        };
      } finally {
        pendingRefresh = null;
      }
    })();

    return pendingRefresh;
  };
}

/**
 * Devuelve el cliente Supabase para uso en Client Components y funciones cliente.
 * En server-side siempre retorna null — usa getServerSupabase() en su lugar.
 */
export function getSupabaseClient() {
  if (typeof window === "undefined") return null;
  if (!_browserClient) {
    _browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        global: {
          fetch: createAuthResponseNormalizingFetch(monitoringFetch()),
        },
      },
    );
    installServerOwnedRefresh(_browserClient);
    installSessionTimer(_browserClient);
  }
  return _browserClient;
}

// ─── authService ─────────────────────────────────────────────────────────────
// Todas las operaciones de auth van por la API Route (/api/login) para que
// las cookies de sesión se establezcan correctamente en el servidor.
export const authService = {
  /** Obtener usuario actual (server verifica la cookie) */
  async getCurrentUser() {
    try {
      const res = await fetch("/api/login", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  },

  /**
   * Revalida la sesión contra el servidor sin confundir un error transitorio
   * con un cierre de sesión real.
   * @returns {Promise<{ status: "authenticated" | "unauthenticated" | "transient" }>}
   */
  async checkSession() {
    try {
      const res = await fetch("/api/login", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      if (res.ok) return { status: "authenticated" };
      if (res.status === 401) return { status: "unauthenticated" };
      return { status: "transient" };
    } catch {
      return { status: "transient" };
    }
  },

  /** Iniciar sesión */
  async signIn(email, password) {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      credentials: "include",
    });
    const data = await res.json();
    if (!res.ok) {
      throw Object.assign(
        new Error(data.message || "Error al iniciar sesión"),
        { code: data.code, status: res.status },
      );
    }
    return data;
  },

  /** Iniciar sesión o registrarse mediante Google */
  async signInWithGoogle(next = "/") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase no está disponible");

    const redirectUrl = buildAuthCallbackUrl(
      window.location.origin,
      next,
      "oauth",
    );
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectUrl },
    });

    if (error) throw error;
  },

  /** Registrarse */
  async signUp(email, password, metadata = {}, next = "/welcome") {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error("Supabase no está disponible");
    return supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: buildAuthCallbackUrl(
          window.location.origin,
          next,
          "signup",
        ),
        data: metadata,
      },
    });
  },

  /** Cerrar sesión */
  async signOut() {
    const res = await fetch("/api/login", {
      method: "DELETE",
      credentials: "include",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Error al cerrar sesión");
    return data;
  },

  /**
   * Suscribirse a cambios de sesión en el browser (login / logout / token refresh).
   * Retorna la función de unsubscribe para usar en useEffect cleanup.
   *
   * @example
   * useEffect(() => {
   *   return authService.onAuthStateChange((user) => setUser(user));
   * }, []);
   */
  onAuthStateChange(callback) {
    const supabase = getSupabaseClient();
    if (!supabase) return () => {};
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      callback(session?.user ?? null, event);
    });
    return () => subscription.unsubscribe();
  },
};
