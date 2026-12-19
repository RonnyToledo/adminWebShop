// lib/auth/session-timer.js
// ─── Medidor de duración de sesión activa (solo desarrollo) ──────────────────
// Registra en consola cuánto lleva activa la sesión, cuándo se renueva el
// access token y cuánto duró al finalizar. Es pasivo: sólo lee las cookies de
// sesión, no dispara peticiones ni renovaciones.

const STARTED_KEY = "rou.session.startedAt";
const TICK_MS = 15_000;
const LOG_EVERY_MS = 60_000;

function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

async function readSession(auth) {
  const raw = await auth.storage.getItem(auth.storageKey).catch(() => null);
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readStartedAt() {
  try {
    const value = Number(window.sessionStorage.getItem(STARTED_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeStartedAt(value) {
  try {
    if (value == null) window.sessionStorage.removeItem(STARTED_KEY);
    else window.sessionStorage.setItem(STARTED_KEY, String(value));
  } catch {
    // sessionStorage no disponible
  }
}

export function installSessionTimer(client) {
  if (process.env.NODE_ENV !== "development") return;
  if (typeof window === "undefined" || !client?.auth) return;

  const auth = client.auth;
  let wasActive = null;
  let lastExpiresAt = null;
  let lastLogAt = 0;

  const tick = async () => {
    const session = await readSession(auth);
    const active = Boolean(session?.access_token);

    if (!active) {
      if (wasActive === true) {
        const startedAt = readStartedAt();
        if (startedAt) {
          console.info(
            `[session-timer] sesión finalizada tras ${formatDuration(Date.now() - startedAt)}`,
          );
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
    const expiresAt =
      typeof session.expires_at === "number" ? session.expires_at : null;
    const remaining =
      expiresAt != null
        ? Math.max(0, Math.round((expiresAt * 1000 - now) / 1000))
        : null;

    if (wasActive !== true) {
      console.info(
        `[session-timer] sesión activa (${session.user?.email ?? "usuario"}) · duración registrada ${formatDuration(elapsed)} · token expira en ${remaining ?? "?"}s`,
      );
      wasActive = true;
      lastLogAt = now;
      lastExpiresAt = expiresAt;
      return;
    }

    if (expiresAt != null && lastExpiresAt != null && expiresAt !== lastExpiresAt) {
      console.info(
        `[session-timer] token renovado · activa ${formatDuration(elapsed)} · nuevo vencimiento en ${remaining ?? "?"}s`,
      );
      lastExpiresAt = expiresAt;
      lastLogAt = now;
      return;
    }
    lastExpiresAt = expiresAt;

    if (now - lastLogAt >= LOG_EVERY_MS) {
      console.info(
        `[session-timer] activa ${formatDuration(elapsed)} · token expira en ${remaining ?? "?"}s`,
      );
      lastLogAt = now;
    }
  };

  void tick();
  const intervalId = window.setInterval(() => {
    void tick();
  }, TICK_MS);
  window.addEventListener(
    "pagehide",
    () => window.clearInterval(intervalId),
    { once: true },
  );
}
