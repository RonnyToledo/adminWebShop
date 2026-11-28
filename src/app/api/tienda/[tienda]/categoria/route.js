//.\app\api\tienda\[tienda]\categoria\route.js

import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";
import { extractPublicId } from "cloudinary-build-url";
import cloudinary from "@/lib/cloudinary";

async function getAuthenticatedContext() {
  const { supabase, user } = await requireRouteUser();
  return { supabase, user };
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Body inválido" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ message: "Body inválido" }, { status: 400 });
  }

  const storeId = String(body.store_id ?? body.storeId ?? "");
  if (!storeId) {
    return NextResponse.json({ message: "Falta storeId" }, { status: 400 });
  }

  try {
    const { supabase, user } = await getAuthenticatedContext();

    const access = await requireStoreAccess(
      supabase,
      user.id,
      storeId,
      "write",
    );
    if (!access.granted) {
      return NextResponse.json(
        { message: access.message },
        { status: access.status },
      );
    }

    // Forzar siempre la tienda verificada; evitar columnas legacy.
    const { storeId: _sid, store_id: _sid2, ...rest } = body;
    const payload = { ...rest, store_id: storeId };

    const { data: newData, error: tiendaError } = await supabase
      .from("categories")
      .insert([payload])
      .select("*")
      .single();

    if (tiendaError) {
      console.error("Error al crear la categoría:", tiendaError);
      return NextResponse.json(
        { message: "No se pudo crear la categoría" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      message: "Categoría creada correctamente.",
      data: newData,
    });
  } catch (error) {
    console.error("Error en POST /categoria:", error);
    return NextResponse.json(
      { message: "Error al crear la categoría" },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  let categoria = [];
  let UUID;
  try {
    const data = await request.formData();
    categoria = JSON.parse(data.get("categoria") ?? "[]");
    UUID = String(data.get("UUID") ?? "");
  } catch {
    return NextResponse.json({ message: "Body inválido" }, { status: 400 });
  }

  if (!Array.isArray(categoria) || categoria.length === 0) {
    return NextResponse.json(
      { message: "No hay categorías para actualizar" },
      { status: 400 },
    );
  }

  try {
    const { supabase, user } = await getAuthenticatedContext();

    // La ruta devuelve las categorías cambiadas → confinar al store del caller
    let targetStore = UUID;
    if (!targetStore && categoria[0]?.store_id) {
      targetStore = String(categoria[0].store_id);
    }
    if (!targetStore) {
      return NextResponse.json(
        { message: "Falta storeId de la tienda" },
        { status: 400 },
      );
    }

    const access = await requireStoreAccess(
      supabase,
      user.id,
      targetStore,
      "write",
    );
    if (!access.granted) {
      return NextResponse.json(
        { message: access.message },
        { status: access.status },
      );
    }

    // Solo aceptar categorías cuyo storeId coincide con el store verificado
    const sanitized = categoria.filter(
      (cat) => cat && String(cat.store_id ?? targetStore) === targetStore,
    );

    if (sanitized.length === 0) {
      return NextResponse.json(
        { message: "Ninguna categoría pertenece a la tienda indicada." },
        { status: 400 },
      );
    }

    await Promise.all(
      sanitized.map(async (cat) => {
        const { error } = await supabase.from("categories").upsert(cat);
        if (error) {
          console.error(
            `Error al actualizar la categoría ${cat?.id}:`,
            error.message,
          );
        }
      }),
    );

    const { data: categoryNew, error: readError } = await supabase
      .from("categories")
      .select("*")
      .eq("store_id", targetStore);

    if (readError) {
      console.error("Error leyendo categorías:", readError);
      return NextResponse.json(
        {
          message:
            "Categorías actualizadas, pero no se pudo refrescar la lista.",
        },
        { status: 200 },
      );
    }

    return NextResponse.json({
      message: "Categoría y productos actualizados correctamente.",
      data: categoryNew,
    });
  } catch (error) {
    console.error("Error en PUT /categoria:", error);
    return NextResponse.json(
      { message: "Error al actualizar las categorías" },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  let UUID;
  let image;
  try {
    ({ UUID, image } = await request.json());
  } catch {
    return NextResponse.json({ message: "Body inválido" }, { status: 400 });
  }

  if (!UUID) {
    return NextResponse.json(
      { message: "Falta el UUID de la categoría" },
      { status: 400 },
    );
  }

  try {
    const { supabase, user } = await getAuthenticatedContext();

    // La categoría puede ser renombrada y su imagen quedar huérfana si sólo
    // validamos la imagen; primero resolvemos el store de pertenencia.
    const { data: categoryRow, error: lookupError } = await supabase
      .from("categories")
      .select("id, store_id")
      .eq("id", UUID)
      .maybeSingle();

    if (lookupError || !categoryRow) {
      return NextResponse.json(
        { message: "La categoría no existe o no es tuya." },
        { status: 404 },
      );
    }

    const access = await requireStoreAccess(
      supabase,
      user.id,
      categoryRow.store_id,
      "delete",
    );
    if (!access.granted) {
      return NextResponse.json(
        { message: access.message },
        { status: access.status },
      );
    }

    if (image) {
      const publicId = extractPublicId(image);
      try {
        await new Promise((resolve, reject) => {
          cloudinary.uploader.destroy(publicId, (error, result) => {
            if (error) reject(error);
            else resolve(result);
          });
        });
      } catch (error) {
        console.error("Error eliminando imagen:", error);
        return NextResponse.json(
          { message: "No se pudo eliminar la imagen asociada" },
          { status: 400 },
        );
      }
    }

    const { error: deleteError } = await supabase
      .from("categories")
      .delete()
      .eq("id", UUID);

    if (deleteError) {
      console.error("Error eliminando categoría:", deleteError);
      return NextResponse.json(
        { message: "No se pudo eliminar la categoría" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      message: "Categoría y productos actualizados correctamente.",
    });
  } catch (error) {
    console.error("Error en DELETE /categoria:", error);
    return NextResponse.json(
      { message: "Error al eliminar la categoría" },
      { status: 500 },
    );
  }
}
