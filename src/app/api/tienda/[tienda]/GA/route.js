import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";
import { fetchGAData } from "@/lib/ga-utils";

export async function GET(request, { params }) {
  const tienda = (await params).tienda;
  let supabase, user;
  try {
    ({ supabase, user } = await requireRouteUser());
  } catch {
    return NextResponse.json({ message: "No autenticado" }, { status: 401 });
  }

  try {
    const { data: store, error: storeError } = await supabase
      .from("stores")
      .select("UUID:id_uuid")
      .eq("slug", tienda)
      .maybeSingle();

    if (storeError || !store) {
      return NextResponse.json({ message: "Tienda no encontrada" }, { status: 404 });
    }

    const access = await requireStoreAccess(
      supabase,
      user.id,
      store.UUID,
      "analytics",
    );
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    const finishData = await fetchGAData(tienda);
    if (!finishData) {
      return NextResponse.json({ message: "No hay datos disponibles" }, { status: 200 });
    }
    return NextResponse.json(JSON.parse(JSON.stringify(finishData)), {
      status: 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Error al ejecutar el reporte:", String(error));
    return NextResponse.json(
      { message: "Error al ejecutar el reporte" },
      { status: 500 },
    );
  }
}
