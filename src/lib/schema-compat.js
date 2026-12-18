// Compatibilidad entre el esquema normalizado de Supabase y los nombres que
// todavía consumen las pantallas de RouAdmin. Se conservan las columnas nuevas
// y se añaden aliases de UI; no se escriben aliases en la base de datos.

export function mapCategory(row) {
  if (!row) return row;
  return {
    ...row,
    order: row.sort_order ?? row.order ?? 0,
    storeId: row.store_id ?? row.storeId,
  };
}

export function parseJsonValue(value, fallback = []) {
  if (value == null || value === "") return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function mapProduct(row) {
  if (!row) return row;
  const characteristics = parseJsonValue(
    row.characteristics ?? row.caracteristicas,
    [],
  );
  return {
    ...row,
    productId: row.product_id ?? row.productId,
    storeId: row.store_id ?? row.storeId,
    caja: row.category_id ?? row.caja,
    default_moneda: row.default_currency_id ?? row.default_moneda,
    descripcion: row.description ?? row.descripcion,
    venta: row.for_sale ?? row.venta,
    favorito: row.favorite ?? row.favorito,
    caracteristicas: Array.isArray(characteristics) ? characteristics : [],
    creado: row.created_at ?? row.creado,
    order: row.sort_order ?? row.order ?? 0,
    product_variants: row.product_variants ?? row.variants ?? [],
    coment: (row.coment ?? row.product_comments ?? []).map(mapComment),
  };
}

export function mapComment(row) {
  if (!row) return row;
  return {
    ...row,
    comentario: row.comment ?? row.comentario,
    rating: row.rating ?? 0,
  };
}

export function mapDiscountCode(row) {
  if (!row) return row;
  return {
    ...row,
    storeID: row.store_id ?? row.storeID,
    expires: row.expires_at ?? row.expires,
  };
}

export function mapNotification(row) {
  if (!row) return row;
  return {
    ...row,
    userID: row.user_id ?? row.userID,
    visto: row.is_read ?? row.visto ?? false,
  };
}

function hasAny(row, keys) {
  return keys.some((key) => Object.prototype.hasOwnProperty.call(row, key));
}

function assignIfPresent(target, key, sourceKeys, resolve) {
  if (hasAny(target, sourceKeys)) {
    target[key] = resolve();
  }
}

export function mapStore(row) {
  if (!row) return row;

  const mapped = { ...row };

  // Aliases de UI. Solo se agregan cuando la fila trae la columna/alias origen.
  // Esto evita que una consulta parcial (por ejemplo el shell de tienda) pise
  // valores ya cargados en memoria con defaults vacíos.
  assignIfPresent(mapped, "UUID", ["id_uuid", "UUID"], () => row.id_uuid ?? row.UUID);
  assignIfPresent(mapped, "sitioweb", ["slug", "sitioweb"], () => row.slug ?? row.sitioweb);
  assignIfPresent(mapped, "urlPoster", ["poster_url", "urlPoster"], () => row.poster_url ?? row.urlPoster);
  assignIfPresent(mapped, "parrrafo", ["description", "parrrafo"], () => row.description ?? row.parrrafo);
  assignIfPresent(mapped, "Editor", ["editor_id", "Editor"], () => row.editor_id ?? row.Editor);
  if (hasAny(row, ["phone", "cell"])) {
    mapped.cell = row.phone == null ? (row.cell ?? "") : String(row.phone);
  }
  assignIfPresent(mapped, "region", ["region_code", "region"], () => row.region_code ?? row.region ?? "");
  assignIfPresent(mapped, "municipality", ["municipality", "municipio"], () => row.municipality ?? row.municipio ?? "");
  assignIfPresent(mapped, "direccion", ["address", "direccion"], () => row.address ?? row.direccion ?? "");
  if (hasAny(row, ["country_code", "country"])) {
    mapped.country = row.country_code ?? row.country ?? "";
    mapped.country_code = row.country_code ?? null;
  }
  assignIfPresent(mapped, "ubicacion", ["location", "ubicacion"], () => row.location ?? row.ubicacion ?? null);
  assignIfPresent(mapped, "tipo", ["category_type", "tipo"], () => row.category_type ?? row.tipo);
  assignIfPresent(mapped, "login", ["login_enabled", "login"], () => row.login_enabled ?? row.login);
  assignIfPresent(mapped, "banner", ["banner_url", "banner"], () => row.banner_url ?? row.banner);
  assignIfPresent(mapped, "domicilio", ["delivery_enabled", "domicilio"], () => row.delivery_enabled ?? row.domicilio);
  assignIfPresent(mapped, "redes", ["social_links", "redes"], () => row.social_links ?? row.redes ?? []);
  assignIfPresent(mapped, "contacto", ["contacts", "contacto"], () => row.contacts ?? row.contacto ?? []);
  assignIfPresent(mapped, "local", ["local_enabled", "local"], () => row.local_enabled ?? row.local);
  assignIfPresent(mapped, "stocks", ["stock_enabled", "stocks"], () => row.stock_enabled ?? row.stocks);
  assignIfPresent(mapped, "carrito", ["cart_enabled", "carrito"], () => row.cart_enabled ?? row.carrito);
  assignIfPresent(mapped, "limit", ["limit_value", "limit"], () => row.limit_value ?? row.limit);
  assignIfPresent(mapped, "plan", ["plan_id", "plan"], () => row.plan_id ?? row.plan);
  assignIfPresent(mapped, "plan_vence", ["plan_expires_at", "plan_vence"], () => row.plan_expires_at ?? row.plan_vence);
  assignIfPresent(mapped, "color_automatic", ["color_automatic"], () => row.color_automatic);
  assignIfPresent(mapped, "catalog_layout", ["catalog_layout"], () => row.catalog_layout);
  assignIfPresent(mapped, "minimalista", ["minimalist", "minimalista"], () => row.minimalist ?? row.minimalista);
  assignIfPresent(mapped, "view_news", ["show_news", "view_news"], () => row.show_news ?? row.view_news);
  assignIfPresent(mapped, "category_hidden", ["hide_category_bar", "category_hidden"], () => row.hide_category_bar ?? row.category_hidden);
  if (hasAny(row, ["shipping_config", "envios"])) {
    mapped.envios = parseJsonValue(row.shipping_config ?? row.envios, []);
  }
  if (hasAny(row, ["horarios"])) {
    mapped.horarios = row.horarios ?? [];
  }
  if (hasAny(row, ["monedas"])) {
    mapped.monedas = row.monedas ?? [];
  }
  if (hasAny(row, ["categorias", "categories"])) {
    const categories = row.categorias ?? row.categories ?? [];
    mapped.categorias = categories.map(mapCategory);
  }
  if (hasAny(row, ["Products", "products"])) {
    const products = row.Products ?? row.products ?? [];
    mapped.Products = products.map(mapProduct);
  }
  if (hasAny(row, ["codeDiscount", "discount_codes"])) {
    const discountCodes = row.codeDiscount ?? row.discount_codes ?? [];
    mapped.codeDiscount = discountCodes.map(mapDiscountCode);
  }
  if (hasAny(row, ["coment", "store_comments"])) {
    const comments = row.coment ?? row.store_comments ?? [];
    mapped.coment = comments.map(mapComment);
  }

  return mapped;
}

export function mapStores(rows) {
  return (rows ?? []).map(mapStore);
}
