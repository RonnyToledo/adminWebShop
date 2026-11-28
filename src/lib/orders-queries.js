// Consultas de pedidos sobre el modelo normalizado (`orders` + tablas hijas).
// Respeta RLS: todas las consultas llevan el filtro de tienda cuando es posible.

import { orderToLegacyShape } from "./orders-adapter";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function loadChildren(supabase, orderIds) {
  if (!orderIds.length) return { items: new Map(), shipping: new Map(), payments: new Map() };

  const [itemsRes, shippingRes, paymentsRes] = await Promise.all([
    supabase
      .from("order_items")
      .select("*")
      .in("order_id", orderIds)
      .order("line_number", { ascending: true }),
    supabase.from("order_shipping").select("*").in("order_id", orderIds),
    supabase.from("order_payments").select("*").in("order_id", orderIds),
  ]);

  if (itemsRes.error) throw itemsRes.error;
  if (shippingRes.error) throw shippingRes.error;
  if (paymentsRes.error) throw paymentsRes.error;

  const groupBy = (rows) => {
    const map = new Map();
    for (const row of rows ?? []) {
      const list = map.get(row.order_id) ?? [];
      list.push(row);
      map.set(row.order_id, list);
    }
    return map;
  };

  return {
    items: groupBy(itemsRes.data),
    shipping: groupBy(shippingRes.data),
    payments: groupBy(paymentsRes.data),
  };
}

/** Lista paginada de pedidos de una tienda, en la forma que espera la UI. */
export async function fetchOrderViews(supabase, storeId, { from = 0, to = 49 } = {}) {
  const { data: orders, error } = await supabase
    .from("orders")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw error;
  if (!orders?.length) return [];

  const children = await loadChildren(
    supabase,
    orders.map((o) => o.id),
  );

  return orders.map((order) =>
    orderToLegacyShape(order, {
      items: children.items.get(order.id) ?? [],
      shipping: children.shipping.get(order.id)?.[0] ?? null,
      payments: children.payments.get(order.id) ?? [],
    }),
  );
}

/** Pedidos no vistos de una tienda (para PDF / WhatsApp). */
export async function fetchUnseenOrderViews(supabase, storeId) {
  const { data: orders, error } = await supabase
    .from("orders")
    .select("*")
    .eq("store_id", storeId)
    .eq("is_seen", false)
    .order("created_at", { ascending: false });

  if (error) throw error;
  if (!orders?.length) return [];

  const children = await loadChildren(
    supabase,
    orders.map((o) => o.id),
  );

  return orders.map((order) =>
    orderToLegacyShape(order, {
      items: children.items.get(order.id) ?? [],
      shipping: children.shipping.get(order.id)?.[0] ?? null,
      payments: children.payments.get(order.id) ?? [],
    }),
  );
}

async function resolveOrder(supabase, storeId, identifier) {
  const value = String(identifier ?? "").trim();
  if (!value) return null;

  if (UUID_RE.test(value)) {
    const byId = await supabase
      .from("orders")
      .select("*")
      .eq("id", value)
      .eq("store_id", storeId)
      .maybeSingle();
    if (byId.error) throw byId.error;
    if (byId.data) return byId.data;

    const byExternal = await supabase
      .from("orders")
      .select("*")
      .eq("external_order_id", value)
      .eq("store_id", storeId)
      .maybeSingle();
    if (byExternal.error) throw byExternal.error;
    if (byExternal.data) return byExternal.data;

    // Los pedidos históricos migrados no conservan el antiguo UID_Venta
    // (la tabla "Events" ya no existe), así que solo se resuelven por id,
    // external_order_id o legacy_event_id numérico.
    return null;
  }

  // Identificador numérico heredado (legacy_event_id).
  const byLegacyId = await supabase
    .from("orders")
    .select("*")
    .eq("legacy_event_id", Number(value))
    .eq("store_id", storeId)
    .maybeSingle();
  if (byLegacyId.error) throw byLegacyId.error;
  return byLegacyId.data ?? null;
}

/** Detalle completo de un pedido: cabecera, líneas, envío, pago e historial. */
export async function fetchOrderDetailView(supabase, storeId, identifier) {
  const order = await resolveOrder(supabase, storeId, identifier);
  if (!order) return null;

  const [itemsRes, shippingRes, paymentsRes, historyRes] = await Promise.all([
    supabase
      .from("order_items")
      .select("*")
      .eq("order_id", order.id)
      .order("line_number", { ascending: true }),
    supabase.from("order_shipping").select("*").eq("order_id", order.id).maybeSingle(),
    supabase.from("order_payments").select("*").eq("order_id", order.id),
    supabase
      .from("order_status_history")
      .select("*")
      .eq("order_id", order.id)
      .order("created_at", { ascending: true }),
  ]);

  for (const res of [itemsRes, shippingRes, paymentsRes, historyRes]) {
    if (res.error) throw res.error;
  }

  const view = orderToLegacyShape(order, {
    items: itemsRes.data ?? [],
    shipping: shippingRes.data,
    payments: paymentsRes.data ?? [],
  });

  return {
    ...view,
    items: itemsRes.data ?? [],
    shipping: shippingRes.data,
    payments: paymentsRes.data ?? [],
    history: historyRes.data ?? [],
  };
}
