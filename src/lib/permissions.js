// lib/permissions.js  ← archivo nuevo
export const STORE_PERMISSIONS = {
  owner: [
    "read",
    "write",
    "delete",
    "settings",
    "members",
    "billing",
    "analytics",
  ],
  admin: ["read", "write", "delete", "settings", "members", "analytics"],
  editor: ["read", "write"],
  analyst: ["read", "analytics"],
  support: ["read", "write:orders"],
};

export const NAV_PERMISSIONS = {
  // group name → acción mínima requerida
  "": "read", // sin grupo (home)
  Catálogo: "write",
  Contenido: "write",
  Pedidos: "read",
  Marketing: "write",
  Analíticas: "analytics",
  Configuración: "settings",
  Equipo: "members",
};

const STORE_OWNER_ROLES = new Set(["owner", "admin", "manager"]);

/**
 * Roles de tienda que implican control sobre la tienda (owner/admin o el rol
 * global legacy "manager"). Se usa para detectar onboarding completado:
 * crear una tienda no siempre eleva `public.user.role` (depende de cómo se
 * desplegó la función create_sitio), pero la propiedad queda reflejada en
 * store_role / Sitios.Editor. Solo los roles de control saltan el bloqueo
 * de /welcome; los miembros invitados con roles de menor privilegio
 * (editor/analyst/support) siguen aterrizando en la vista de membresías.
 */
export function hasElevatedStoreRole(storeRole) {
  return typeof storeRole === "string" && STORE_OWNER_ROLES.has(storeRole);
}

/**
 * @param {string} storeRole
 * @param {string} action
 */
export function can(storeRole, action) {
  if (!storeRole) return false;
  return (STORE_PERMISSIONS[storeRole] ?? []).includes(action);
}

/**
 * Dado un array de acciones, devuelve true si el rol tiene TODAS.
 */
export function canAll(storeRole, actions) {
  return actions.every((a) => can(storeRole, a));
}
