//src\app\api\tienda\[tienda]\products\route.js
import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import {
  DestroyImage,
  UploadNewImage,
} from "@/components/globalFunction/imagesMove";
import { askGemini } from "@/lib/gemini-server";
import { getDarkDominantColor } from "@/lib/color/get-dark-dominant-color";
import { requireStoreAccess } from "@/lib/store-membership";
import { matchesProductDescription } from "@/lib/product-description";
import { mapProduct } from "@/lib/schema-compat";

const FORCE_PRICE_MODES = new Set(["default", "fixed", "disabled"]);

// Máximo de imágenes adicionales por variante (separadas de la imagen principal).
const MAX_VARIANT_SECONDARY_IMAGES = 3;

/**
 * Calcula y adjunta el color de énfasis de cada variante a partir de su
 * imagen. En creación se recalcula siempre; en edición solo cuando la imagen
 * cambió o la variante todavía no tiene color guardado.
 */
async function withVariantColors(variants, previousById = null) {
  return Promise.all(
    variants.map(async (variant) => {
      const image =
        typeof variant.image === "string" ? variant.image.trim() : "";
      const previous = previousById?.get(variant.id) ?? null;
      const previousColor = variant.color ?? previous?.color ?? null;

      if (!image) {
        return { ...variant, color: null };
      }

      const imageChanged = !previous || image !== (previous.image ?? "");
      if (!imageChanged && previousColor) {
        return { ...variant, color: previousColor };
      }

      const extracted = await getDarkDominantColor(image);
      return {
        ...variant,
        color: extracted || previousColor || null,
      };
    }),
  );
}

function sanitizeForcePrice(raw) {
  if (!raw || typeof raw !== "object") return {};
  const clean = {};
  for (const [monedaId, cfg] of Object.entries(raw)) {
    if (!cfg || typeof cfg !== "object") continue;
    const mode = cfg.mode;
    if (!FORCE_PRICE_MODES.has(mode) || mode === "default") continue;
    if (mode === "disabled") {
      clean[monedaId] = { mode: "disabled" };
      continue;
    }
    // mode === "fixed"
    const value = Number(cfg.value);
    if (!Number.isFinite(value) || value <= 0) continue;
    clean[monedaId] = { mode: "fixed", value };
  }
  return clean;
}
const parseJSONOr = (value, fallback) => {
  if (value == null || value === "") return fallback;
  if (typeof value === "object") return value;
  if (typeof value !== "string") return fallback;
  try {
    return JSON.parse(value);
  } catch (e) {
    return fallback;
  }
};

function parseFormJSON(formData, field, fallback) {
  const raw = formData.get(field);
  if (raw == null || raw === "") return fallback;

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error(`El campo ${field} no contiene JSON válido`);
    error.status = 400;
    throw error;
  }
}

function parseNullableIsoDate(raw, fieldName) {
  if (raw == null || raw === "") return null;

  const text = String(raw).trim();
  if (!text) return null;

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    console.warn(`Fecha inválida para ${fieldName}:`, text);
    return null;
  }

  return parsed.toISOString();
}

