// Compatibilidad de esquema: la base de datos ya usa nombres normalizados
// (`stores`, `products`, `categories`, `product_comments`, `store_comments`,
// `discount_codes`, `notifications`) mientras que la UI de RouAdmin sigue
// leyendo la forma heredada (`UUID`, `sitioweb`, `Products`, `categorias`...).
//
// Estas funciones conservan las claves nuevas y añaden los alias antiguos para
// que las pantallas no necesiten cambios masivos.

export function mapCategory(row) {
  if (!row) return row;
  return {
    ...row,
    // La UI ordena por `order`.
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

export function mapStore(row) {
  if (!row) return row;

  const categories = row.categorias ?? row.categories ?? [];
  const products = row.Products ?? row.products ?? [];
  const discountCodes = row.codeDiscount ?? row.discount_codes ?? [];
  const comments = row.coment ?? row.store_comments ?? [];

  return {
    ...row,
    UUID: row.id_uuid ?? row.UUID,
    sitioweb: row.slug ?? row.sitioweb,
    urlPoster: row.poster_url ?? row.urlPoster,
    parrrafo: row.description ?? row.parrrafo,
    Editor: row.editor_id ?? row.Editor,
    cell: row.phone ?? row.cell,
    region: row.region_code ?? row.region,
    municipio: row.municipality ?? row.municipio,
    tipo: row.category_type ?? row.tipo,
    login: row.login_enabled ?? row.login,
    banner: row.banner_url ?? row.banner,
    domicilio: row.delivery_enabled ?? row.domicilio,
    redes: row.social_links ?? row.redes,
    contacto: row.contacts ?? row.contacto,
    local: row.local_enabled ?? row.local,
    stocks: row.stock_enabled ?? row.stocks,
    carrito: row.cart_enabled ?? row.carrito,
    limit: row.limit_value ?? row.limit,
    plan: row.plan_id ?? row.plan,
    plan_vence: row.plan_expires_at ?? row.plan_vence,
    colorAutomatic: row.color_automatic ?? row.colorAutomatic,
    envios: row.shipping_config ?? row.envios,
    categorias: categories.map(mapCategory),
    Products: products.map(mapProduct),
    codeDiscount: discountCodes.map(mapDiscountCode),
    coment: comments.map(mapComment),
  };
}

export function mapStores(rows) {
  return (rows ?? []).map(mapStore);
}
