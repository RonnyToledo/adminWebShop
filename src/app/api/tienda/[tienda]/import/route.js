// api/tienda/[tienda]/import/route.js
import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";

const RPC_BATCH_SIZE = 100;
const IMPORT_RPC_UNAVAILABLE =
  "La función de importación no está instalada o aún no aparece en el esquema de Supabase. Aplica la migración en una branch de prueba antes de volver a intentarlo.";

function isMissingImportRpc(error) {
  return (
    error?.code === "PGRST202" ||
    /Could not find the function public\.import_catalog_products/i.test(
      error?.message ?? "",
    )
  );
}

/**
 * Importación masiva de productos.
 * Ruta: POST /api/tienda/[tienda]/import.
 *
 * Diferencias intencionales respecto a POST /products (creación individual):
 *  - NO llama a GeminiAsk (no tiene sentido pagar/latencia por cada fila de
 *    un catálogo de cientos de productos; la descripción viene tal cual del
 *    archivo o vacía).
 *  - No maneja combos ni quantity_discounts (se agregan después, producto
 *    por producto, desde ProductEditForm si hace falta).
 *  - Procesa en lotes de hasta 100 filas mediante una RPC transaccional por
 *    producto, así un error no detiene el resto de la importación.
 *
 * Body esperado:
 * {
 *   storeId: "uuid-de-la-tienda",
 *   products: [
 *     {
 *       title, caja, default_moneda, venta, visible, span, descripcion,
 *       caracteristicas: [], info_sections: [], combos: [],
 *       product_variants: [{ label, attributes, price, old_price, stock, image, default_variant }]
 *     },
 *     ...
 *   ]
 * }
 */
export async function POST(request) {
  try {
    let supabase;
    let user;
    try {
      ({ supabase, user } = await requireRouteUser());
    } catch {
      return NextResponse.json({ message: "No autenticado" }, { status: 401 });
    }

    const body = await request.json();
    const { storeId, products, preflight } = body ?? {};

    if (!storeId) {
      return NextResponse.json({ message: "Falta storeId" }, { status: 400 });
    }
    if (
      preflight !== true &&
      (!Array.isArray(products) || products.length === 0)
    ) {
      return NextResponse.json(
        { message: "No hay productos para importar" },
        { status: 400 },
      );
    }

    const access = await requireStoreAccess(
      supabase,
      user.id,
      [storeId],
      "write",
    );
    if (!access.granted) {
      return NextResponse.json(
        { message: access.message },
        { status: access.status },
      );
    }

    const { data: importEnabled, error: featureError } = await supabase.rpc(
      "store_has_feature",
      { p_store_id: storeId, p_feature_key: "bulk_product_import" },
    );
    if (featureError) {
      return NextResponse.json(
        { message: "No se pudo verificar el plan para la importación." },
        { status: 503 },
      );
    }
    if (importEnabled !== true) {
      return NextResponse.json(
        { message: "La importación masiva requiere un plan Growth o superior." },
        { status: 403 },
      );
    }

    if (preflight === true) {
      const { error } = await supabase.rpc("import_catalog_products_guarded", {
        _store_id: storeId,
        _products: [],
      });

      if (isMissingImportRpc(error)) {
        return NextResponse.json(
          { message: IMPORT_RPC_UNAVAILABLE, code: "IMPORT_RPC_UNAVAILABLE" },
          { status: 503 },
        );
      }
      if (
        error &&
        !(
          error.code === "22023" &&
          /_products debe ser una lista no vacía/.test(error.message ?? "")
        )
      ) {
        throw error;
      }

      // The migration rejects an empty batch before any product write.
      return NextResponse.json({ ready: true });
    }

    const results = [];
    const errors = [];

    for (let offset = 0; offset < products.length; offset += RPC_BATCH_SIZE) {
      const batch = products.slice(offset, offset + RPC_BATCH_SIZE);
      const { data, error } = await supabase.rpc("import_catalog_products_guarded", {
        _store_id: storeId,
        _products: batch,
      });

      if (error) {
        if (isMissingImportRpc(error)) {
          return NextResponse.json(
            { message: IMPORT_RPC_UNAVAILABLE, code: "IMPORT_RPC_UNAVAILABLE" },
            { status: 503 },
          );
        }
        errors.push(
          ...batch.map((product, index) => {
            const sourceRow = Number(product?.sourceRow);
            return {
              row:
                Number.isFinite(sourceRow) && sourceRow > 0
                  ? sourceRow
                  : offset + index + 1,
              title:
                typeof product?.title === "string"
                  ? product.title.trim()
                  : null,
              message: error.message,
            };
          }),
        );
        continue;
      }

      if (
        !data ||
        !Array.isArray(data.results) ||
        !Array.isArray(data.errors)
      ) {
        throw new Error("La RPC devolvió una respuesta de importación inválida.");
      }

      results.push(...data.results);
      errors.push(...data.errors);
    }

    return NextResponse.json({
      success: true,
      created: results.length,
      failed: errors.length,
      results,
      errors,
    });
  } catch (error) {
    console.error("Error en POST /api/tienda/[tienda]/import:", error);
    return NextResponse.json(
      { message: error.message || "Error al importar catálogo" },
      { status: 500 },
    );
  }
}
