import { NextResponse } from "next/server";
import {
  createRouteSupabase,
  requireRouteUser,
} from "@/lib/route-handler-auth";
import {
  DestroyImage,
  UploadNewImage,
} from "@/components/globalFunction/imagesMove";
import { resolveStoreAccentColor } from "@/lib/color/store-accent";
import { mapStore, parseJsonValue } from "@/lib/schema-compat";
import { STORE_SECTION_FIELDS } from "@/lib/store-section-contract";
import { requireStoreAccess } from "@/lib/store-membership";

const MAX_BIGINT = 9223372036854775807n;
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

// El servidor es la autoridad. Aunque el navegador compare solo estos campos,
// la API vuelve a imponer la lista blanca y valida los tipos antes de escribir.
const SECTION_FIELDS = Object.fromEntries(
  Object.entries(STORE_SECTION_FIELDS).map(([section, fields]) => [
    section,
    new Set(fields),
  ]),
);

const BOOLEAN_COLUMNS = {
  local: "local_enabled",
  carrito: "cart_enabled",
  stocks: "stock_enabled",
  domicilio: "delivery_enabled",
  accept_orders_when_closed: "accept_orders_when_closed",
  color_automatic: "color_automatic",
  minimalista: "minimalist",
  view_news: "show_news",
  category_hidden: "hide_category_bar",
};

const TEXT_COLUMNS = {
  name: "name",
  parrrafo: "description",
  email: "email",
  direccion: "address",
  municipality: "municipality",
  history: "history",
  color: "color",
  catalog_layout: "catalog_layout",
  country_code: "country_code",
  region_code: "region_code",
  region: "region_code",
};

export async function GET(_request, { params }) {
  try {
    const { tienda: slug } = await params;
    const supabase = await createRouteSupabase();
    const { data: store, error } = await supabase
      .from("stores")
      .select(
        "*, regions(country_code,region_code,countries(code,name)), monedas(*), horarios(*)",
      )
      .eq("slug", slug)
      .maybeSingle();

    if (error) throw error;
    if (!store) {
      return NextResponse.json(
        { message: "Tienda no encontrada" },
        { status: 404 },
      );
    }

    return NextResponse.json(toClientStore(store));
  } catch (error) {
    console.error("[GET /api/tienda/:tienda]", error);
    return NextResponse.json(
      { message: error?.message || "Error interno del servidor" },
      { status: 500 },
    );
  }
}

