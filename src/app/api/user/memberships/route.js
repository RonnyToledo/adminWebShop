import { NextResponse } from "next/server";
import { requireRouteUser } from "@/lib/route-handler-auth";

function err(msg, status = 400) {
  return NextResponse.json({ error: true, message: msg }, { status });
}

/**
 * GET /api/user/memberships
 *
 * Obtiene los accesos activos del usuario actual: tiendas propias
 * (stores.editor_id) y membresías activas (store_members). La propiedad no se
 * guarda como membresía, por eso se consultan ambas fuentes.
 */
export async function GET() {
  try {
    const { supabase, user } = await requireRouteUser();

    const [membershipsResult, ownedStoresResult] = await Promise.all([
      supabase
        .from("store_members")
        .select("id, store_role, store_id, created_at, active")
        .eq("user_id", user.id)
        .eq("active", true)
        .order("created_at", { ascending: false }),
      supabase
        .from("stores")
        .select("id_uuid, name, editor_id, created_at")
        .eq("editor_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    if (membershipsResult.error) {
      return err(membershipsResult.error.message, 500);
    }
    if (ownedStoresResult.error) {
      return err(ownedStoresResult.error.message, 500);
    }

    const memberships = membershipsResult.data ?? [];
    const ownedStores = ownedStoresResult.data ?? [];
    const storeIds = [
      ...new Set([
        ...memberships.map((membership) => membership.store_id),
        ...ownedStores.map((store) => store.id_uuid),
      ]),
    ].filter(Boolean);

    let storesById = new Map();
    if (storeIds.length > 0) {
      const { data: stores, error } = await supabase
        .from("stores")
        .select("id_uuid, name, editor_id")
        .in("id_uuid", storeIds);
      if (error) return err(error.message, 500);
      storesById = new Map((stores ?? []).map((store) => [store.id_uuid, store]));
    }

    const membershipStoreIds = new Set(
      memberships.map((membership) => membership.store_id),
    );

    const ownedEntries = ownedStores
      .filter((store) => !membershipStoreIds.has(store.id_uuid))
      .map((store) => ({
        id: store.id_uuid,
        store_role: "owner",
        store_id: store.id_uuid,
        created_at: store.created_at,
        active: true,
      }));

    const rows = [...memberships, ...ownedEntries]
      .map((membership) => {
        const store = storesById.get(membership.store_id);
        return {
          ...membership,
          store: store
            ? {
                UUID: store.id_uuid,
                name: store.name,
                Editor: store.editor_id,
              }
            : null,
        };
      })
      .sort((first, second) =>
        String(second.created_at ?? "").localeCompare(
          String(first.created_at ?? ""),
        ),
      );

    return NextResponse.json({ memberships: rows });
  } catch (e) {
    return err(e.message, 500);
  }
}
