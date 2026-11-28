// lib/storefront.js
// Origen público de la tienda (se comparte en QR, guías y Dashboard).
const DEFAULT_STOREFRONT = "https://roumenu.vercel.app";

export function storefrontOrigin() {
  const fromEnv = process.env.NEXT_PUBLIC_STOREFRONT_URL;
  if (fromEnv && /^https?:\/\//.test(fromEnv)) {
    return fromEnv.replace(/\/$/, "");
  }
  return DEFAULT_STOREFRONT;
}

export function storefrontUrl(sitioweb) {
  if (!sitioweb) return "";
  return `${storefrontOrigin()}/t/${encodeURIComponent(sitioweb)}`;
}
