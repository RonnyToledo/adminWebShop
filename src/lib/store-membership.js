// lib/store-membership.js
import { can } from "@/lib/permissions";

/**
 * Rol efectivo de un usuario en una tienda concreta.
 * La propiedad (stores.editor_id) no se guarda en store_members.
 */
export async function getStoreRole(supabase, userId, storeId) {
  if (!storeId) return { role: null, error: null };

  const { data: ownedStore, error: ownerError } = await supabase
    .from("stores")
    .select("id_uuid")
    .eq("id_uuid", storeId)
    .eq("editor_id", userId)
    .maybeSingle();

  if (ownerError) return { role: null, error: ownerError };
  if (ownedStore) return { role: "owner", error: null };

  const { data: membership, error: membershipError } = await supabase
    .from("store_members")
    .select("store_role")
    .eq("store_id", storeId)
    .eq("user_id", userId)
    .eq("active", true)
    .maybeSingle();

  if (membershipError) return { role: null, error: membershipError };
  return { role: membership?.store_role ?? null, error: null };
}

/**
 * Verifica que el usuario sea miembro activo de la(s) tienda(s) indicada(s)
 * con el permiso requerido. Incluye fallback a tiendas legacy (stores.editor_id).
 *
 * Uso:
 *   const access = await requireStoreAccess(supabase, user?.id, storeId, "write");
 *   if (!access.granted) return NextResponse.json({ message: access.message }, { status: access.status });
 */
export async function requireStoreAccess(
  supabase,
  userId,
  storeIds,
  required = "write",
) {
  const ids = (Array.isArray(storeIds) ? storeIds : [storeIds])
    .filter(Boolean)
    .map((id) => String(id));

  if (ids.length === 0) {
    return { granted: false, status: 400, message: "Falta identificar la tienda." };
  }

  const { data: memberships, error: memberError } = await supabase
    .from("store_members")
    .select("store_id, store_role")
    .eq("user_id", userId)
    .eq("active", true)
    .in("store_id", ids);

  if (memberError) {
    return { granted: false, status: 500, message: "No se pudo validar el acceso." };
  }

  const allowed = new Map(
    (memberships ?? []).map((m) => [String(m.store_id), m.store_role]),
  );

  // Fallback a tiendas legacy donde el usuario era editor/owner
  const missing = ids.filter((id) => !allowed.has(id));
  if (missing.length > 0) {
    const { data: legacyStores, error: legacyError } = await supabase
      .from("stores")
      .select("id_uuid")
      .eq("editor_id", userId)
      .in("id_uuid", missing);

    if (legacyError) {
      return { granted: false, status: 500, message: "No se pudo validar el acceso." };
    }
    for (const store of legacyStores ?? []) {
      allowed.set(String(store.id_uuid), "owner");
    }
  }

  const denied = ids.filter((id) => !allowed.has(id));
  if (denied.length > 0) {
    return { granted: false, status: 403, message: "No tienes acceso a esta tienda." };
  }

  for (const id of ids) {
    const role = allowed.get(id);
    if (!can(role, required)) {
      return { granted: false, status: 403, message: "Tu rol no tiene permiso para esta acción." };
    }
  }

  return { granted: true, membership: Object.fromEntries(allowed) };
}
