//.\app\api\tienda\[tienda]\categoria\[uid]\route.js
import { NextResponse } from "next/server";
import cloudinary from "@/lib/cloudinary";
import { extractPublicId } from "cloudinary-build-url";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";
import {
  DestroyImage,
  UploadNewImage,
} from "@/components/globalFunction/imagesMove";

const ALLOWED_TABLES = new Set(["Products", "categories"]);

function formDataToObject(formData) {
  return Object.fromEntries(
    Array.from(formData.entries(), ([key, value]) => {
      if (value instanceof File || value instanceof Blob) {
        return [key, value];
      }

      try {
        return [key, JSON.parse(value)];
      } catch {
        return [key, value];
      }
    }),
  );
}

async function productStore(supabase, productId) {
  const { data, error } = await supabase
    .from("products")
    .select("store_id")
    .eq("product_id", productId)
    .maybeSingle();

  if (error || !data) return null;
  return data.store_id;
}

async function categoryStore(supabase, categoryId) {
  const { data, error } = await supabase
    .from("categories")
    .select("id, store_id")
    .eq("id", categoryId)
    .maybeSingle();

  if (error || !data) return null;
  return data;
}

export async function GET(_request, { params }) {
  try {
    const { supabase, user } = await requireRouteUser();
    const { tienda, uid } = await params;

    if (!ALLOWED_TABLES.has(tienda)) {
      return NextResponse.json({ message: "Tabla no permitida" }, { status: 400 });
    }

    let storeId = null;
    if (tienda === "Products") {
      storeId = await productStore(supabase, uid);
    } else {
      const cat = await categoryStore(supabase, uid);
      storeId = cat?.store_id ?? null;
    }

    if (!storeId) {
      return NextResponse.json({ message: "No encontrado" }, { status: 404 });
    }

    const access = await requireStoreAccess(supabase, user.id, storeId, "read");
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    const query = supabase.from(tienda).select("*");
    const { data } =
      tienda === "Products"
        ? await query.eq("product_id", uid)
        : await query.eq("id", uid);
    return NextResponse.json(data ?? []);
  } catch (error) {
    return NextResponse.json(
      { message: "Error al leer el recurso" },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  const uploadedImages = [];
  try {
    const { supabase, user } = await requireRouteUser();

    const data = await request.formData();
    const object = formDataToObject(data);

    if (!object?.id) {
      return NextResponse.json({ message: "Falta el id de la categoría" }, { status: 400 });
    }

    const category = await categoryStore(supabase, object.id);
    if (!category) {
      return NextResponse.json({ message: "La categoría no existe" }, { status: 404 });
    }

    const access = await requireStoreAccess(supabase, user.id, category.store_id, "write");
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    // Impide cambiar el storeId de la categoría por uno ajeno
    const updatePayload = { ...object };
    delete updatePayload.storeId;

    if (object.newImage && object.newImage !== "undefined") {
      if (!(object.newImage instanceof File) && !(object.newImage instanceof Blob)) {
        return NextResponse.json(
          { message: "newImage no es un archivo válido." },
          { status: 400 },
        );
      }

      const res = await UploadNewImage(object.newImage);
      if (!res?.secure_url) throw new Error("No se pudo subir la imagen");
      uploadedImages.push(res.secure_url);

      delete updatePayload.newImage;

      const { data: tienda, error } = await supabase
        .from("categories")
        .update({ ...updatePayload, image: res.secure_url })
        .eq("id", object.id)
        .eq("store_id", category.store_id)
        .select("*")
        .single();

      if (error) {
        console.error("Error en actualización de categoría:", error);
        throw error;
      }
      if (object.image) await DestroyImage(object.image).catch(() => {});
      return NextResponse.json(tienda);
    }

    delete updatePayload.newImage;

    const { data: tienda, error } = await supabase
      .from("categories")
      .update(updatePayload)
      .eq("id", object.id)
      .eq("store_id", category.store_id)
      .select("*")
      .single();

    if (error) {
      console.error("Error en actualización de categoría:", error);
      return NextResponse.json(
        { message: "No se pudo actualizar la categoría" },
        { status: 400 },
      );
    }
    return NextResponse.json(tienda);
  } catch (error) {
    await Promise.allSettled(uploadedImages.map((url) => DestroyImage(url)));
    console.error("Error en PUT /categoria/[uid]:", error);
    return NextResponse.json(
      { message: "Error al actualizar la categoría" },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  try {
    const { supabase, user } = await requireRouteUser();

    const data = await request.formData();
    const Id = data.get("Id");
    const imageOld = data.get("image");

    const storeId = await productStore(supabase, Id);
    if (!storeId) {
      return NextResponse.json({ message: "Producto no encontrado" }, { status: 404 });
    }

    const access = await requireStoreAccess(supabase, user.id, storeId, "delete");
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    if (imageOld) {
      const publicId = extractPublicId(imageOld);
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

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("product_id", Id)
      .eq("store_id", storeId);

    if (error) {
      console.error(error);
      return NextResponse.json(
        { message: "No se pudo eliminar el producto" },
        { status: 400 },
      );
    }

    return NextResponse.json({ message: "Producto eliminado correctamente." });
  } catch (error) {
    console.error("Error en DELETE /categoria/[uid]:", error);
    return NextResponse.json(
      { message: "Error al eliminar el producto" },
      { status: 500 },
    );
  }
}
