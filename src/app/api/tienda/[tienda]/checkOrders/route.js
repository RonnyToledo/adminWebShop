import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";
import { calculateOrderEditSummary } from "@/lib/order-edit-summary";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

async function getContext(request, context) {
  const { supabase, user } = await requireRouteUser();
  const { tienda } = await context.params;

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select("id_uuid, stock_enabled")
    .eq("slug", tienda)
    .maybeSingle();

  if (storeError) throw storeError;
  if (!store) {
    return { error: json({ error: "Tienda no encontrada." }, 404) };
  }

  const access = await requireStoreAccess(
    supabase,
    user?.id ?? user?.userId,
    store.id_uuid,
    "write",
  );
  if (!access.granted) {
    return { error: json({ error: access.message }, access.status) };
  }

  return { supabase, user, store: { UUID: store.id_uuid, stocks: store.stock_enabled } };
}

/** Resuelve un identificador de pedido (uuid, external_order_id o legacy). */
async function resolveOrder(supabase, storeId, raw) {
  const value = String(raw ?? "").trim();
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

    // legacy_events view no longer exists; historical orders resolve by
    // id/external_order_id/legacy_event_id.
    return null;
  }

  const legacyNum = Number(value);
  if (!Number.isFinite(legacyNum)) return null;

  const byLegacyId = await supabase
    .from("orders")
    .select("*")
    .eq("legacy_event_id", legacyNum)
    .eq("store_id", storeId)
    .maybeSingle();
  if (byLegacyId.error) throw byLegacyId.error;
  return byLegacyId.data ?? null;
}

async function addHistory(supabase, order, newStatus, reason) {
  if (!newStatus || newStatus === order.status) return;
  const { error } = await supabase.from("order_status_history").insert({
    order_id: order.id,
    previous_status: order.status,
    new_status: newStatus,
    reason: reason ?? null,
    metadata: { source: "checkOrders" },
  });
  if (error) throw error;
}

/** Ajusta stock de las variantes implicadas. delta > 0 = restituir. */
async function adjustStock(supabase, items, store) {
  if (!store?.stocks) return;
  // Orden estable de bloqueo para reducir deadlocks con el snapshot de una
  // auditoría física que bloquea las mismas variantes por identificador.
  const orderedItems = [...items].sort((a, b) =>
    String(a.variantId ?? "").localeCompare(String(b.variantId ?? "")),
  );
  for (const item of orderedItems) {
    const delta = Number(item.stockDelta ?? 0);
    const variantId = item.variantId;
    if (!variantId || !Number.isFinite(delta) || delta === 0) continue;

    const { data: current, error: readError } = await supabase
      .from("product_variants")
      .select("stock")
      .eq("id", variantId)
      .maybeSingle();
    if (readError) throw readError;
    if (!current) continue;

    const nextStock =
      delta > 0
        ? Number(current.stock ?? 0) + delta
        : Math.max(0, Number(current.stock ?? 0) + delta);

    const { error: updateError } = await supabase
      .from("product_variants")
      .update({ stock: nextStock, updated_at: new Date().toISOString() })
      .eq("id", variantId);
    if (updateError) throw updateError;
  }
}

// Marcar pedidos como vistos (antes: RPC mark_events_visto_true sobre Events).
export async function POST(request, params) {
  try {
    const ctx = await getContext(request, params);
    if (ctx.error) return ctx.error;
    const { supabase, store } = ctx;

    const body = await request.json();
    const uids = body?.uids;
    if (!Array.isArray(uids) || uids.length === 0) {
      return json({ error: "El cuerpo debe incluir un array de uids válido" }, 400);
    }

    const ids = [];
    for (const uid of uids) {
      const order = await resolveOrder(supabase, store.UUID, uid);
      if (order) ids.push(order.id);
    }
    if (!ids.length) return json({ error: "No se encontraron pedidos." }, 404);

    const { data, error } = await supabase
      .from("orders")
      .update({ is_seen: true, updated_at: new Date().toISOString() })
      .in("id", ids)
      .eq("store_id", store.UUID)
      .select("id, is_seen");

    if (error) throw error;
    return json({ message: "Pedidos marcados como vistos", data });
  } catch (error) {
    console.error("POST checkOrders error:", error);
    return json({ error: error.message ?? String(error) }, 500);
  }
}

