// Preferencia de tienda (solo navegación). La autorización real se valida
// siempre contra Supabase mediante get_my_store_access_contexts.
export const SELECTED_STORE_COOKIE = "rouadmin_selected_store";
export const SELECTED_STORE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/**
 * Normaliza la respuesta de get_my_store_access_contexts (y la de los
 * resolvedores legacy) a un contrato estable para el frontend.
 */
export function normalizeStoreContexts(rawContexts) {
  if (!Array.isArray(rawContexts)) return [];

  // Una sola fila por tienda: la propiedad gana sobre una membresía.
  const byStore = new Map();

  for (const item of rawContexts) {
    if (!item || typeof item !== "object") continue;

    const storeId = String(item.store_id ?? item.storeId ?? "").trim();
    if (!storeId) continue;

    const context = {
      store_id: storeId,
      store_name: item.store_name ?? item.storeName ?? "Tienda",
      slug: item.slug ?? null,
      store_active: item.store_active ?? item.storeActive ?? null,
      store_role: String(item.store_role ?? item.storeRole ?? "editor"),
      access_source: item.access_source === "owner" ? "owner" : "membership",
      membership_active: item.membership_active ?? null,
      access_enabled: item.access_enabled !== false,
      created_at: item.created_at ?? null,
    };

    const previous = byStore.get(storeId);
    if (
      !previous ||
      (previous.access_source !== "owner" &&
        context.access_source === "owner")
    ) {
      byStore.set(storeId, context);
    }
  }

  return [...byStore.values()].sort((first, second) => {
    if (first.access_source !== second.access_source) {
      return first.access_source === "owner" ? -1 : 1;
    }
    return String(first.store_name).localeCompare(
      String(second.store_name),
      "es",
    );
  });
}

/**
 * Elige el contexto de trabajo. La cookie solo es una preferencia: si apunta a
 * una tienda sin acceso, se ignora. Con varias tiendas habilitadas se exige
 * una selección explícita.
 */
export function pickStoreContext(contexts, preferredStoreId) {
  const enabled = (contexts ?? []).filter((context) => context.access_enabled);

  if (enabled.length === 0) {
    return { context: null, needsSelection: false };
  }

  if (preferredStoreId) {
    const match = enabled.find(
      (context) => context.store_id === preferredStoreId,
    );
    if (match) return { context: match, needsSelection: false };
  }

  return {
    context: enabled[0],
    needsSelection: enabled.length > 1,
  };
}

export function countEnabledContexts(contexts) {
  return (contexts ?? []).filter((context) => context.access_enabled).length;
}
