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

  // Limpieza de respaldo en el navegador (incluye cookies troceadas y legacy).
  const namesToClear = new Set(["sb-access-token", "sb-refresh-token"]);
  try {
    document.cookie.split(";").forEach((entry) => {
      const name = entry.split("=")[0]?.trim();
      if (
        name &&
        name.startsWith("sb-") &&
        (name.includes("-auth-token") ||
          name.includes("-auth-token-code-verifier"))
      ) {
        namesToClear.add(name);
      }
    });
  } catch {}
  try {
    namesToClear.forEach((name) => {
      document.cookie = `${name}=; path=/; max-age=0`;
    });
  } catch {}

  await new Promise((resolve) => setTimeout(resolve, 300));
  router.push("/login");
}
