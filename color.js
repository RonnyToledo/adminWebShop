import { createClient } from "@supabase/supabase-js";
import { Vibrant } from "node-vibrant/node";
import sharp from "sharp";

const supabase = createClient(
  "https://lwuooleghpdcgnmgubdt.supabase.co",
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx3dW9vbGVnaHBkY2dubWd1YmR0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDY1NTY3MjEsImV4cCI6MjAyMjEzMjcyMX0.dlXYpSUceF_4y1l-TXE6FZ5gsbSTxw_7XfXEk28C5Sk",
);

const BATCH_SIZE = 100;
const CONCURRENCY = 3;
const DRY_RUN = false;

// Extrae el color dominante oscuro de una imagen.
async function getDarkDominantColor(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string") return null;

  try {
    const response = await fetch(imageUrl);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const inputBuffer = Buffer.from(await response.arrayBuffer());

    const buffer = await sharp(inputBuffer)
      .resize(200, 200, {
        fit: "inside",
        withoutEnlargement: true,
      })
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
    console.error("Error extrayendo color:", error.message);
    return null;
  }
}

async function processSite(site) {
  try {
    let selectedImage = null;
    let selectedSource = null;
    let color = null;

    // PRIORIDAD 1: Banner
    if (site.banner?.trim()) {
      color = await getDarkDominantColor(site.banner);

      if (color) {
        selectedImage = site.banner;
        selectedSource = "banner";
      }
    }

    // PRIORIDAD 2: Poster
    if (!color && site.urlPoster?.trim()) {
      color = await getDarkDominantColor(site.urlPoster);

      if (color) {
        selectedImage = site.urlPoster;
        selectedSource = "urlPoster";
      }
    }

    if (!color) {
      console.warn(`Sin color detectable: ${site.slug}`);
      return;
    }

    console.log(`${site.slug} → ${color} (${selectedSource})`);

    if (DRY_RUN) return;

    const { error } = await supabase
      .from("stores")
      .update({ color })
      .eq("id_uuid", site.id_uuid);

    if (error) throw error;

    console.log(`Actualizado: ${site.slug}`);
  } catch (error) {
    console.error(`Error en ${site.slug}:`, error);
  }
}

async function run() {
  console.log("Iniciando actualización de colores de Sitios...");

  let offset = 0;
  let processed = 0;

  while (true) {
    const { data, error } = await supabase
      .from("stores")
      .select("id_uuid,slug,banner_url,poster_url,color")
      .order("id")
      .range(offset, offset + BATCH_SIZE - 1);

    if (error) throw error;

    if (!data?.length) break;

    for (let i = 0; i < data.length; i += CONCURRENCY) {
      const group = data.slice(i, i + CONCURRENCY);

      await Promise.all(group.map((site) => processSite(site)));

      processed += group.length;

      console.log(`Progreso: ${processed} tiendas`);
    }

    offset += data.length;

    if (data.length < BATCH_SIZE) break;
  }

  console.log("Proceso finalizado.");
  console.log(`Tiendas procesadas: ${processed}`);
}

run().catch((error) => {
  console.error("Error general:", error);
  process.exit(1);
});
