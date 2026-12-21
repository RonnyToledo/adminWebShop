import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { can } from "@/lib/permissions";
import { DestroyImage, UploadNewImage } from "@/components/globalFunction/imagesMove";

const EVENT_STATUSES = new Set(["draft", "published", "cancelled"]);

function routeError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function readImageFile(formData) {
  const image = formData.get("image");
  if (image === null || image === "") return null;
  if (typeof image === "string" || typeof image.arrayBuffer !== "function") {
    throw routeError("La portada debe ser un archivo de imagen válido.");
  }
  if (!image.type.startsWith("image/")) {
    throw routeError("La portada debe ser un archivo de imagen válido.");
  }
  if (image.size > 10 * 1024 * 1024) {
    throw routeError("La portada debe pesar 10 MB o menos.");
  }
  return image;
}

function errorResponse(error, fallbackStatus = 500) {
  return NextResponse.json(
    { error: error?.message ?? String(error) },
    { status: error?.status ?? fallbackStatus }
  );
}

async function assertStoreFeature(supabase, storeId) {
  const { data, error } = await supabase.rpc("store_has_feature", {
    p_store_id: storeId,
    p_feature_key: "events",
  });
  if (error) throw routeError("No se pudo verificar el plan de la tienda.", 503);
  if (data !== true) throw routeError("Los eventos no están incluidos en el plan activo.", 403);
}

async function assertStoreAccess(supabase, userId, storeId) {
  if (!storeId) throw routeError("La tienda es obligatoria.");

  const { data: membership, error: memberError } = await supabase
    .from("store_members")
    .select("store_id, store_role, active")
    .eq("user_id", userId)
    .eq("store_id", storeId)
    .eq("active", true)
    .maybeSingle();

  if (memberError) throw memberError;
  if (membership) {
    if (can(membership.store_role, "write")) {
      await assertStoreFeature(supabase, storeId);
      return;
    }
    throw routeError("Tu rol no tiene permiso para administrar los eventos.", 403);
  }

  const { data: legacyStore, error: legacyError } = await supabase
    .from("stores")
    .select("UUID:id_uuid")
    .eq("id_uuid", storeId)
    .eq("editor_id", userId)
    .maybeSingle();

  if (legacyError) throw legacyError;
  if (!legacyStore) {
    throw routeError("No tienes acceso a esta tienda.", 403);
  }
  await assertStoreFeature(supabase, storeId);
}

function readDate(value, label, required = false) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    if (required) throw routeError(`${label} es obligatoria.`);
    return null;
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw routeError(`${label} no es válida.`);
  }
  return date.toISOString();
}

function readEventUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw routeError("El enlace del evento no es una URL válida.");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw routeError("El enlace del evento debe usar http o https.");
  }
  return url.toString();
}

async function generateUniqueSlug(supabase, storeId, slugBase, excludeId = null) {
  let slug = slugBase;
  let counter = 1;

  while (true) {
    let query = supabase
      .from("events")
      .select("id")
      .eq("store_id", storeId)
      .eq("slug", slug);
    if (excludeId) query = query.neq("id", excludeId);
    const { data, error } = await query.maybeSingle();

    if (error) throw error;
    if (!data) return slug;

    slug = `${slugBase}_${counter}`;
    counter += 1;
  }
}