export async function PUT(request, { params }) {
  const uploadedImages = [];
  let oldImagesToDelete = [];

  try {
    let supabase;
    let user;
    try {
      ({ supabase, user } = await requireRouteUser());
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

    const formData = await request.formData();
    const rawPayload = formData.get("payload");
    if (typeof rawPayload !== "string") {
      return NextResponse.json(
        { message: "Falta el payload de actualización" },
        { status: 400 },
      );
    }

    let payload;
    try {
      payload = JSON.parse(rawPayload);
    } catch {
      return NextResponse.json(
        { message: "El payload JSON no es válido" },
        { status: 400 },
      );
    }

    const { version, section, changes } = payload ?? {};
    if (version !== 1) {
      return NextResponse.json(
        { message: "Versión de payload no compatible" },
        { status: 400 },
      );
    }
    const allowedFields = SECTION_FIELDS[section];
    if (
      !allowedFields ||
      !changes ||
      typeof changes !== "object" ||
      Array.isArray(changes)
    ) {
      return NextResponse.json(
        { message: "Sección o estructura de cambios no válida" },
        { status: 400 },
      );
    }

    const { tienda: slug } = await params;
    const { data: currentStore, error: currentStoreError } = await supabase
      .from("stores")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();

    if (currentStoreError) throw currentStoreError;
    if (!currentStore) {
      return NextResponse.json(
        { message: "No se encontró la tienda para actualizar" },
        { status: 404 },
      );
    }

    // Settings es una capacidad explícita: no basta con tener acceso de lectura
    // ni con conocer el slug de la tienda. Owner/admin son los roles autorizados.
    const access = await requireStoreAccess(
      supabase,
      user.id,
      currentStore.id_uuid,
      "settings",
    );
    if (!access.granted) {
      return NextResponse.json(
        { message: access.message },
        { status: access.status },
      );
    }

    // Rechaza campos ajenos a la sección, incluidas propiedades no reconocidas.
    for (const field of Object.keys(changes)) {
      if (!allowedFields.has(field)) {
        return NextResponse.json(
          {
            message: `El campo "${field}" no pertenece a la sección "${section}".`,
          },
          { status: 422 },
        );
      }
    }

    const posterFile = formData.get("urlPosterNew");
    const bannerFile = formData.get("bannerNew");
    const hasPosterFile = isUploadFile(posterFile);
    const hasBannerFile = isUploadFile(bannerFile);

    // Los archivos de identidad se guardan desde la sección general; la ruta
    // monolítica "configuration" se mantiene como compatibilidad legacy.
    if (
      (hasPosterFile || hasBannerFile) &&
      !["configuration", "general"].includes(section)
    ) {
      return NextResponse.json(
        { message: "Esta sección no puede modificar imágenes de la tienda" },
        { status: 422 },
      );
    }

    // No se aceptan partes de formulario inesperadas. Los únicos archivos
    // permitidos son logo y banner, fuera del objeto JSON `changes`.
    for (const [key, value] of formData.entries()) {
      if (key === "payload") continue;
      if (key === "urlPosterNew" || key === "bannerNew") {
        if (value && !isUploadFile(value)) {
          return NextResponse.json(
            { message: `El archivo "${key}" no es válido` },
            { status: 422 },
          );
        }
        continue;
      }
      return NextResponse.json(
        { message: `Parte de formulario no permitida: ${key}` },
        { status: 422 },
      );
    }

    const { storePatch, horarios, monedas } = normalizeSectionChanges(
      section,
      changes,
    );

    if (Object.keys(changes).length === 0 && !hasPosterFile && !hasBannerFile) {
      return NextResponse.json(
        { message: "No hay cambios para guardar" },
        { status: 400 },
      );
    }

    // Subir primero las imágenes. Las anteriores no se eliminan hasta confirmar
    // que la URL nueva quedó persistida en stores.
    let posterResult = currentStore.poster_url;
    let bannerResult = currentStore.banner_url;

    if (hasPosterFile) {
      const result = await UploadNewImage(posterFile);
      if (!result?.secure_url) throw new Error("No se pudo subir el logo");
      posterResult = result.secure_url;
      uploadedImages.push(posterResult);
      storePatch.poster_url = posterResult;
      oldImagesToDelete.push(currentStore.poster_url);
    }

    if (hasBannerFile) {
      const result = await UploadNewImage(bannerFile);
      if (!result?.secure_url) throw new Error("No se pudo subir el banner");
      bannerResult = result.secure_url;
      uploadedImages.push(bannerResult);
      storePatch.banner_url = bannerResult;
      oldImagesToDelete.push(currentStore.banner_url);
    }

    // La ubicación JSONB se valida y convierte antes de escribir.
    if (Object.prototype.hasOwnProperty.call(changes, "ubicacion")) {
      storePatch.location = normalizeLocation(changes.ubicacion);
    }

    // Las tablas relacionadas se procesan únicamente si sus claves llegaron
    // en este payload. No se infieren ni se envían datos de otras pantallas.
    if (horarios !== undefined) {
      await syncHorariosForStore(supabase, currentStore.id_uuid, horarios);
    }

    if (monedas !== undefined) {
      await syncMonedasForStore(supabase, currentStore.id_uuid, monedas);
    }

    // shipping_config es TEXT en el esquema actual; guardamos JSON serializado.
    // No se cambia el tipo de columna ni se hace una conversión implícita.
    if (
      section === "delivery" &&
      Object.prototype.hasOwnProperty.call(changes, "envios")
    ) {
      storePatch.shipping_config = JSON.stringify(
        normalizeDeliveryZones(changes.envios),
      );
    }

    if (section === "social") {
      if (Object.prototype.hasOwnProperty.call(changes, "redes")) {
        storePatch.social_links = normalizeJsonArray(changes.redes, "redes");
      }
      if (Object.prototype.hasOwnProperty.call(changes, "contacto")) {
        storePatch.contacts = normalizeJsonArray(changes.contacto, "contacto");
      }
    }

    // La detección del color automático respeta el valor actual si la pantalla
    // no envió color_automatic. Nunca usa Boolean("false").
    const currentAutomatic = currentStore.color_automatic === true;
    const nextAutomatic = Object.prototype.hasOwnProperty.call(
      changes,
      "color_automatic",
    )
      ? changes.color_automatic
      : currentAutomatic;
    const automaticJustEnabled =
      Object.prototype.hasOwnProperty.call(changes, "color_automatic") &&
      nextAutomatic === true &&
      currentAutomatic === false;

    if (
      nextAutomatic &&
      (hasPosterFile || hasBannerFile || automaticJustEnabled)
    ) {
      const accentColor = await resolveStoreAccentColor({
        urlPoster: posterResult,
        banner: bannerResult,
        color: storePatch.color ?? currentStore.color,
        color_automatic: true,
      });
      if (accentColor) storePatch.color = accentColor;
    }

    let updatedStore = currentStore;
    if (Object.keys(storePatch).length > 0) {
      const { data, error } = await supabase
        .from("stores")
        .update(storePatch)
        .eq("id_uuid", currentStore.id_uuid)
        .select(
          "*, regions(country_code,region_code,countries(code,name)), monedas(*), horarios(*)",
        )
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        throw new Error(
          "La tienda no se actualizó. Comprueba los permisos de acceso y vuelve a intentarlo.",
        );
      }
      updatedStore = data;
    } else {
      const { data, error } = await supabase
        .from("stores")
        .select(
          "*, regions(country_code,region_code,countries(code,name)), monedas(*), horarios(*)",
        )
        .eq("id_uuid", currentStore.id_uuid)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No se pudo releer la tienda actualizada");
      updatedStore = data;
    }

    // Solo después de confirmar la actualización se eliminan las imágenes viejas.
    await Promise.allSettled(
      oldImagesToDelete.filter(Boolean).map((url) => DestroyImage(url)),
    );

    return NextResponse.json({
      message: "Configuración actualizada correctamente",
      data: { store: toClientStore(updatedStore) },
    });
  } catch (error) {
    // Si la actualización falla, se limpian solo las imágenes recién cargadas.
    await Promise.allSettled(uploadedImages.map((url) => DestroyImage(url)));
    console.error("[PUT /api/tienda/:tienda]", error);

    return NextResponse.json(
      { message: error?.message || "Error interno del servidor" },
      { status: error?.status ?? 500 },
    );
  }
}

