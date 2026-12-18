import { getDarkDominantColor } from "./get-dark-dominant-color";

export const DEFAULT_ACCENT_COLOR = "#171717";

function cleanUrl(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

/**
 * Orden de preferencia para el color de énfasis de la tienda:
 * 1. urlPoster
 * 2. banner
 */
export function pickStoreAccentImage({ urlPoster, banner }) {
  return cleanUrl(urlPoster) || cleanUrl(banner);
}

/**
 * Resuelve el color de énfasis de la tienda respetando la configuración
 * de /theme:
 * - color_automatic = false → se conserva el color manual.
 * - color_automatic = true  → se extrae del póster (o del banner si no hay).
 */
export async function resolveStoreAccentColor({
  urlPoster,
  banner,
  color,
  color_automatic,
}) {
  const manualColor = cleanUrl(color) || null;

  if (!color_automatic) return manualColor;

  const imageUrl = pickStoreAccentImage({ urlPoster, banner });
  if (!imageUrl) return manualColor;

  const extracted = await getDarkDominantColor(imageUrl);
  return extracted || manualColor;
}