async function readEventFields(formData, supabase, storeId, currentId = null) {
  const title = String(formData.get("title") ?? "").trim();
  const slugBase = String(formData.get("slug") ?? "").trim();
  if (!title || !slugBase) {
    throw routeError("El título y el slug son obligatorios.");
  }

  const startsAt = readDate(formData.get("starts_at"), "La fecha de inicio", true);
  const endsAt = readDate(formData.get("ends_at"), "La fecha de fin");
  if (endsAt && new Date(endsAt) <= new Date(startsAt)) {
    throw routeError("La fecha de fin debe ser posterior al inicio.");
  }

  const status = String(formData.get("status") ?? "draft").trim() || "draft";
  if (!EVENT_STATUSES.has(status)) {
    throw routeError("El estado del evento no es válido.");
  }

  return {
    title,
    slug: await generateUniqueSlug(supabase, storeId, slugBase, currentId),
    description: String(formData.get("description") ?? ""),
    location: String(formData.get("location") ?? "").trim() || null,
    event_url: readEventUrl(formData.get("event_url")),
    starts_at: startsAt,
    ends_at: endsAt,
    status,
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req) {
  let uploadedImage = null;
  try {
    const { supabase, user } = await requireRouteUser();
    const formData = await req.formData();
    const storeId = String(formData.get("ui_store") ?? "");
    await assertStoreAccess(supabase, user.id, storeId);

    const fields = await readEventFields(formData, supabase, storeId);
    const img = readImageFile(formData);

    let coverImage = null;
    if (img) {
      const uploadedRes = await UploadNewImage(img);
      coverImage = uploadedRes?.secure_url ?? uploadedRes;
      uploadedImage = uploadedRes?.secure_url ?? null;
    }

    const { data, error } = await supabase
      .from("events")
      .insert({ store_id: storeId, cover_image: coverImage, ...fields })
      .select("*")
      .single();

    if (error) {
      if (uploadedImage) {
        await DestroyImage(uploadedImage).catch((cleanupError) =>
          console.error("Error limpiando portada del evento:", cleanupError)
        );
        uploadedImage = null;
      }
      throw error;
    }

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    if (uploadedImage) {
      await DestroyImage(uploadedImage).catch((cleanupError) =>
        console.error("Error limpiando portada del evento:", cleanupError)
      );
    }
    console.error("POST /event error:", error);
    return errorResponse(error);
  }
}

export async function PATCH(req) {
  let uploadedImage = null;
  try {
    const { supabase, user } = await requireRouteUser();
    const formData = await req.formData();
    const storeId = String(formData.get("ui_store") ?? "");
    const id = String(formData.get("id") ?? "");
    await assertStoreAccess(supabase, user.id, storeId);
    if (!id) throw routeError("El ID del evento es obligatorio.");

    const { data: currentEvent, error: currentError } = await supabase
      .from("events")
      .select("*")
      .eq("id", id)
      .eq("store_id", storeId)
      .maybeSingle();
    if (currentError) throw currentError;
    if (!currentEvent) throw routeError("No se encontró el evento.", 404);

    const fields = await readEventFields(formData, supabase, storeId, id);
    const img = readImageFile(formData);

    let coverImage = currentEvent.cover_image;
    if (img) {
      const uploadedRes = await UploadNewImage(img);
      coverImage = uploadedRes?.secure_url ?? uploadedRes;
      uploadedImage = uploadedRes?.secure_url ?? null;
    } else if (formData.get("remove_image") === "true") {
      coverImage = null;
    }

    const { data, error } = await supabase
      .from("events")
      .update({ ...fields, cover_image: coverImage })
      .eq("id", id)
      .eq("store_id", storeId)
      .select("*")
      .single();

    if (error) throw error;
    if (
      currentEvent.cover_image &&
      currentEvent.cover_image !== coverImage
    ) {
      await DestroyImage(currentEvent.cover_image).catch((cleanupError) =>
        console.error("Error eliminando la portada anterior:", cleanupError)
      );
    }

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    if (uploadedImage) {
      await DestroyImage(uploadedImage).catch((cleanupError) =>
        console.error("Error limpiando portada del evento:", cleanupError)
      );
    }
    console.error("PATCH /event error:", error);
    return errorResponse(error);
  }
}

export async function DELETE(req) {
  try {
    const { supabase, user } = await requireRouteUser();
    const formData = await req.formData();
    const id = String(formData.get("id") ?? "");
    const storeId = String(formData.get("ui_store") ?? "");
    await assertStoreAccess(supabase, user.id, storeId);
    if (!id) throw routeError("El ID del evento es obligatorio.");

    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("id, cover_image")
      .eq("id", id)
      .eq("store_id", storeId)
      .maybeSingle();
    if (eventError) throw eventError;
    if (!event) throw routeError("No se encontró el evento.", 404);

    const { error } = await supabase
      .from("events")
      .delete()
      .eq("id", id)
      .eq("store_id", storeId);
    if (error) throw error;

    if (event.cover_image) {
      await DestroyImage(event.cover_image).catch((cleanupError) =>
        console.error("Error eliminando portada del evento:", cleanupError)
      );
    }

    return NextResponse.json({ data: { id: event.id } }, { status: 200 });
  } catch (error) {
    console.error("DELETE /event error:", error);
    return errorResponse(error);
  }
}