function normalizeSectionChanges(section, changes) {
  const allowed = SECTION_FIELDS[section];
  const storePatch = {};
  let horarios;
  let monedas;

  for (const [field, value] of Object.entries(changes)) {
    if (!allowed.has(field)) {
      throw new ValidationError(`Campo no permitido: ${field}`);
    }

    if (field in BOOLEAN_COLUMNS) {
      if (typeof value !== "boolean") {
        throw new ValidationError(`"${field}" debe ser boolean`);
      }
      storePatch[BOOLEAN_COLUMNS[field]] = value;
      continue;
    }

    if (field in TEXT_COLUMNS) {
      if (field === "cell") continue;
      if (value === null) {
        if (
          ![
            "parrrafo",
            "email",
            "direccion",
            "municipality",
            "history",
            "color",
            "region_code",
            "country_code",
          ].includes(field)
        ) {
          throw new ValidationError(`"${field}" no admite null`);
        }
        storePatch[TEXT_COLUMNS[field]] = null;
        continue;
      }
      if (typeof value !== "string") {
        throw new ValidationError(`"${field}" debe ser string o null`);
      }
      if (field === "region_code" || field === "country_code") {
        storePatch[TEXT_COLUMNS[field]] = value.trim() || null;
      } else if (field === "catalog_layout") {
        if (!["classic", "masonry"].includes(value)) {
          throw new ValidationError("Diseño de catálogo no válido");
        }
        storePatch[TEXT_COLUMNS[field]] = value;
      } else {
        storePatch[TEXT_COLUMNS[field]] = value;
      }
      continue;
    }

    switch (field) {
      case "cell":
        storePatch.phone = normalizePhone(value);
        break;
      case "ubicacion":
        // La conversión a JSONB se realiza en el handler principal.
        break;
      case "horarios":
        horarios = normalizeScheduleRows(value);
        break;
      case "monedas":
        monedas = normalizeCurrencies(value);
        break;
      case "envios":
        // Se valida y serializa en el handler principal.
        normalizeDeliveryZones(value);
        break;
      case "redes":
      case "contacto":
        normalizeJsonArray(value, field);
        break;
      default:
        throw new ValidationError(`No existe un conversor para "${field}"`);
    }
  }

  return { storePatch, horarios, monedas };
}

