// Resolvedor central de accesos multi-tienda. Se usa tanto en Server
// Components/Actions como en Route Handlers.
//
// La fuente de verdad es get_my_store_access_contexts(); la cookie de tienda
// seleccionada es solo una preferencia de navegación y se revalida siempre.
import { cookies } from "next/headers";
import {
  normalizeStoreContexts,
  pickStoreContext,
  SELECTED_STORE_COOKIE,
} from "@/lib/store-context";

export async function loadLegacyStoreContexts(supabase, userId) {
  const [storesResult, membershipsResult] = await Promise.all([
    supabase
      .from("stores")
      .select("id_uuid, name, slug, active, created_at")
      .eq("editor_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("store_members")
      .select("store_id, store_role, active, created_at")
      .eq("user_id", userId)
      .eq("active", true)
      .order("created_at", { ascending: false }),
  ]);

  if (storesResult.error) return { contexts: [], error: storesResult.error };
  if (membershipsResult.error) {
    return { contexts: [], error: membershipsResult.error };
  }

  const contexts = (storesResult.data ?? []).map((store) => ({
    store_id: store.id_uuid,
    store_name: store.name,
    slug: store.slug,
    store_active: store.active,
    store_role: "owner",
    access_source: "owner",
    membership_active: null,
    access_enabled: true,
    created_at: store.created_at,
  }));

  const membershipStoreIds = [
    ...new Set(
      (membershipsResult.data ?? [])
        .map((membership) => membership.store_id)
        .filter(Boolean),
    ),
  ];

  let storesById = new Map();
  if (membershipStoreIds.length > 0) {
    const { data: stores, error } = await supabase
      .from("stores")
      .select("id_uuid, name, slug, active")
      .in("id_uuid", membershipStoreIds);
    if (error) return { contexts: [], error };
    storesById = new Map((stores ?? []).map((store) => [store.id_uuid, store]));
  }

  for (const membership of membershipsResult.data ?? []) {
    if (!membership.store_id) continue;
    if (contexts.some((context) => context.store_id === membership.store_id)) {
      continue;
    }
    const store = storesById.get(membership.store_id);
    contexts.push({
      store_id: membership.store_id,
      store_name: store?.name ?? "Tienda",
      slug: store?.slug ?? null,
      store_active: store?.active ?? null,
      store_role: membership.store_role,
      access_source: "membership",
      membership_active: true,
      access_enabled: true,
      created_at: membership.created_at,
    });
  }

  return { contexts: normalizeStoreContexts(contexts), error: null };
}

export async function loadStoreContexts(supabase, userId) {
  const { data, error } = await supabase.rpc("get_my_store_access_contexts");

  if (!error && Array.isArray(data)) {
    return { contexts: normalizeStoreContexts(data), error: null };
  }

  if (error) {
    console.warn(
      "[store-access] get_my_store_access_contexts no está disponible; se usa el resolvedor de compatibilidad:",
      error.message,
    );
  }

  return loadLegacyStoreContexts(supabase, userId);
}

export async function resolveStoreAccess(
  supabase,
  userId,
  preferredStoreId,
) {
  const { contexts, error } = await loadStoreContexts(supabase, userId);
  if (error) {
    return { contexts: [], context: null, needsSelection: false, error };
  }

  let preferred = preferredStoreId;
  if (preferred === undefined) {
    const cookieStore = await cookies();
    preferred = cookieStore.get(SELECTED_STORE_COOKIE)?.value ?? null;
  }

  const { context, needsSelection } = pickStoreContext(contexts, preferred);

  return {
    contexts,
    context,
    needsSelection,
    accessSource: context?.access_source ?? null,
    error: null,
  };
}
