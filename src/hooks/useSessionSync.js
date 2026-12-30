"use client";

import { useEffect, useCallback, useRef } from "react";

/**
 * Hook para sincronizar estado de sesión periódicamente
 * Valida cada 5 minutos si las cookies son aún válidas
 * Si no son válidas, las limpia proactivamente
 *
 * Uso:
 * ```javascript
 * export default function MyComponent() {
 *   useSessionSync();
 *   return <div>...</div>;
 * }
 * ```
 */
export function useSessionSync(options = {}) {
  const {
    interval = 5 * 60 * 1000, // 5 minutos
    onSessionInvalid = null,
    enabled = true,
  } = options;

  const intervalRef = useRef(null);
  const lastCheckRef = useRef(0);
  const invalidNotifiedRef = useRef(false);
  const validationRequestRef = useRef(null);
  const enabledRef = useRef(enabled);
  const onSessionInvalidRef = useRef(onSessionInvalid);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    onSessionInvalidRef.current = onSessionInvalid;
  }, [onSessionInvalid]);

  const validateSession = useCallback(() => {
    if (!enabledRef.current) return Promise.resolve(true);

    if (validationRequestRef.current) return validationRequestRef.current;

    const now = Date.now();

    // Evitar múltiples validaciones simultáneas
    if (now - lastCheckRef.current < 1000) {
      return Promise.resolve(true);
    }

    lastCheckRef.current = now;

    validationRequestRef.current = (async () => {
      try {
        const response = await fetch("/api/login", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        if (response.ok) {
          invalidNotifiedRef.current = false;
          return true;
        }

        if (response.status === 401) {
          for (let attempt = 1; attempt <= 3; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 1000));
            const retry = await fetch("/api/login", {
              method: "GET",
              credentials: "include",
              cache: "no-store",
            });
            if (retry.ok) {
              invalidNotifiedRef.current = false;
              return true;
            }
            if (retry.status !== 401) return true;
          }

          console.warn(
            "[useSessionSync] Sesión inválida confirmada por el servidor.",
          );

          if (!invalidNotifiedRef.current && onSessionInvalidRef.current) {
            invalidNotifiedRef.current = true;
            onSessionInvalidRef.current();
          }

          return false;
        }

        return true;
      } catch (error) {
        // Un fallo de red/timeout no demuestra que la sesión haya expirado.
        // Mantener el estado actual evita expulsar al usuario por una validación
        // temporalmente imposible; la siguiente comprobación volverá a intentar.
        console.warn("[useSessionSync] Validación temporalmente no disponible:", error);
        return true;
      } finally {
        validationRequestRef.current = null;
      }
    })();

    return validationRequestRef.current;
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    // Validación inicial
    validateSession();

    // Configurar validación periódica
    intervalRef.current = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      validateSession();
    }, interval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [enabled, interval, validateSession]);

  // Expone función para validación manual
  return { validateSession };
}

/**
 * Hook para escuchar cambios de visibilidad de la página
 * Valida sesión cuando el usuario vuelve a la página
 */
export function useSessionSyncOnVisibility(options = {}) {
  const { validateSession } = useSessionSync({
    interval: 5 * 60 * 1000, // 5 minutos: renovación preventiva en servidor
    onSessionInvalid: options.onSessionInvalid,
    enabled: options.enabled ?? true,
  });

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        validateSession();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [validateSession]);
}

/**
 * Hook para limpiar cookies cuando el usuario se desconecta
 */
export function useSessionCleanup() {
  const clearSessionCookies = useCallback(() => {
    // Limpiar todas las cookies de sesión de Supabase (incluye chunks) y las
    // cookies legacy de versiones anteriores.
    const namesToClear = new Set(["sb-access-token", "sb-refresh-token"]);

    try {
      document.cookie.split(";").forEach((entry) => {
        const name = entry.split("=")[0]?.trim();
        if (
          name &&
          name.startsWith("sb-") &&
          (name.includes("-auth-token") ||
            name.includes("-auth-token-code-verifier"))
        ) {
          namesToClear.add(name);
        }
      });
    } catch {}

    try {
      namesToClear.forEach((name) => {
        document.cookie = `${name}=; path=/; max-age=0`;
      });
    } catch {}

    // Limpiar localStorage si se usa para state
    try {
      localStorage.removeItem("auth");
      localStorage.removeItem("user");
    } catch (e) {
      // localStorage puede no estar disponible
    }
  }, []);

  return { clearSessionCookies };
}

/**
 * Hook completo que maneja sincronización + visibilidad + limpieza
 */
export function useComprehensiveSessionSync(options = {}) {
  const { onSessionInvalid } = options;

  const sessionSync = useSessionSync({
    onSessionInvalid,
  });

  const sessionCleanup = useSessionCleanup();

  useSessionSyncOnVisibility();

  return {
    validateSession: sessionSync.validateSession,
    clearSessionCookies: sessionCleanup.clearSessionCookies,
  };
}
