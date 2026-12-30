import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { createServerAuthFetch } from "@/lib/auth/server-refresh-fetch";

const authFetch = createServerAuthFetch();

const PUBLIC_AUTH_ROUTES = new Set([
  "/login",
  "/createAccount",
  "/forgotPassword",
  "/resetPassword",
  "/auth/callback",
  "/auth/verification",
  "/updatePassword",
  "/updatePassword/updatePassword",
]);

function isPublicAuthRoute(pathname) {
  return PUBLIC_AUTH_ROUTES.has(pathname);
}

export async function proxy(request) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  requestHeaders.set("x-search", request.nextUrl.search);

  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  // El callback intercambia el código por una sesión; no debe competir con
  // una renovación previa durante ese mismo request.
  if (isPublicAuthRoute(request.nextUrl.pathname)) return response;

  // Los prefetch del router no deben renovar tokens ni competir con la
  // navegación real, que es la que persiste las cookies de sesión.
  if (
    request.headers.has("next-router-prefetch") ||
    request.headers.has("next-router-segment-prefetch")
  ) {
    return response;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error("[Supabase Proxy] Faltan variables públicas de configuración.");
    return response;
  }

  const responseCookies = new Map();
  const responseHeaders = new Map();
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    global: { fetch: authFetch },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, cacheHeaders) {
        // Actualiza la cookie del request para que los Server Components
        // reciban el JWT renovado en esta misma navegación.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());

        cookiesToSet.forEach(({ name, value, options }) => {
          responseCookies.set(name, { value, options });
        });
        Object.entries(cacheHeaders ?? {}).forEach(([name, value]) => {
          responseHeaders.set(name, value);
        });

        response = NextResponse.next({
          request: { headers: requestHeaders },
        });

        // La respuesta debe conservar los cookies y cabeceras de caché que
        // Supabase SSR devuelve al renovar la sesión.
        responseCookies.forEach(({ value, options }, name) => {
          response.cookies.set(name, value, options);
        });
        responseHeaders.forEach((value, name) => {
          response.headers.set(name, value);
        });
        if (cookiesToSet.length > 0) {
          response.headers.set("Cache-Control", "private, no-store");
        }
      },
    },
  });

  // getClaims valida la firma del JWT y permite que @supabase/ssr renueve la
  // sesión cuando corresponde. getSession no debe usarse como guard de servidor.
  const { error } = await supabase.auth.getClaims();
  if (error) {
    console.warn("[Supabase Proxy] No se pudo validar/renovar el JWT:", error.message);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)",
  ],
};
