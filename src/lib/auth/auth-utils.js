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

export function isTransientAuthError(error) {
  const message = String(error?.message ?? "").toLowerCase();
  return (
    Number(error?.status) >= 500 ||
    /timeout|network|failed to fetch|fetch failed|temporar/.test(message)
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
