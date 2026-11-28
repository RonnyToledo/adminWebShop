import { Vibrant } from "node-vibrant/node";
import sharp from "sharp";

/**
 * Extrae el color dominante oscuro de una imagen.
 * Devuelve null si la imagen no se puede leer o no tiene una paleta útil,
 * para que el llamador decida si conserva el color anterior.
 */
export async function getDarkDominantColor(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string") return null;

  try {
    const response = await fetch(imageUrl, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const inputBuffer = Buffer.from(arrayBuffer);

    const buffer = await sharp(inputBuffer)
      .resize(200, 200, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();

    const palette = await Vibrant.from(buffer).getPalette();

    return (
      palette.DarkVibrant?.hex ||
      palette.DarkMuted?.hex ||
      palette.Vibrant?.hex ||
      null
    );
  } catch (error) {
    console.error("Error in getDarkDominantColor:", {
      imageUrl,
      error: error?.message ?? error,
    });
    return null;
  }
}
