import { headers } from "next/headers";
import { LIGHT_ROUTES, ROUTE_DATA_MIGRATED, getRouteMetadata, matchesRoute } from "@/config/navigation/routes";
import { redirect } from "next/navigation";
import MyProvider from "@/context/useContext";
import { fetchStoreData, fetchStoreShellData } from "@/lib/supabaseApi";
import { OrderProducts } from "@/utils/products";
import { fetchGAData } from "@/lib/ga-utils";
import { getServerUser } from "@/lib/server-auth";
import { can } from "@/lib/permissions";
import { BannerAdmin } from "../utils/image";
import { parseJsonValue } from "@/lib/schema-compat";
import ErrorReporter from "@/components/monitoring/ErrorReporter";
import "./globals.css";
import "./navigation.css";

export const dynamic = "force-dynamic";

const adminTitle = "RouAdmin | Panel de administración para tiendas online";
const adminDescription =
  "Administra tu tienda, catálogo, ventas y pedidos desde RouAdmin.";

: BannerAdmin, alt: "RouAdmin, panel de administración" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [BannerAdmin],
    },
  };
}

export default async function AdminLayout({ children }) {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") ?? "/";

  // ── NUEVO: detectar ?add=true para el flujo de multi-cuenta ──────────────
  // El middleware debe reenviar el header "x-search" con la query string,
  // o podemos leerlo directamente desde "x-url" si lo configuras.
  // Como alternativa segura, leemos el referer o x-invoke-path completo.
  // La forma más simple es que el middleware copie la query en un header propio.
  // Si no tienes ese header aún, usamos la URL completa que Next expone.
  const xUrl = headersList.get("x-url") ?? ""; // puedes configurar esto en middleware
  const xSearch = headersList.get("x-search") ?? ""; // alternativa: solo la query string
  const isAddMode = xSearch.includes("add=true") || xUrl.includes("add=true");

  const userData = await getServerUser();
  const userId = userData?.userId ?? null;
  const errorType = userData?.errorType ?? null;

  if (errorType) {
    console.warn(
      `[AdminLayout] ⚠️ Sesión inválida - Tipo: ${errorType}`,
      userData?.error,
    );
  } else if (userId) {
    console.info(`[AdminLayout] ✅ Usuario autenticado: ${userData?.email}`);
  } else {
    console.info("[AdminLayout] ℹ️ Usuario no autenticado - Ruta pública");
  }

  let data = null;
  if (userId && pathname === "/mi-opinion") {
    const metadata = userData.user?.user_metadata ?? {};
    data = {
      user: {
        id: userId,
        email: userData.email,
        name: metadata.name ?? metadata.full_name ?? null,
        image: metadata.avatar_url ?? null,
      },
    };
  }

  if (userId && shouldLoadLayoutData(pathname)) {
    data = ROUTE_DATA_MIGRATED.some((route) => matchesRoute(pathname, route))
      ? await initializeData(userId)
      : await initializeFullData(userId, {
          includeGA: shouldLoadAnalytics(pathname),
        });

    if (data?.store_access_resolved) {
      // El onboarding termina cuando el usuario tiene al menos un contexto de
      // acceso habilitado (propiedad o membresía activa). No se usa el rol
      // global ni se exige un rol de control: los miembros también trabajan.
      if (data.has_store_access === false) {
        redirect("/welcome");
      }
    }
  }

  // Permisos de configuración y módulos operativos: se validan en servidor
  // usando el contexto que ya resolvió el layout.
  const storeRole = data?.store_role ?? (data?.is_store_owner === true ? "owner" : null);

  if (pathname === "/settings" || pathname.startsWith("/settings/")) {
    if (!userId) redirect(`/login?next=${encodeURIComponent(pathname)}`);
    if (pathname !== "/settings/feedback") {
      if (data?.needs_store_selection) redirect("/");
      if (!can(storeRole, "settings")) redirect("/");
    }
  }

  const routePermission = {
    "/reviews": "moderate_reviews",
    "/notifications": "read",
    "/billing/plans": "billing",
  }[pathname];

  if (routePermission) {
    if (!userId) redirect(`/login?next=${encodeURIComponent(pathname)}`);
    if (data?.needs_store_selection) redirect("/");
    if (!can(storeRole, routePermission)) redirect("/");
  }

  return (
    <html lang="es">
      <body>
        <ErrorReporter />
        <MyProvider
          key={userId ?? "guest"}
          user={userId}
          data={data || {}}
          sessionError={errorType}
          isAddMode={isAddMode} // ← NUEVO: prop que controla el guard de redirección
        >
          <main>{children}</main>
        </MyProvider>
      </body>
    </html>
  );
}


