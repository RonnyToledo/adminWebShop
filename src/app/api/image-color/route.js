import { NextResponse } from "next/server";
import { getDarkDominantColor } from "@/lib/color/get-dark-dominant-color";
import { createRouteSupabase } from "@/lib/route-handler-auth";

// Puerto de la API de rouMenu para que el admin también pueda resolver el
// color de énfasis de una imagen (póster/banner o foto de producto).
export async function POST(req) {
  try {
    const { imageUrl, shop } = await req.json();

    if (!imageUrl || typeof imageUrl !== "string") {
      return NextResponse.json(
        { error: "imageUrl is required" },
        { status: 400 },
      );
    }

    let storedColor = null;
    let colorAutomatic = false;

    if (shop) {
      const supabase = await createRouteSupabase();
      const { data, error } = await supabase
        .from("public_stores")
        .select("colorAutomatic,color")
        .eq("slug", shop)
        .maybeSingle();

      if (error) {
        console.error("Error fetching store color settings:", error);
      }

      storedColor = data?.color ?? null;
      colorAutomatic = !!data?.colorAutomatic;
    }

    if (colorAutomatic) {
      const darkColor = await getDarkDominantColor(imageUrl);
      if (darkColor) return NextResponse.json({ darkColor });
    }

    return NextResponse.json({
      darkColor: storedColor || "#171717",
    });
  } catch (error) {
    console.error("Error extracting color:", error);
    return NextResponse.json(
      { error: "Could not extract color" },
      { status: 500 },
    );
  }
}
