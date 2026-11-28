import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";

async function productStore(supabase, productId) {
  const { data, error } = await supabase
    .from("products")
    .select("storeId")
    .eq("product_id", productId)
    .maybeSingle();

  if (error || !data) return null;
  return data.storeId;
}

export async function POST(request, { params }) {
  try {
    const { supabase, user } = await requireRouteUser();
    const { specific } = await params;

    const storeId = await productStore(supabase, specific);
    if (!storeId) {
      return NextResponse.json({ message: "Producto no encontrado" }, { status: 404 });
    }

    const access = await requireStoreAccess(supabase, user.id, storeId, "write");
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    const data = await request.formData();
    const nombre = data.get("nombre");
    const valor = data.get("valor");
    const cantidad = data.get("cantidad");

    if (!nombre || valor == null || cantidad == null) {
      return NextResponse.json({ message: "Faltan datos" }, { status: 400 });
    }

    const { data: agg, error: tiendaError } = await supabase
      .from("product_variants")
      .insert([{ nombre, valor, cantidad, UID: specific }])
      .select();

    if (tiendaError) {
      return handleError(tiendaError);
    }

    return NextResponse.json({
      message: "Agregado actualizado correctamente.",
      value: agg,
    });
  } catch (error) {
    console.error("Error en POST /agregado:", error);
    return NextResponse.json(
      { message: "Error al actualizar los agregados" },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const { supabase, user } = await requireRouteUser();
    const { specific } = await params;

    const storeId = await productStore(supabase, specific);
    if (!storeId) {
      return NextResponse.json({ message: "Producto no encontrado" }, { status: 404 });
    }

    const access = await requireStoreAccess(supabase, user.id, storeId, "write");
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    const data = await request.formData();
    const nombre = data.get("nombre");
    const valor = data.get("valor");
    const cantidad = data.get("cantidad");

    const { data: tienda, error: tiendaError } = await supabase
      .from("products")
      .update({ nombre, valor, cantidad, UID: specific })
      .eq("product_id", specific)
      .select();

    if (tiendaError) {
      return handleError(tiendaError);
    }

    return NextResponse.json({
      message: "Agregado actualizado correctamente.",
    });
  } catch (error) {
    console.error("Error en DELETE /agregado:", error);
    return NextResponse.json(
      { message: "Error al actualizar los agregados" },
      { status: 500 },
    );
  }
}

function handleError(error) {
  console.error(error);
  return NextResponse.json(
    { message: error.message || "Ocurrió un error desconocido" },
    { status: 400 },
  );
}
