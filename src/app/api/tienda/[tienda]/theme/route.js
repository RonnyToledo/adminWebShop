import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";

export async function PUT(request, { params }) {
  let supabase;
  let user;
  try {
    ({ supabase, user } = await requireRouteUser());
  } catch {
    return NextResponse.json({ message: "No autenticado" }, { status: 401 });
  }

  const tienda = (await params).tienda;
  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select("UUID:id_uuid")
    .eq("slug", tienda)
    .maybeSingle();

  if (storeError || !store) {
    return NextResponse.json({ message: "Tienda no encontrada" }, { status: 404 });
  }

  const access = await requireStoreAccess(supabase, user.id, store.id_uuid, "settings");
  if (!access.granted) {
    return NextResponse.json({ message: access.message }, { status: access.status });
  }

  const data = await request.formData();
  const { error } = await supabase
    .from("stores")
    .update({ variable: data.get("variable") })
    .eq("id_uuid", store.id_uuid);

  if (error) {
    console.error(error);
    return NextResponse.json(
      { message: "No se pudo actualizar el tema" },
      { status: 500 },
    );
  }

  return NextResponse.json({ message: "Tema actualizado" });
}
