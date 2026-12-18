import { createServerSupabase } from "@/lib/supabase-server";

/**
 * Compatibilidad para Route Handlers: comparte la misma fábrica de sesión
 * por petición que utilizan Server Components.
 */
export async function createRouteSupabase() {
  return createServerSupabase();
}

export async function getRouteUser() {
  let supabase = null;
  try {
    supabase = await createServerSupabase();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    return {
      supabase,
      user: error ? null : user,
      error: error ?? null,
    };
  } catch (error) {
    return {
      supabase,
      user: null,
      error,
    };
  }
}

export async function requireRouteUser() {
  const { supabase, user, error } = await getRouteUser();

  if (error || !user) {
    throw new Error(error?.message || "Usuario no autenticado");
  }

  return { supabase, user };
}