function normalizePhone(value) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" && typeof value !== "number") {
    throw new ValidationError(
      '"cell" debe ser un teléfono numérico, string o null',
    );
  }

  const raw = String(value)
    .trim()
    .replace(/[\s()-]/g, "");
  if (!/^\+?\d{1,19}$/.test(raw)) {
    throw new ValidationError(
      "El teléfono debe contener dígitos y admite +, espacios, paréntesis o guiones de formato",
    );
  }

  const digits = raw.replace(/^\+/, "");
  if (BigInt(digits) > MAX_BIGINT) {
    throw new ValidationError(
      "El teléfono excede el rango permitido por bigint",
    );
  }
  // Se devuelve string para no perder precisión antes de que PostgreSQL lo
  // convierta a bigint. Los ceros iniciales no se conservan en una columna int8.
  return digits;
}

function normalizeLocation(value) {
  if (value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ValidationError(
      '"ubicacion" debe ser un objeto de coordenadas o null',
    );
  }

  const latitude = Number(value.latitude);
  const longitude = Number(value.longitude);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new ValidationError("Las coordenadas de ubicación no son válidas");
  }

  return { latitude, longitude };
}

function normalizeDeliveryZones(value) {
  if (!Array.isArray(value)) {
    throw new ValidationError('"envios" debe ser un array');
  }

  const seen = new Set();
  return value.map((zone, index) => {
    if (!zone || typeof zone !== "object" || Array.isArray(zone)) {
      throw new ValidationError(`La zona ${index + 1} no es válida`);
    }
    const lugar = typeof zone.lugar === "string" ? zone.lugar.trim() : "";
    const precio = zone.precio;
    if (!lugar)
      throw new ValidationError(`La zona ${index + 1} necesita un nombre`);
    if (typeof precio !== "number" || !Number.isFinite(precio) || precio < 0) {
      throw new ValidationError(
        `El precio de "${lugar}" debe ser un número igual o mayor que cero`,
      );
    }
    const normalizedName = lugar.toLocaleLowerCase();
    if (seen.has(normalizedName)) {
      throw new ValidationError(`La zona "${lugar}" está duplicada`);
    }
    seen.add(normalizedName);
    return { lugar, precio };
  });
}

function normalizeJsonArray(value, field) {
  if (!Array.isArray(value)) {
    throw new ValidationError(`"${field}" debe ser un array`);
  }
  return value.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new ValidationError(
        `El elemento ${index + 1} de "${field}" no es válido`,
      );
    }
    return item;
  });
}

function normalizeScheduleRows(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ValidationError(
      '"horarios" debe contener las filas de los siete días',
    );
  }

  const keys = new Set();
  const days = new Set();
  const rows = value.map((row, index) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new ValidationError(`El turno ${index + 1} no es válido`);
    }

    const dia = Number(row.dia);
    const turno = Number(row.turno ?? 0);
    if (!Number.isInteger(dia) || dia < 0 || dia > 6) {
      throw new ValidationError(
        `El día del turno ${index + 1} debe estar entre 0 y 6`,
      );
    }
    if (!Number.isInteger(turno) || turno < 0 || turno > 32767) {
      throw new ValidationError(`El número de turno ${index + 1} no es válido`);
    }
    if (typeof row.open !== "boolean") {
      throw new ValidationError(
        `El estado open del turno ${index + 1} debe ser boolean`,
      );
    }
    if (typeof row.apertura !== "string" || !TIME_RE.test(row.apertura)) {
      throw new ValidationError(
        `La apertura del turno ${index + 1} no tiene formato HH:MM[:SS]`,
      );
    }
    if (typeof row.cierre !== "string" || !TIME_RE.test(row.cierre)) {
      throw new ValidationError(
        `El cierre del turno ${index + 1} no tiene formato HH:MM[:SS]`,
      );
    }

    const key = `${dia}:${turno}`;
    if (keys.has(key))
      throw new ValidationError(`El día ${dia} tiene un turno duplicado`);
    keys.add(key);
    days.add(dia);

    return {
      dia,
      turno,
      open: row.open,
      apertura: normalizeTime(row.apertura),
      cierre: normalizeTime(row.cierre),
    };
  });

  if (days.size !== 7) {
    throw new ValidationError(
      '"horarios" debe incluir al menos una fila para cada uno de los siete días',
    );
  }
  return rows;
}

