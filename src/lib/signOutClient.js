"use client";

import { authService } from "@/lib/supabase";

/**
 * Cierre de sesión del cliente compartido por el sidebar de escritorio y la
 * navegación móvil. Limpia la sesión de Supabase y las cookies legacy que
 * algunos flujos todavía escriben a mano.
 */
export async function signOutClient(router) {
  try {
    await authService.signOut();
  } catch (error) {
    console.error("[signOutClient] Error:", error);
  }

  document.cookie = "sb-access-token=; path=/; max-age=0";
  document.cookie = "sb-refresh-token=; path=/; max-age=0";

  await new Promise((resolve) => setTimeout(resolve, 300));
  router.push("/login");
}
