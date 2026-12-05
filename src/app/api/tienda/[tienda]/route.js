// api/tienda/${store.sitioweb}/route.js
import { NextResponse } from "next/server";
import {
  createRouteSupabase,
  requireRouteUser,
} from "@/lib/route-handler-auth";
import {
  DestroyImage,
  UploadNewImage,
} from "@/components/globalFunction/imagesMove";
import { diffArrays } from "@/components/globalFunction/diferenciasDeArray";
import { resolveStoreAccentColor } from "@/lib/color/store-accent";

export async function GET(_request, { params }) {
  const tienda = (await params).tienda;
  try {
    const supabase = await createRouteSupabase();

    const { data: tiendas, error } = await supabase
      .from("stores")
      .select("*, horarios(*), monedas(*)")
      .eq("slug", tienda);

    if (error) throw error;

    const [a] = tiendas;

    if (!a) {
      return NextResponse.json(
        { message: "Tienda no encontrada" },
        { status: 404 },
      );
    }

    const b = {
      ...a,
      moneda: JSON.parse(a.moneda ?? "null"),
      moneda_default: JSON.parse(a.moneda_default ?? "null"),
      comentario: JSON.parse(a.comentario ?? "null"),
      envios: JSON.parse(a.envios ?? "null"),
    };

    return NextResponse.json(b);
  } catch (error) {
    console.error("[GET /api/tienda/:tienda] Error:", error);
    return NextResponse.json(
      { message: error?.message || "Error interno del servidor" },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const uploadedImages = [];

  try {
    let supabase;
    try {
      ({ supabase } = await requireRouteUser());
    } catch {
      return NextResponse.json({ message: "No autenticado" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      return NextResponse.json(
        { message: "La solicitud debe enviarse como multipart/form-data" },
        { status: 415 },
      );
    }

    let data;
    try {
      data = await request.formData();
    } catch (error) {
      console.error("[PUT /api/tienda/:tienda] FormData inválido:", error);
      return NextResponse.json(
        {
          message: "No se pudo leer el formulario enviado. Inténtalo de nuevo.",
        },
        { status: 400 },
      );
    }
    const sitioweb = (await params).tienda;
    const { data: currentStore, error: currentStoreError } = await supabase
      .from("stores")
      .select("id_uuid, poster_url, banner_url, color, color_automatic")
      .eq("slug", sitioweb)
      .maybeSingle();

    if (currentStoreError) {
      console.error(
        "[PUT /api/tienda/:tienda] Error leyendo tienda actual:",
        currentStoreError,
      );
      return NextResponse.json(
        { message: currentStoreError.message || "Error leyendo la tienda" },
        { status: 500 },
      );
    }

    if (!currentStore) {
      return NextResponse.json(
        { message: "No se encontró la tienda para actualizar" },
        { status: 404 },
      );
    }

    const storeUUID = currentStore.id_uuid;

    // ── Imágenes + Monedas + Horarios: todo en paralelo ──────────────────
    // Ninguno depende del resultado de otro, así que dejamos que corran
    // simultáneamente en vez de esperar uno tras otro.
    let posterResult, bannerResult;

    try {
      const results = await Promise.allSettled([
        processImage(
          data.get("urlPosterNew"),
          currentStore.poster_url,
          uploadedImages,
        ),
        processImage(
          data.get("bannerNew"),
          currentStore.banner_url,
          uploadedImages,
        ),
        data.has("monedas")
          ? syncMonedasForStore(
              supabase,
              storeUUID,
              JSON.parse(data.get("monedas") ?? "[]"),
            )
          : Promise.resolve(),
        data.has("horarios")
          ? syncHorariosForStore(
              supabase,
              storeUUID,
              JSON.parse(data.get("horarios") ?? "[]"),
            )
          : Promise.resolve(),
      ]);

      const failedTask = results.find((result) => result.status === "rejected");
      if (failedTask) throw failedTask.reason;

      posterResult = results[0].value;
      bannerResult = results[1].value;
    } catch (parallelError) {
      await Promise.allSettled(uploadedImages.map((url) => DestroyImage(url)));
      console.error(
        "[PUT /api/tienda/:tienda] Error en tareas paralelas (imágenes/monedas/horarios):",
        parallelError,
      );
      return NextResponse.json(
        {
          message:
            parallelError?.message || "Error al guardar los datos de la tienda",
        },
        { status: 500 },
      );
    }

    // ── Región ────────────────────────────────────────────────────────────
    const payload = {};
    const addField = (field) => {
      if (data.has(field)) payload[field] = data.get(field);
    };
    const addBoolean = (field) => {
      if (data.has(field)) payload[field] = data.get(field) === "true";
    };
    const addJson = (field, fallback = []) => {
      if (data.has(field)) {
        payload[field] = JSON.parse(
          data.get(field) ?? JSON.stringify(fallback),
        );
      }
    };

    const storeFieldMap = {
      name: "name",
      parrrafo: "description",
      local: "local_enabled",
      cell: "phone",
      email: "email",
      direccion: "address",
      municipio: "municipality",
      history: "history",
      envios: "shipping_config",
      region: "region_code",
      catalogLayout: "catalog_layout",
      color: "color",
    };
    for (const [formField, storeField] of Object.entries(storeFieldMap)) {
      if (data.has(formField)) {
        payload[storeField] =
          formField === "region" ? data.get(formField) || null : data.get(formField);
      }
    }

    const booleanFieldMap = {
      carrito: "cart_enabled",
      stocks: "stock_enabled",
      domicilio: "delivery_enabled",
      view_news: "show_news",
      category_hidden: "hide_category_bar",
      colorAutomatic: "color_automatic",
      minimalista: "minimalist",
      accept_orders_when_closed: "accept_orders_when_closed",
    };
    for (const [formField, storeField] of Object.entries(booleanFieldMap)) {
      if (data.has(formField)) {
        payload[storeField] = data.get(formField) === "true";
      }
    }

    if (data.has("ubicacion")) {
      payload.location = parseLocation(data.get("ubicacion"));
    }
    if (data.has("redes")) payload.social_links = JSON.parse(data.get("redes") ?? "[]");
    if (data.has("contacto")) payload.contacts = JSON.parse(data.get("contacto") ?? "[]");

    if (isUploadFile(data.get("urlPosterNew"))) {
      payload.poster_url = posterResult;
    }
    if (isUploadFile(data.get("bannerNew"))) {
      payload.banner_url = bannerResult;
    }

    // ── Color de énfasis de la tienda ─────────────────────────────────────
    // Si /theme tiene el color automático activo, el color sale del póster
    // (urlPoster) o, si no hay, del banner — en ese orden. Con color manual
    // simplemente se respeta el color elegido en el selector.
    const posterChanged = isUploadFile(data.get("urlPosterNew"));
    const bannerChanged = isUploadFile(data.get("bannerNew"));
    const currentAutomatic = !!currentStore.color_automatic;
    const nextAutomatic = data.has("colorAutomatic")
      ? data.get("colorAutomatic") === "true"
      : currentAutomatic;
    const automaticJustEnabled =
      nextAutomatic && !currentAutomatic && data.has("colorAutomatic");

    if (
      nextAutomatic &&
      (posterChanged || bannerChanged || automaticJustEnabled)
    ) {
      const accentColor = await resolveStoreAccentColor({
        urlPoster: posterChanged ? posterResult : currentStore.poster_url,
        banner: bannerChanged ? bannerResult : currentStore.banner_url,
        color: payload.color ?? currentStore.color,
        colorAutomatic: true,
      });

      if (accentColor) payload.color = accentColor;
    }

    let tienda;
    if (Object.keys(payload).length > 0) {
      const { data: updatedStore, error } = await supabase
        .from("stores")
        .update(payload)
        .eq("slug", sitioweb)
        .select(
          "*, regions(country_code,region_code,countries(code,name)), monedas(*), horarios(*)",
        );

      if (error) {
        await Promise.allSettled(
          uploadedImages.map((url) => DestroyImage(url)),
        );
        console.error(
          "[PUT /api/tienda/:tienda] Error actualizando Sitios:",
          error,
        );
        return NextResponse.json(
          { message: error.message || "Error actualizando la tienda" },
          { status: 500 },
        );
      }
      tienda = updatedStore;
    } else {
      const { data: unchangedStore, error } = await supabase
        .from("stores")
        .select(
          "*, regions(country_code,region_code,countries(code,name)), monedas(*), horarios(*)",
        )
        .eq("slug", sitioweb)
        .maybeSingle();

      if (error) {
        return NextResponse.json(
          { message: error.message || "Error leyendo la tienda actualizada" },
          { status: 500 },
        );
      }
      tienda = unchangedStore ? [unchangedStore] : [];
    }

    if (!tienda?.length) {
      await Promise.allSettled(uploadedImages.map((url) => DestroyImage(url)));
      return NextResponse.json(
        { message: "No se encontró la tienda para actualizar" },
        { status: 404 },
      );
    }

    await Promise.allSettled(
      [
        isUploadFile(data.get("urlPosterNew")) ? currentStore.poster_url : null,
        isUploadFile(data.get("bannerNew")) ? currentStore.banner_url : null,
      ]
        .filter(Boolean)
        .map((url) => DestroyImage(url)),
    );

    return NextResponse.json({
      message: "Actualizacion exitosa",
      data: tienda,
    });
  } catch (error) {
    await Promise.allSettled(uploadedImages.map((url) => DestroyImage(url)));
    console.error("[PUT /api/tienda/:tienda] Error no manejado:", error);
    return NextResponse.json(
      { message: error?.message || "Error interno del servidor" },
      { status: 500 },
    );
  }
}

// ── Helper: procesa una imagen (destroy old + upload new, o mantiene la actual) ──
async function processImage(newFile, oldUrl, uploadedImages) {
  if (!isUploadFile(newFile)) return oldUrl;
  const uploadResult = await UploadNewImage(newFile);
  if (!uploadResult?.secure_url) throw new Error("No se pudo subir la imagen");
  uploadedImages.push(uploadResult.secure_url);
  return uploadResult.secure_url;
}

function isUploadFile(value) {
  return (
    value &&
    typeof value !== "string" &&
    typeof value.size === "number" &&
    value.size > 0 &&
    typeof value.arrayBuffer === "function"
  );
}

function parseLocation(value) {
  if (typeof value !== "string" || !value.trim()) return null;

  const parsed = JSON.parse(value);
  const latitude = Number(parsed?.latitude);
  const longitude = Number(parsed?.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error("Las coordenadas de ubicación no son válidas");
  }

  return { latitude, longitude };
}

// ── syncHorariosForStore ────────────────────────────────────────────────────
export async function syncHorariosForStore(supabase, sitio_id, horarioRows) {
  if (!sitio_id) throw new Error("sitio_id es requerido");
  if (!Array.isArray(horarioRows) || horarioRows.length === 0) return;

  const diasEnviados = [...new Set(horarioRows.map((r) => Number(r.dia)))];

  const { error: errDel } = await supabase
    .from("horarios")
    .delete()
    .eq("sitio_id", sitio_id)
    .in("dia", diasEnviados);

  if (errDel) throw errDel;

  const rows = horarioRows.map((r) => ({
    sitio_id,
    dia: Number(r.dia),
    turno: Number(r.turno ?? 0),
    open: Boolean(r.open),
    apertura: r.apertura,
    cierre: r.cierre,
  }));

  const { data, error: errIns } = await supabase
    .from("horarios")
    .upsert(rows)
    .select();

  if (errIns) throw errIns;

  return data;
}

// ── syncMonedasForStore ──────────────────────────────────────────────────────
function normalizeMonedaForDb(moneda) {
  if (!moneda || typeof moneda !== "object") return moneda;

  const normalizedValor = Number.parseFloat(
    String(moneda.valor ?? 1).replace(",", "."),
  );

  return {
    ...moneda,
    nombre: String(moneda.nombre ?? "").trim() || "Moneda",
    valor:
      Number.isFinite(normalizedValor) && normalizedValor > 0
        ? Number(normalizedValor.toFixed(6))
        : 1,
    defecto: Boolean(moneda.defecto),
    ui_store: moneda.ui_store ?? undefined,
  };
}

export async function syncMonedasForStore(supabase, ui_store, monedasActuales) {
  if (!ui_store) throw new Error("ui_store es requerido");

  monedasActuales = Array.isArray(monedasActuales)
    ? monedasActuales.map(normalizeMonedaForDb)
    : [];

  const { data: existing, error: errExisting } = await supabase
    .from("monedas")
    .select("*")
    .eq("ui_store", ui_store);

  if (errExisting) throw errExisting;

  const result = diffArrays(existing, monedasActuales, "id");

  if (result.added.length > 0) {
    // FIX: nunca enviar `id` en un insert. `monedas.id` tiene un
    // constraint único GLOBAL (monedas_id_key), y el `id` que trae el
    // objeto "added" puede pertenecer a una fila de otra tienda (por
    // ejemplo si el frontend genera ids locales tipo 1,2,3). Al insertar
    // con ese id explícito, Postgres choca contra la fila existente.
    // Dejamos que la DB autogenere el id (serial/identity).
    const { error: errInsert } = await supabase.from("monedas").insert(
      result.added.map(({ id, ...rest }) =>
        normalizeMonedaForDb({
          ...rest,
          ui_store,
        }),
      ),
    );
    if (errInsert) throw errInsert;
  }

  const toUpsert = (result.updated || []).map((u) =>
    normalizeMonedaForDb({
      ...u.after,
      ui_store,
    }),
  );
  if (toUpsert.length > 0) {
    const { error: errUpsert } = await supabase
      .from("monedas")
      .upsert(toUpsert);
    if (errUpsert) throw errUpsert;
  }

  if (result.removed.length > 0) {
    const idsToDelete = result.removed
      .map((obj) => Number(obj.id))
      .filter((id) => Number.isFinite(id));

    if (idsToDelete.length > 0) {
      const { error: errDel } = await supabase
        .from("monedas")
        .delete()
        .eq("ui_store", ui_store)
        .in("id", idsToDelete);
      if (errDel) throw errDel;
    }
  }
}