function normalizeTime(value) {
  return value.length === 5 ? `${value}:00` : value;
}

function normalizeCurrencies(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ValidationError('"monedas" debe contener al menos una moneda');
  }

  const seenNames = new Set();
  let defaults = 0;
  const rows = value.map((currency, index) => {
    if (!currency || typeof currency !== "object" || Array.isArray(currency)) {
      throw new ValidationError(`La moneda ${index + 1} no es válida`);
    }
    const nombre =
      typeof currency.nombre === "string" ? currency.nombre.trim() : "";
    if (!nombre)
      throw new ValidationError(`La moneda ${index + 1} necesita un código`);
    const normalizedName = nombre.toUpperCase();
    if (seenNames.has(normalizedName)) {
      throw new ValidationError(`La moneda "${nombre}" está duplicada`);
    }
    seenNames.add(normalizedName);

    if (
      typeof currency.valor !== "number" ||
      !Number.isFinite(currency.valor) ||
      currency.valor <= 0
    ) {
      throw new ValidationError(
        `La tasa de "${nombre}" debe ser un número mayor que cero`,
      );
    }
    if (typeof currency.defecto !== "boolean") {
      throw new ValidationError(
        `El campo defecto de "${nombre}" debe ser boolean`,
      );
    }
    if (currency.defecto) defaults++;

    const id = currency.id == null ? null : Number(currency.id);
    if (id !== null && (!Number.isSafeInteger(id) || id <= 0)) {
      throw new ValidationError(`El identificador de "${nombre}" no es válido`);
    }

    return {
      id,
      nombre: normalizedName,
      valor: Number(currency.valor.toFixed(6)),
      defecto: currency.defecto,
    };
  });

  if (defaults !== 1) {
    throw new ValidationError(
      "Debe existir exactamente una moneda por defecto",
    );
  }
  return rows;
}

async function syncHorariosForStore(supabase, storeId, incomingRows) {
  if (!storeId)
    throw new ValidationError("El identificador de la tienda es obligatorio");

  const { data: existing, error: readError } = await supabase
    .from("horarios")
    .select("id, sitio_id, dia, turno, open, apertura, cierre")
    .eq("sitio_id", storeId);
  if (readError) throw readError;

  const existingByKey = new Map(
    (existing ?? []).map((row) => [
      `${Number(row.dia)}:${Number(row.turno)}`,
      row,
    ]),
  );
  const incomingKeys = new Set();

  const rowsToUpsert = incomingRows.map((row) => {
    const key = `${row.dia}:${row.turno}`;
    incomingKeys.add(key);
    const oldRow = existingByKey.get(key);
    return {
      ...(oldRow?.id != null ? { id: oldRow.id } : {}),
      sitio_id: storeId,
      ...row,
    };
  });

  // Los turnos que ya existían y no llegaron en el nuevo horario se conservan,
  // pero se marcan open=false. No se borran filas durante una edición.
  for (const [key, oldRow] of existingByKey) {
    if (incomingKeys.has(key)) continue;
    rowsToUpsert.push({
      id: oldRow.id,
      sitio_id: storeId,
      dia: Number(oldRow.dia),
      turno: Number(oldRow.turno),
      open: false,
      apertura: oldRow.apertura ?? "08:00:00",
      cierre: oldRow.cierre ?? "20:00:00",
    });
  }

  const { error } = await supabase
    .from("horarios")
    .upsert(rowsToUpsert, { onConflict: "sitio_id,dia,turno" });
  if (error) throw error;
}

