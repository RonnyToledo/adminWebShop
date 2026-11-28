// src/app/api/proxy-image/route.js
import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { fetchPublicResource } from "@/lib/url-public";

const MAX_BYTES = 10 * 1024 * 1024; // 10MB

export async function POST(request) {
  let supabase;
  let user;
  try {
    ({ supabase, user } = await requireRouteUser());
  } catch {
    return NextResponse.json({ message: "No autenticado" }, { status: 401 });
  }

  // La copia de imágenes ajenas al flujo de subida directa es una acción de
  // administración: exigir membresía activa con permiso de escritura en alguna
  // tienda (o tienda legacy del usuario). No depende del cuerpo.
  const { data: memberships } = await supabase
    .from("store_members")
    .select("store_id, store_role")
    .eq("user_id", user.id)
    .eq("active", true);

  const writeAccess = (memberships ?? []).some((m) =>
    ["owner", "admin", "editor"].includes(m.store_role ?? ""),
  );

  let legacyAccess = writeAccess;
  if (!legacyAccess) {
    const { data: legacyStores } = await supabase
      .from("stores")
      .select("UUID:id_uuid")
      .eq("editor_id", user.id);
    legacyAccess = (legacyStores ?? []).length > 0;
  }

  if (!legacyAccess) {
    return NextResponse.json({ message: "No autorizado" }, { status: 403 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Body inválido" }, { status: 400 });
  }

  const { url } = body ?? {};
  if (!url || typeof url !== "string" || !/^https?:\/\//i.test(url)) {
    return NextResponse.json({ message: "URL inválida" }, { status: 400 });
  }

  try {
    const { buffer, response } = await fetchPublicResource(url, {
      maxBytes: MAX_BYTES,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ImageProxy/1.0)" },
    });

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) {
      return NextResponse.json({ message: "La URL no apunta a una imagen válida" }, { status: 415 });
    }

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { message: err.message || "No se pudo descargar la imagen" },
      { status: 502 },
    );
  }
}
