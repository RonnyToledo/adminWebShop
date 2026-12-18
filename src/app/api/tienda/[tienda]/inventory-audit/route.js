import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";
import { requireStoreAccess } from "@/lib/store-membership";

const json = (body, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "no-store" },
});

async function getStoreContext(params, permission = "read") {
  const { supabase, user } = await requireRouteUser();
  const { tienda: slug } = await params;
  const { data: store, error } = await supabase
    .from("stores")
    .select("id_uuid, slug, name, stock_enabled, plan_id, plan_expires_at")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw error;
  if (!store) return { response: json({ message: "Tienda no encontrada." }, 404) };

  const access = await requireStoreAccess(supabase, user.id, store.id_uuid, permission);
  if (!access.granted) return { response: json({ message: access.message }, access.status) };

  return { supabase, user, store };
}

async function assertInventoryFeature(supabase, store) {
  if (store.stock_enabled !== true) {
    return { allowed: false, status: 403, message: "Activa el control de inventario en los datos del negocio antes de auditar existencias." };
  }

  const { data: activeRows, error: activeError } = await supabase
    .from("store_subscriptions")
    .select("plan_id, status, starts_at, expires_at, created_at")
    .eq("store_id", store.id_uuid)
    .in("status", ["active", "trial"])
    .lte("starts_at", new Date().toISOString())
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order("created_at", { ascending: false })
    .limit(1);
  if (activeError) throw activeError;

  let planId = activeRows?.[0]?.plan_id ?? null;
  if (!planId) {
    const { count, error: historyError } = await supabase
      .from("store_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("store_id", store.id_uuid);
    if (historyError) throw historyError;
    if ((count ?? 0) === 0) planId = store.plan_id;
  }

  const subscriptionExpiry = activeRows?.[0]?.expires_at ?? null;
  const effectiveExpiry = activeRows?.[0] ? subscriptionExpiry : store.plan_expires_at;
  if (!planId || (effectiveExpiry && new Date(effectiveExpiry) <= new Date())) {
    return { allowed: false, status: 403, message: "El plan actual no habilita el inventario." };
  }

  const { data: feature, error: featureError } = await supabase
    .from("plan_features")
    .select("enabled")
    .eq("plan_id", planId)
    .eq("feature_key", "inventory")
    .maybeSingle();
  if (featureError) throw featureError;

  return feature?.enabled === true
    ? { allowed: true }
    : { allowed: false, status: 403, message: "La auditoría de inventario está disponible en los planes que incluyen esta función." };
}

export async function GET(_request, { params }) {
  try {
    const ctx = await getStoreContext(params, "read");
    if (ctx.response) return ctx.response;

    const feature = await assertInventoryFeature(ctx.supabase, ctx.store);
    if (!feature.allowed) return json({ message: feature.message, feature: "inventory" }, feature.status);

    const { data, error } = await ctx.supabase
      .from("inventory_audits")
      .select("id, status, created_by, created_at, started_at, completed_at, notes, items:inventory_audit_items(id, product_id, variant_id, product_title, variant_label, initial_stock, counted_stock, counted_at, expected_stock_at_count, difference_at_count, applied_delta)")
      .eq("store_id", ctx.store.id_uuid)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) throw error;
    return json({ store: { name: ctx.store.name, slug: ctx.store.slug }, audits: data ?? [] });
  } catch (error) {
    console.error("[GET inventory-audit]", error);
    return json({ message: error?.message ?? "No se pudo cargar la auditoría." }, error?.status ?? 500);
  }
}

export async function POST(_request, { params }) {
  try {
    const ctx = await getStoreContext(params, "write");
    if (ctx.response) return ctx.response;

    const feature = await assertInventoryFeature(ctx.supabase, ctx.store);
    if (!feature.allowed) return json({ message: feature.message, feature: "inventory" }, feature.status);

    const { data, error } = await ctx.supabase.rpc("create_inventory_audit", {
      p_store_id: ctx.store.id_uuid,
    });
    if (error) throw error;
    return json({ message: "Auditoría iniciada.", audit_id: data }, 201);
  } catch (error) {
    console.error("[POST inventory-audit]", error);
    const status = error?.code === "42501" ? 403 : error?.code === "22023" ? 409 : error?.status ?? 500;
    return json({ message: error?.message ?? "No se pudo iniciar la auditoría." }, status);
  }
}

export async function PATCH(request, { params }) {
  try {
    const ctx = await getStoreContext(params, "write");
    if (ctx.response) return ctx.response;

    const feature = await assertInventoryFeature(ctx.supabase, ctx.store);
    if (!feature.allowed) return json({ message: feature.message, feature: "inventory" }, feature.status);

    const body = await request.json();
    if (body?.action === "count") {
      const count = Number(body.counted_stock);
      if (!Number.isInteger(count) || count < 0) {
        return json({ message: "El conteo debe ser un entero igual o mayor que cero." }, 400);
      }
      const { error } = await ctx.supabase.rpc("set_inventory_audit_count", {
        p_audit_id: body.audit_id,
        p_item_id: body.item_id,
        p_counted_stock: count,
      });
      if (error) throw error;
      return json({ message: "Conteo guardado." });
    }

    if (body?.action === "complete") {
      const { data, error } = await ctx.supabase.rpc("complete_inventory_audit", {
        p_audit_id: body.audit_id,
      });
      if (error) throw error;
      return json({ message: "Auditoría conciliada.", summary: data });
    }

    return json({ message: "Acción de auditoría no válida." }, 400);
  } catch (error) {
    console.error("[PATCH inventory-audit]", error);
    const status = error?.code === "42501" ? 403 : error?.code === "22023" ? 409 : error?.status ?? 500;
    return json({ message: error?.message ?? "No se pudo actualizar la auditoría." }, status);
  }
}
