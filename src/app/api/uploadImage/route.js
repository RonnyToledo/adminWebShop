// app/api/upload/route.js
import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import {
  DestroyImage,
  UploadNewImage,
} from "@/components/globalFunction/imagesMove";

async function authorizeUpload(supabase, userId) {
  const { data: memberships, error } = await supabase
    .from("store_members")
    .select("store_id, store_role")
    .eq("user_id", userId)
    .eq("active", true);

  if (error) return false;
  if ((memberships ?? []).length > 0) return true;

  const { data: legacyStores } = await supabase
    .from("stores")
    .select("UUID:id_uuid")
    .eq("editor_id", userId);
  return (legacyStores ?? []).length > 0;
}

export async function POST(req) {
  try {
    let supabase;
    let user;
    try {
      ({ supabase, user } = await requireRouteUser());
    } catch {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const allowed = await authorizeUpload(supabase, user.id);
    if (!allowed) {
      return NextResponse.json({ error: "No tienes acceso a ninguna tienda" }, { status: 403 });
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!file) return NextResponse.json({ error: "no file" }, { status: 400 });

    // Validaciones de tipo y tamaño
    const fileType = file.type || "";
    if (!fileType.startsWith("image/")) {
      return NextResponse.json({ error: "Solo se aceptan imágenes" }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "La imagen supera el límite de 10 MB" }, { status: 400 });
    }

    const result = await UploadNewImage(file);
    return NextResponse.json(result);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "No se pudo subir la imagen" }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    let supabase;
    let user;
    try {
      ({ supabase, user } = await requireRouteUser());
    } catch {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const allowed = await authorizeUpload(supabase, user.id);
    if (!allowed) {
      return NextResponse.json({ error: "No tienes acceso a ninguna tienda" }, { status: 403 });
    }

    const formData = await req.formData();
    const img = formData.get("img");

    if (!img) return NextResponse.json({ error: "no img" }, { status: 400 });

    const result = await DestroyImage(img);
    return NextResponse.json(result);
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "No se pudo borrar la imagen" }, { status: 500 });
  }
}