export async function GET() {
  try {
    const { supabase, user } = await requireRouteUser();

    const { data: memberships, error: memberError } = await supabase
      .from("store_members")
      .select("store_id")
      .eq("user_id", user.id)
      .eq("active", true);

    if (memberError)
      return NextResponse.json({ message: memberError.message }, { status: 500 });

    const legacy = await supabase
      .from("stores")
      .select("UUID:id_uuid")
      .eq("editor_id", user.id);

    const allowedIds = [
      ...new Set([
        ...((memberships ?? []).map((m) => m.store_id)),
        ...(((legacy.data ?? []).map((s) => s.UUID)) ?? []),
      ]),
    ];

    if (allowedIds.length === 0) {
      return NextResponse.json([]);
    }

    const { data: tienda, error } = await supabase
      .from("stores")
      .select("*")
      .in("id_uuid", allowedIds);

    if (error)
      return NextResponse.json({ message: error.message }, { status: 500 });

    const a = (tienda || []).map((obj) => {
      return {
        ...obj,
        categoria: parseJSONOr(obj.categoria, null),
        comentario: parseJSONOr(obj.comentario, null),
        envios: parseJSONOr(obj.envios, null),
      };
    });

    const response = NextResponse.json(a);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return NextResponse.json(
      { message: error.message || "Error" },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const uploadedImages = [];

  try {
    let supabase;
    let user;
    try {
      ({ supabase, user } = await requireRouteUser());
    } catch {
      return NextResponse.json({ message: "No autenticado" }, { status: 401 });
    }

    const data = await request.formData();
    const storeId = String(data.get("UID") ?? "").trim();
    const access = await requireStoreAccess(supabase, user.id, storeId, "write");
    if (!access.granted) {
      return NextResponse.json(
        { message: access.message },
        { status: access.status },
      );
    }

    const caracteristicas = parseFormJSON(data, "caracteristicas", []);
    if (!Array.isArray(caracteristicas)) {
      return NextResponse.json(
        { message: "Las etiquetas deben enviarse en una lista." },
        { status: 400 },
      );
    }
    const rawCurrencyId = String(data.get("default_moneda") ?? "").trim();
    const defaultCurrencyId = rawCurrencyId ? Number(rawCurrencyId) : null;
    const favorite = data.get("favorito") === "true";
    if (
      rawCurrencyId &&
      (!Number.isFinite(defaultCurrencyId) || defaultCurrencyId <= 0)
    ) {
      return NextResponse.json(
        { message: "La moneda seleccionada no es válida." },
        { status: 400 },
      );
    }

    // ── Variantes con sus imágenes ────────────────────────────────────────────
    // Todas las imágenes del producto viven acá, incluida la principal (la
    // variante default). Products no tiene ni tendrá columna image.
    let variants = parseFormJSON(data, "variants", []);
    const variantImageFiles = data.getAll("variantImageFiles");
    const variantImageMeta = parseFormJSON(data, "variantImageMeta", []);

    const variantFileMap = new Map(
      variantImageFiles.map((f) => [f.name ?? "", f]),
    );
    const variantUrlMap = new Map();

    await Promise.all(
      variantImageMeta.map(async ({ variantId, filename }) => {
        const file = variantFileMap.get(filename);
        if (!file) return;
        const res = await UploadNewImage(file);
        if (res?.secure_url) {
          variantUrlMap.set(variantId, res.secure_url);
          uploadedImages.push(res.secure_url);
        }
      }),
    );

    variants = variants.map((v) =>
      variantUrlMap.has(v.id) ? { ...v, image: variantUrlMap.get(v.id) } : v,
    );

    // Subir imágenes adicionales de variantes (secondary_images)
    const variantSecondaryImageFiles = data.getAll("variantSecondaryImageFiles");
    const variantSecondaryImageMeta = parseFormJSON(data, "variantSecondaryImageMeta", []);
    const variantSecondaryFileMap = new Map(
      variantSecondaryImageFiles.map((f) => [f.name ?? "", f]),
    );
    const secondaryUrlMap = new Map(); // variantId -> [urls]
    // Secuencial para preservar el orden elegido por el usuario en el meta.
    for (const { variantId, filename } of variantSecondaryImageMeta) {
      const file = variantSecondaryFileMap.get(filename);
      if (!file) continue;
      const res = await UploadNewImage(file);
      if (!res?.secure_url) continue;
      if (!secondaryUrlMap.has(variantId)) secondaryUrlMap.set(variantId, []);
      secondaryUrlMap.get(variantId).push(res.secure_url);
      uploadedImages.push(res.secure_url);
    }
    variants = variants.map((v) => {
      const urls = secondaryUrlMap.get(v.id);
      if (!urls || urls.length === 0) return v;
      const current = Array.isArray(v.secondary_images)
        ? v.secondary_images.filter((x) => typeof x === "string" && x.trim() !== "")
        : [];
      const next = [...current];
      for (const url of urls) {
        if (next.length >= MAX_VARIANT_SECONDARY_IMAGES) break;
        if (!next.includes(url)) next.push(url);
      }
      return { ...v, secondary_images: next.slice(0, MAX_VARIANT_SECONDARY_IMAGES) };
    });

    variants = await withVariantColors(variants);

    const combosRaw = data.get("combos");

    let descripcion = data.get("descripcion") ?? "";

    try {
      const infoSections = parseFormJSON(data, "info_sections", []);
      const sectionsWithContent = (Array.isArray(infoSections) ? infoSections : [])
        .filter(
          (section) =>
            section &&
            typeof section.content === "string" &&
            section.content.trim().length > 0,
        );

      if (
        sectionsWithContent.length > 0 &&
        !matchesProductDescription(descripcion, infoSections)
      ) {
        const result = await askGemini(
          `Creame de este json con las diferentes informaciones del producto ${data.get("title") ?? ""}, un resumen de descripción de producto para que sea más atractivo, claro , profesional y corto, manteniendo la intención original. Hazlo más legible, corrige errores y alarga ligeramente si ayuda a la claridad:\n\n${JSON.stringify(sectionsWithContent)}\n\nEntrega solo el texto, sin explicaciones ni formato adicional, de no mas de 20 palabras.`,
        );
        if (result && typeof result === "string" && result.trim()) {
          descripcion = result.trim();
        }
      } else {
        descripcion = String(descripcion).trim();
      }
    } catch (err) {
      console.error("⚠️ Gemini falló, usando descripción base:", err);
    }

    // ── Crear producto ────────────────────────────────────────────────────────
    const payload = {
      _title: data.get("title") ?? "",
      _default_moneda: defaultCurrencyId,
      _caja: data.get("caja"),
      _venta: data.get("venta") === "true",
      _descripcion: descripcion,
      _span: data.get("span") === "true",
      _caracteristicas: JSON.stringify(caracteristicas),
      _storeid: data.get("UID"),
      _creado: parseNullableIsoDate(data.get("creado"), "creado"),
      _order: Number(data.get("order") ?? 10000),
      _visible: data.get("visible") === "true",
      _info_sections: parseFormJSON(data, "info_sections", []),
      _publish_at: parseNullableIsoDate(data.get("publish_at"), "publish_at"),
    };

    const { data: newProduct, error } = await supabase
      .rpc("create_product", payload)
      .single();

    if (error) {
      console.error("RPC create_product error:", error);
      throw error;
    }
    if (newProduct?.error) {
      const createError = new Error(newProduct.error);
      createError.status = 400;
      createError.code = newProduct.code;
      throw createError;
    }

    const productId = mapProduct(newProduct).productId;
    if (!productId) {
      throw new Error("La función de creación no devolvió el ID del producto.");
    }

    if (favorite) {
      const { error: favoriteError } = await supabase
        .from("products")
        .update({ favorite: true })
        .eq("product_id", productId);
      if (favoriteError) throw favoriteError;
    }

    // ── Insertar variantes ────────────────────────────────────────────────────
    let insertedVariantsWithDiscounts = null;

    if (variants.length > 0) {
      const upsertData = variants.map((v) => ({
        product_id: productId,
        label: v.label ?? "",
        attributes: v.attributes ?? {},
        price: Number(v.price) || 0,
        old_price: Number(v.old_price) || 0,
        stock: Number(v.stock) || 0,
        image: v.image ?? null,
        color: v.color ?? null,
        secondary_images: Array.isArray(v.secondary_images)
          ? v.secondary_images.slice(0, MAX_VARIANT_SECONDARY_IMAGES)
          : [],
        default_variant: !!v.default_variant,
        force_price: sanitizeForcePrice(v.force_price),
      }));

      const { data: insertedVariants, error: varErr } = await supabase
        .from("product_variants")
        .insert(upsertData)
        .select(
          "id, label, attributes, price, old_price, stock, image, color, secondary_images, default_variant, force_price",
        );

      if (varErr) {
        console.error("Error insertando variantes:", varErr);
        const { error: cleanupError } = await supabase
          .from("products")
          .delete()
          .eq("product_id", productId);
        if (cleanupError) {
          console.error("No se pudo limpiar el producto incompleto:", cleanupError);
        }
        throw varErr;
      } else {
        const labelToId = new Map(
          (insertedVariants ?? []).map((iv) => [iv.label, iv.id]),
        );

        const allDiscounts = variants.flatMap((v) => {
          const realId = labelToId.get(v.label) ?? v.id;
          return (v.quantity_discounts ?? []).map((qd) => ({
            variant_id: realId,
            product_id: productId,
            min_qty: Number(qd.min_qty) || 1,
            max_qty: qd.max_qty != null ? Number(qd.max_qty) : null,
            type: qd.type ?? "quantity",
            value: Number(qd.value) || 0,
          }));
        });

        let insertedDiscounts = [];
        if (allDiscounts.length > 0) {
          const { data: qdData, error: qdErr } = await supabase
            .from("quantity_discounts")
            .insert(allDiscounts)
            .select("*");
          if (qdErr)
            console.error("Error insertando quantity_discounts:", qdErr);
          else insertedDiscounts = qdData ?? [];
        }

        insertedVariantsWithDiscounts = (insertedVariants ?? []).map((iv) => ({
          ...iv,
          quantity_discounts: insertedDiscounts.filter(
            (qd) => qd.variant_id === iv.id,
          ),
        }));
      }
    }

    // ── Insertar combos ──────────────────────────────────────────────────────
    if (combosRaw) {
      const incomingCombos = parseFormJSON(data, "combos", []);

      const comboRows = incomingCombos
        .filter((rid) => rid && rid !== productId)
        .map((rid) => ({
          product_id: productId,
          related_id: rid,
        }));

      if (comboRows.length > 0) {
        const { error: comboErr } = await supabase
          .from("product_combos")
          .insert(comboRows);
        if (comboErr) console.error("Error insertando combos:", comboErr);
      }
    }

    // ── Respuesta final con IDs reales de BD ──────────────────────────────────
    // La "imagen del producto" para cualquier consumidor (toast, listados,
    // combos) sale de la variante default dentro de product_variants — no
    // hay columna image en Products ni sincronización que hacer acá.
    const finalVariants = insertedVariantsWithDiscounts ?? variants;

    const { data: savedProduct, error: savedProductError } = await supabase
      .from("products")
      .select("*, product_variants(*, quantity_discounts(*))")
      .eq("product_id", productId)
      .single();
    if (savedProductError) throw savedProductError;

    const normalizedProduct = mapProduct(savedProduct);
    const result = {
      ...normalizedProduct,
      productId,
      storeId: normalizedProduct.storeId ?? payload._storeid,
      caja: normalizedProduct.caja ?? payload._caja,
      default_moneda:
        normalizedProduct.default_moneda ?? payload._default_moneda,
      title: normalizedProduct.title ?? payload._title,
      descripcion: normalizedProduct.descripcion ?? descripcion,
      venta: normalizedProduct.venta ?? payload._venta,
      favorito: normalizedProduct.favorito ?? favorite,
      visible: normalizedProduct.visible ?? payload._visible,
      span: normalizedProduct.span ?? payload._span,
      caracteristicas: normalizedProduct.caracteristicas ?? caracteristicas,
      variants: finalVariants,
      product_variants: finalVariants,
      combos: parseFormJSON(data, "combos", []),
    };

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    await Promise.allSettled(uploadedImages.map((url) => DestroyImage(url)));
    console.error("Error en POST /products:", error);
    return NextResponse.json(
      {
        message: error.message || "Error al crear producto",
        ...(error.code ? { code: error.code } : {}),
      },
      { status: error.status ?? 500 },
    );
  }
}

export async function PUT(request) {
  try {
    let supabase;
    let user;
    try {
      ({ supabase, user } = await requireRouteUser());
    } catch {
      return NextResponse.json({ message: "No autenticado" }, { status: 401 });
    }
    const data = await request.formData();
    const products = JSON.parse(data.get("products"));

    // Autorización: el usuario debe tener permiso de escritura en todas las
    // tiendas dueñas de estos productos.
    const productIds = (products ?? [])
      .map((p) => p?.productId)
      .filter(Boolean);

    if (productIds.length === 0) {
      return NextResponse.json(
        { message: "No hay productos para actualizar" },
        { status: 400 },
      );
    }

    const { data: stores, error: storesError } = await supabase
      .from("products")
      .select("store_id")
      .in("product_id", productIds);

    if (storesError) {
      return NextResponse.json({ message: storesError.message }, { status: 500 });
    }

    const storeIds = [...new Set((stores ?? []).map((s) => s.store_id).filter(Boolean))];
    const access = await requireStoreAccess(supabase, user.id, storeIds, "write");
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    await updateProductsInBatches(supabase, products, 10);
    return NextResponse.json({
      message: "Productos y variantes actualizados correctamente.",
    });
  } catch (error) {
    return NextResponse.json(
      { message: `Error: ${error.message}` },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  try {
    let supabase;
    let user;
    try {
      ({ supabase, user } = await requireRouteUser());
    } catch {
      return NextResponse.json({ message: "No autenticado" }, { status: 401 });
    }

    const data = await request.formData();
    const valuesRaw = data.get("values");
    if (!valuesRaw)
      return NextResponse.json({ message: "No values" }, { status: 400 });

    const values = JSON.parse(valuesRaw);
    if (!Array.isArray(values) || values.length === 0)
      return NextResponse.json({ message: "Array vacío" }, { status: 400 });

    // Autorización: el usuario debe tener permiso de escritura en todas las
    // tiendas dueñas de los productos a eliminar.
    const productIds = values.map((v) => v.productId).filter(Boolean);
    const { data: stores, error: storesError } = await supabase
      .from("products")
      .select("store_id")
      .in("product_id", productIds);

    if (storesError) {
      return NextResponse.json({ message: storesError.message }, { status: 500 });
    }

    const storeIds = [...new Set((stores ?? []).map((s) => s.store_id).filter(Boolean))];
    const access = await requireStoreAccess(supabase, user.id, storeIds, "delete");
    if (!access.granted) {
      return NextResponse.json({ message: access.message }, { status: access.status });
    }

    // Las imágenes a limpiar en Cloudinary solo pueden venir de las
    // variantes (Products ya no guarda image/imagesecondary).
    await Promise.allSettled(
      values.flatMap((v) =>
        (v.product_variants ?? v.variants ?? [])
          .map((vr) => vr.image)
          .filter(Boolean)
          .map((url) => DestroyImage(url)),
      ),
    );

    const ids = values.map((v) => v.productId).filter(Boolean);
    await supabase.from("product_variants").delete().in("product_id", ids);
    const { error } = await supabase
      .from("products")
      .delete()
      .in("product_id", ids);
    if (error)
      return NextResponse.json({ message: error.message }, { status: 500 });

    return NextResponse.json({ message: "Eliminados correctamente" });
  } catch (err) {
    return NextResponse.json({ message: err.message }, { status: 500 });
  }
}

async function updateProductsInBatches(supabase, products, batchSize = 10) {
  for (let i = 0; i < products.length; i += batchSize) {
    const batch = products.slice(i, i + batchSize);

    await Promise.all(
      batch.map(async (item) => {
        const {
          productId,
          order,
          caja,
          visible,
          title,
          descripcion,
          favorito,
          span,
          venta,
          default_moneda,
          product_variants = [],
        } = item;

        const { error: productError } = await supabase
          .from("products")
          .update({
            title,
            description: descripcion,
            favorite: favorito,
            sort_order: order,
            category_id: caja,
            visible,
            span,
            for_sale: venta,
            default_currency_id: default_moneda,
          })
          .eq("product_id", productId);

        if (productError) {
          throw productError;
        }

        if (Array.isArray(product_variants) && product_variants.length > 0) {
          const variantsPayload = product_variants.map((v) => ({
            id: v.id,
            product_id: productId,
            label: v.label ?? null,
            price: v.price ?? null,
            old_price: v.old_price ?? null,
            stock: v.stock ?? 0,
            image: v.image ?? null,
            color: v.color ?? null,
            secondary_images: Array.isArray(v.secondary_images)
              ? v.secondary_images.slice(0, MAX_VARIANT_SECONDARY_IMAGES)
              : [],
            default_variant: !!v.default_variant,
            attributes: v.attributes ?? {},
            updated_at: new Date().toISOString(),
          }));

          const { error: variantError } = await supabase
            .from("product_variants")
            .upsert(variantsPayload, { onConflict: "id" });

          if (variantError) {
            throw variantError;
          }
        }
      }),
    );
  }
}
