// Adaptadores de lectura del modelo normalizado de pedidos.
//
// La UI de RouAdmin estaba construida sobre `Events` (cabecera + JSONB `desc`).
// Supabase ya guarda los pedidos nuevos en `orders` y sus hijos. Este módulo
// reconstruye la forma antigua a partir de las tablas normalizadas para que la
// migración sea progresiva: primero cambiamos la fuente de datos y después se
// podrán ir reescribiendo los componentes contra el modelo nuevo.

const toNumber = (value, fallback = 0) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

/** Convierte una línea de `order_items` al item que esperaba `desc.pedido`. */
export function orderItemToDescItem(item) {
  const snapshot = item.product_snapshot ?? {};
  const variant =
    item.selected_options && Object.keys(item.selected_options).length
      ? item.selected_options
      : (snapshot.selected_variant ?? {});

  return {
    id: item.product_numeric_id ?? snapshot.id ?? null,
    productId: item.product_ref ?? snapshot.productId ?? null,
    title: item.product_title ?? snapshot.title ?? "Producto",
    Cant: toNumber(item.quantity, 0),
    price: toNumber(item.unit_price, 0),
    embalaje: toNumber(snapshot.embalaje, 0),
    priceCompra: toNumber(snapshot.priceCompra, 0),
    image: snapshot.image ?? null,
    caja: item.category_ref ?? snapshot.caja ?? null,
    default_moneda: item.currency_id ?? snapshot.default_moneda ?? null,
    stock: toNumber(item.stock_quantity, 0),
    selected_variant: variant,
    agregados: Array.isArray(snapshot.agregados) ? snapshot.agregados : [],
  };
}

/**
 * Convierte un pedido normalizado (con items, envío y pago) a la forma legacy
 * usada por PedidosTable, PedidoDetalle, Ventas, Home, PDF y WhatsApp.
 */
export function orderToLegacyShape(order, { items = [], shipping = null, payments = [] } = {}) {
  const payment = payments.find((p) => p.status === "pending") ?? payments[0] ?? null;
  const legacyDesc = order.legacy_desc && typeof order.legacy_desc === "object"
    ? order.legacy_desc
    : {};
  const legacyCode =
    legacyDesc.code && typeof legacyDesc.code === "object" ? legacyDesc.code : {};

  const desc = {
    code: {
      name: order.order_code ?? legacyCode.name ?? "",
      discount: toNumber(order.discount_amount, toNumber(legacyCode.discount, 0)),
    },
    pago: order.payment_method ?? payment?.method ?? legacyDesc.pago ?? "",
    lugar:
      order.fulfillment_location ??
      order.shipping_zone ??
      shipping?.zone ??
      legacyDesc.lugar ??
      "",
    total: toNumber(order.total, toNumber(legacyDesc.total, 0)),
    moneda: order.currency ?? payment?.currency ?? legacyDesc.moneda ?? "",
    pedido: items.map(orderItemToDescItem),
    people: order.customer_name ?? legacyDesc.people ?? "",
    shipping: toNumber(order.shipping_cost, toNumber(legacyDesc.shipping, 0)),
    direccion:
      order.shipping_address ?? shipping?.address ?? legacyDesc.direccion ?? "",
    descripcion: order.description ?? legacyDesc.descripcion ?? "",
    phonenumber: String(order.customer_phone ?? legacyDesc.phonenumber ?? ""),
    envio: shipping?.method ?? legacyDesc.envio ?? "",
    provincia: shipping?.zone ?? legacyDesc.provincia ?? "",
    municipio: legacyDesc.municipio ?? "",
  };

  // `UID_Venta` se mantiene como clave estable de UI/URL durante la transición.
  // Los pedidos nuevos usan external_order_id; los migrados no lo tienen, así
  // que caemos al UUID de `orders.id`.
  const publicId = order.external_order_id ?? order.id;

  return {
    id: order.legacy_event_id ?? order.id,
    uid: order.store_id,
    UID_Venta: publicId,
    order_id: order.id,
    external_order_id: order.external_order_id ?? null,
    legacy_event_id: order.legacy_event_id ?? null,
    events: order.event_type ?? "compra",
    visto: order.is_seen,
    status: order.status,
    nombre: order.customer_name ?? "",
    phonenumber: order.customer_phone ?? 0,
    created_at: order.created_at,
    updated_at: order.updated_at,
    descripcion: order.description ?? "",
    user: order.buyer_user_id ?? null,
    desc,
    // Campos planos que antes calculaba la vista `EventsSummary`.
    total: desc.total,
    moneda: desc.moneda,
    pago: desc.pago,
    lugar: desc.lugar,
    num_productos: order.item_count ?? items.length,
    codigo_descuento: desc.code.name,
    descuento_pct: desc.code.discount,
    shipping: desc.shipping,
    direccion: desc.direccion,
    source: order.source,
    shipping_data: shipping,
    payments,
  };
}