async function syncMonedasForStore(supabase, storeId, incomingCurrencies) {
  if (!storeId)
    throw new ValidationError("El identificador de la tienda es obligatorio");

  const { data: existing, error: readError } = await supabase
    .from("monedas")
    .select("id, nombre, valor, defecto, ui_store")
    .eq("ui_store", storeId);
  if (readError) throw readError;

  const existingById = new Map(
    (existing ?? []).map((row) => [String(row.id), row]),
  );
  const retainedIds = new Set(
    incomingCurrencies
      .map((currency) => currency.id)
      .filter((id) => id != null && existingById.has(String(id)))
      .map(String),
  );
  const removedIds = (existing ?? [])
    .filter((row) => !retainedIds.has(String(row.id)))
    .map((row) => row.id);

  // Verificamos las referencias antes de modificar o eliminar monedas.
  if (removedIds.length > 0) {
    const { count, error: usageError } = await supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("store_id", storeId)
      .in("default_currency_id", removedIds);
    if (usageError) throw usageError;
    if ((count ?? 0) > 0) {
      throw new ValidationError(
        "No se pueden eliminar monedas que todavía utilizan productos",
      );
    }
  }

  const newRows = [];

  // Primero se actualizan las monedas existentes. Nunca se envía un ID local
  // inventado ni un ID perteneciente a otra tienda.
  for (const currency of incomingCurrencies) {
    const oldRow =
      currency.id == null ? null : existingById.get(String(currency.id));

    if (!oldRow) {
      newRows.push({
        nombre: currency.nombre,
        valor: currency.valor,
        defecto: currency.defecto,
        ui_store: storeId,
      });
      continue;
    }

    const { error } = await supabase
      .from("monedas")
      .update({
        nombre: currency.nombre,
        valor: currency.valor,
        defecto: currency.defecto,
      })
      .eq("id", oldRow.id)
      .eq("ui_store", storeId);
    if (error) throw error;
  }

  // Las altas se completan antes de retirar monedas anteriores.
  if (newRows.length > 0) {
    const { error } = await supabase.from("monedas").insert(newRows);
    if (error) throw error;
  }

  // Las eliminaciones son el último paso. Si una lectura, referencia,
  // actualización o alta falla, las monedas existentes no se eliminan.
  if (removedIds.length > 0) {
    const { error } = await supabase
      .from("monedas")
      .delete()
      .eq("ui_store", storeId)
      .in("id", removedIds);
    if (error) throw error;
  }
}

function toClientStore(row) {
  const mapped = mapStore(row);
  const relatedCountry = Array.isArray(row.regions?.countries)
    ? row.regions.countries[0]
    : row.regions?.countries;

  return {
    ...mapped,
    UUID: row.id_uuid,
    sitioweb: row.slug,
    urlPoster: row.poster_url,
    banner: row.banner_url,
    parrrafo: row.description,
    cell: row.phone == null ? "" : String(row.phone),
    region_code: row.region_code ?? "",
    municipality: row.municipality ?? "",
    direccion: row.address ?? "",
    country: row.country_code ?? relatedCountry?.code ?? "",
    country_name: relatedCountry?.name ?? null,
    ubicacion: row.location ?? null,
    envios: normalizeStoredDeliveryZones(row.shipping_config),
    redes: Array.isArray(row.social_links) ? row.social_links : [],
    contacto: Array.isArray(row.contacts) ? row.contacts : [],
    local: row.local_enabled,
    stocks: row.stock_enabled,
    carrito: row.cart_enabled,
    domicilio: row.delivery_enabled,
    color_automatic: row.color_automatic,
    catalog_layout: row.catalog_layout,
    minimalista: row.minimalist,
    view_news: row.show_news,
    category_hidden: row.hide_category_bar,
    horarios: row.horarios ?? [],
    monedas: row.monedas ?? [],
  };
}

function normalizeStoredDeliveryZones(value) {
  const parsed = parseJsonValue(value, []);
  return Array.isArray(parsed)
    ? parsed.map((zone) => ({
        lugar: String(zone?.lugar ?? ""),
        precio: Number(zone?.precio ?? 0),
      }))
    : [];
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

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
    this.status = 422;
  }
}
