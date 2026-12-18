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
    "moderate_reviews",
  ],
  admin: ["read", "write", "delete", "settings", "members", "analytics"],
  editor: ["read", "write"],
  analyst: ["read", "analytics"],
  support: ["read", "write:orders"],
};

export const NAV_PERMISSIONS = {
  Inicio: "read",
  Catálogo: "write",
  Inventario: "write",
  Ventas: "read",
  Marketing: "write",
  Contenido: "write",
  Opiniones: "moderate_reviews",
  Equipo: "members",
  Configuración: "settings",
  Suscripción: "billing",
  Notificaciones: "read",
  "Cuenta y ayuda": "read",
};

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