// Modificar cantidades de un pedido (antes: RPC update_event_adjust_stock).
export async function PUT(request, params) {
  try {
    const ctx = await getContext(request, params);
    if (ctx.error) return ctx.error;
    const { supabase, store } = ctx;

    const body = await request.json();
    const identifier = body?.UID_Venta ?? body?.order_id ?? body?.id;
    const order = await resolveOrder(supabase, store.UUID, identifier);
    if (!order) return json({ error: "Pedido no encontrado." }, 404);

    let desc = body?.desc;
    if (typeof desc === "string") desc = JSON.parse(desc);
    if (!desc || !Array.isArray(desc.pedido)) {
      return json({ error: "El campo desc.pedido debe ser un arreglo." }, 400);
    }

    const { data: currentItems, error: itemsError } = await supabase
      .from("order_items")
      .select("*")
      .eq("order_id", order.id);
    if (itemsError) throw itemsError;

    const adjustments = [];
    for (const incoming of desc.pedido) {
      const ref = incoming?.productId ?? incoming?.product_id ?? incoming?.id;
      const current = (currentItems ?? []).find(
        (item) => item.product_ref === String(ref) || String(item.product_numeric_id) === String(ref),
      );
      if (!current) continue;

      const newQty = Math.max(0, Number(incoming?.Cant ?? current.quantity) || 0);
      const newStock =
        newQty +
        (Array.isArray(incoming?.agregados)
          ? incoming.agregados.reduce(
              (sum, ag) => sum + Math.max(0, Number(ag?.cant ?? 0) || 0),
              0,
            )
          : 0);
      const oldStock = Number(current.stock_quantity ?? 0);
      const price = Number(incoming?.price ?? current.unit_price ?? 0);

      const { error: updateError } = await supabase
        .from("order_items")
        .update({
          quantity: newQty,
          unit_price: price,
          line_total: newQty * price,
          selected_options: incoming?.selected_variant ?? current.selected_options,
          product_snapshot: { ...(current.product_snapshot ?? {}), ...incoming },
          stock_quantity: newStock,
        })
        .eq("id", current.id);
      if (updateError) throw updateError;

      if (newStock !== oldStock) {
        adjustments.push({
          variantId: current.variant_id,
          // Restituimos la diferencia que ya no se consumirá.
          stockDelta: oldStock - newStock,
        });
      }
    }

    await adjustStock(supabase, adjustments, store);

    const nextDesc = {
      ...(order.legacy_desc ?? {}),
      ...desc,
    };
    const summary = calculateOrderEditSummary(
      desc,
      order.shipping_cost ?? desc.shipping ?? 0,
    );
    nextDesc.total = summary.total;
    const { data: updated, error: orderError } = await supabase
      .from("orders")
      .update({
        total: summary.total,
        subtotal: summary.subtotal,
        item_count: summary.itemCount,
        legacy_desc: nextDesc,
        description: desc.descripcion ?? order.description,
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id)
      .eq("store_id", store.UUID)
      .select("*")
      .single();
    if (orderError) throw orderError;

    await addHistory(supabase, order, order.status, "Pedido modificado");

    return json({ message: "Pedido actualizado", data: updated });
  } catch (error) {
    console.error("PUT checkOrders error:", error);
    return json({ error: error.message ?? String(error) }, 500);
  }
}

// Cancelar pedido y restituir inventario (antes: RPC rollback_order_and_restock).
export async function DELETE(request, params) {
  try {
    const ctx = await getContext(request, params);
    if (ctx.error) return ctx.error;
    const { supabase, store } = ctx;

    const raw = await request.text();
    const body = raw ? JSON.parse(raw) : {};
    const identifier = body?.uid ?? body?.order_id ?? body?.id;
    const order = await resolveOrder(supabase, store.UUID, identifier);
    if (!order) return json({ error: "Pedido no encontrado." }, 404);

    const { data: items, error: itemsError } = await supabase
      .from("order_items")
      .select("id, variant_id, stock_quantity")
      .eq("order_id", order.id);
    if (itemsError) throw itemsError;

    const restockPerformed = Boolean(store.stocks) && (items ?? []).length > 0;
    await adjustStock(
      supabase,
      (items ?? []).map((item) => ({
        variantId: item.variant_id,
        stockDelta: Number(item.stock_quantity ?? 0),
      })),
      store,
    );

    const { data: updated, error: updateError } = await supabase
      .from("orders")
      .update({
        status: "cancelled",
        is_seen: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id)
      .eq("store_id", store.UUID)
      .select("id, status")
      .single();
    if (updateError) throw updateError;

    await addHistory(supabase, order, "cancelled", "Pedido cancelado desde RouAdmin");

    return json({
      message: restockPerformed
        ? "Pedido cancelado y stock restaurado."
        : "Pedido cancelado. No se realizó restock.",
      result: { restock_performed: restockPerformed, order: updated },
    });
  } catch (error) {
    console.error("DELETE checkOrders error:", error);
    return json({ error: error.message ?? String(error) }, 500);
  }
}

// Cambiar estado del pedido y dejar constancia en order_status_history.
export async function PATCH(request, params) {
  try {
    const ctx = await getContext(request, params);
    if (ctx.error) return ctx.error;
    const { supabase, store } = ctx;

    const body = await request.json();
    const order = await resolveOrder(
      supabase,
      store.UUID,
      body?.uid ?? body?.order_id ?? body?.id,
    );
    if (!order) return json({ error: "Pedido no encontrado." }, 404);

    const status = String(body?.status ?? "").trim();
    if (!status) return json({ error: "Falta el estado." }, 400);

    const { data: updated, error } = await supabase
      .from("orders")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", order.id)
      .eq("store_id", store.UUID)
      .select("id, status")
      .single();
    if (error) throw error;

    await addHistory(supabase, order, status, body?.reason ?? null);
    return json({ message: "Estado actualizado", data: updated });
  } catch (error) {
    console.error("PATCH checkOrders error:", error);
    return json({ error: error.message ?? String(error) }, 500);
  }
}