function shouldLoadLayoutData(pathname) {
  return !LIGHT_ROUTES.some((route) => matchesRoute(pathname, route));
}

function shouldLoadAnalytics(pathname) {
  return pathname === "/" || matchesRoute(pathname, "/analytics");
}

async function initializeData(userId) {
  if (!userId) return null;

  try {
    const { data, error } = await fetchStoreShellData(userId);

    if (error) {
      console.error("Error fetching store data:", error);
      return {
        user: data?.user ?? null,
        store_role: null,
        store_access_resolved: false,
      };
    }

    if (!data?.store) {
      return {
        user: data?.user ?? null,
        store: null,
        store_role: null,
        has_store_access: false,
        available_store_contexts: data?.available_store_contexts ?? [],
        selected_store_context: null,
        needs_store_selection: false,
        store_access_resolved: true,
      };
    }

    return {
      user: data.user,
      store: data.store,
      store_role: data.store_role ?? null,
      is_store_owner: data.is_store_owner === true,
      has_store_access: true,
      available_store_contexts: data.available_store_contexts ?? [],
      selected_store_context: data.selected_store_context ?? null,
      needs_store_selection: data.needs_store_selection === true,
      access_source: data.access_source ?? null,
      store_active: data.store_active ?? null,
      store_access_resolved: true,
    };
  } catch (error) {
    console.error("Error inicializando datos:", error);
    return null;
  }
}

async function initializeFullData(userId, options = {}) {
  if (!userId) return null;

  const { includeGA = true } = options;

  try {
    const { data, error } = await fetchStoreData(userId);

    if (error) {
      console.error("Error fetching store data:", error);
      return {
        user: data?.user ?? null,
        store_role: null,
        store_access_resolved: false,
      };
    }

    if (!data?.store) {
      return {
        user: data?.user ?? null,
        store: null,
        store_role: null,
        has_store_access: false,
        available_store_contexts: data?.available_store_contexts ?? [],
        selected_store_context: null,
        needs_store_selection: false,
        store_access_resolved: true,
      };
    }

    const store = data.store;
    const categoriasOrdenadas = [...(store.categorias ?? [])].sort(
      (first, second) => (first.order ?? 0) - (second.order ?? 0),
    );
    const productosOrdenados = [...(store.Products ?? [])].sort(
      (first, second) => (first.order ?? 0) - (second.order ?? 0),
    );
    const safeJsonParse = (value, fallback = []) => {
      return parseJsonValue(value, fallback);
    };
    const tiendaParsed = {
      ...store,
      categoria: categoriasOrdenadas,
      envios: safeJsonParse(store.envios, []),
    };
    const productosParsed = OrderProducts(
      productosOrdenados,
      categoriasOrdenadas,
    );
    const gaData =
      includeGA && tiendaParsed.sitioweb
        ? await fetchGAData(tiendaParsed.sitioweb)
        : null;

    return {
      user: data.user,
      store: tiendaParsed,
      ga: gaData,
      products: (productosParsed || []).map((product) => ({
        ...product,
        visitas: product.visitas ?? 0,
        caracteristicas: safeJsonParse(product?.caracteristicas, []),
      })),
      events: [...(data.orders ?? store.Events ?? [])],
      code: store.codeDiscount ?? [],
      store_role: data.store_role ?? null,
      is_store_owner: data.is_store_owner === true,
      has_store_access: true,
      available_store_contexts: data.available_store_contexts ?? [],
      selected_store_context: data.selected_store_context ?? null,
      needs_store_selection: data.needs_store_selection === true,
      access_source: data.access_source ?? null,
      store_active: data.store_active ?? null,
      store_access_resolved: true,
    };
  } catch (error) {
    console.error("Error inicializando datos:", error);
    return null;
  }
}
