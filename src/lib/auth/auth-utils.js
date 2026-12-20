const AUTH_ORIGINS = new Set([
  "http://localhost:3000",
  "http://localhost:4001",
  "https://adminwebshop.vercel.app",
  "https://www.adminwebshop.vercel.app",
  "https://rouadmin.vercel.app",
  "https://www.rouadmin.vercel.app",
]);

export function safeAuthRedirect(value, fallback = "/") {
  if (typeof value !== "string" || !value || value.includes("\\")) {
    return fallback;
  }

  try {
    let url;
    if (value.startsWith("/")) {
      if (value.startsWith("//")) return fallback;
      url = new URL(value, "https://rouadmin.vercel.app");
      if (url.origin !== "https://rouadmin.vercel.app") return fallback;
    } else {
      url = new URL(value);
      if (!AUTH_ORIGINS.has(url.origin)) return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export function buildAuthCallbackUrl(origin, next, flow) {
  const safeOrigin = AUTH_ORIGINS.has(origin)
    ? origin
    : "https://rouadmin.vercel.app";
  const callbackUrl = new URL("/auth/callback", safeOrigin);
  callbackUrl.searchParams.set("next", safeAuthRedirect(next, "/welcome"));
  callbackUrl.searchParams.set("flow", flow);
  return callbackUrl.toString();
}

export function isMissingSessionError(error) {
  const name = String(error?.name ?? "");
  const code = String(error?.code ?? "").toLowerCase();
  const message = String(error?.message ?? "").toLowerCase();

  return (
    name === "AuthSessionMissingError" ||
    code === "session_missing" ||
    code === "session_not_found" ||
    message.includes("auth session missing") ||
    message.includes("session missing")
  );
}

export function isInvalidSessionError(error) {
  // Un fallo transitorio de refresh nunca debe limpiar cookies aunque venga
  // envuelto en un status HTTP que normalmente se trataría como 401.
  if (isTransientAuthError(error)) return false;

  const status = Number(error?.status);
  const code = String(error?.code ?? "").toLowerCase();
  const message = String(error?.message ?? "").toLowerCase();

  if (isMissingSessionError(error)) return true;

  return (
    [
      "bad_jwt",
      "session_not_found",
      "session_expired",
      "refresh_token_not_found",
      "refresh_token_expired",
      "invalid_refresh_token",
      "user_not_found",
    ].includes(code) ||
    status === 401 ||
    /invalid jwt|jwt expired|session not found|session expired|invalid refresh token|refresh token (?:not found|expired)|user not found/.test(
      message,
    )
  );
}

export function isTransientAuthError(error) {
  const status = Number(error?.status ?? error?.statusCode);
  const code = String(error?.code ?? "").toLowerCase();
  const name = String(error?.name ?? "").toLowerCase();
  const message = String(error?.message ?? "").toLowerCase();
  return (
    code === "refresh_token_already_used" ||
    name === "aborterror" ||
    name.includes("lockacquiretimeout") ||
    status >= 500 ||
    status === 408 ||
    status === 429 ||
    /timeout|timed out|network|failed to fetch|fetch failed|temporar|econn|socket|aborted/.test(
      message,
    )
  );
}

export function classifySignInError(error) {
  const code = String(error?.code ?? "").toLowerCase();
  const message = String(error?.message ?? "").toLowerCase();

  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "EMAIL_NOT_CONFIRMED";
  }

  if (
    ["user_banned", "user_disabled", "user_deactivated"].includes(code) ||
    /banned|disabled|deactivated|suspended/.test(message)
  ) {
    return "ACCOUNT_DISABLED";
  }

  if (isTransientAuthError(error)) return "AUTH_TEMPORARY_ERROR";

  return "BAD_CREDENTIALS";
}
