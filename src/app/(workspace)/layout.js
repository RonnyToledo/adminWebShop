import { headers } from "next/headers";
import { LIGHT_ROUTES, ROUTE_DATA_MIGRATED, getRouteDefinition, getRouteMetadata, matchesRoute } from "@/config/navigation/routes";
import { redirect } from "next/navigation";
import MyProvider from "@/context/useContext";
import { fetchStoreData, fetchStoreShellData } from "@/lib/supabaseApi";
import { OrderProducts } from "@/utils/products";
import { fetchGAData } from "@/lib/ga-utils";
import { getServerUser } from "@/lib/server-auth";
import { can } from "@/lib/permissions";
import { BannerAdmin } from "@/utils/image";
import { parseJsonValue } from "@/lib/schema-compat";

export const dynamic = "force-dynamic";

const adminTitle = "RouAdmin | Panel de administración para tiendas online";
const adminDescription =
  "Administra tu tienda, catálogo, ventas y pedidos desde RouAdmin.";

export async function generateMetadata() {
  const pathname = (await headers()).get("x-pathname") ?? "/";
  const pageMetadata = getRouteMetadata(pathname);
  const title = pageMetadata ? `${pageMetadata.title} | RouAdmin` : adminTitle;
  const description = pageMetadata?.description ?? adminDescription;

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
    },
    icons: {
      icon: "/icon-192x192.svg",
    },
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "RouAdmin",
      images: [{ url: BannerAdmin, alt: "RouAdmin, panel de administración" }],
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

  const routeDefinition = getRouteDefinition(pathname);
  const routePermission = routeDefinition?.requiredAction;

  // Las rutas de Configuración ya se validaron arriba. El resto de los
  // módulos obtiene su acción requerida del mismo registro que construye
  // el menú y los títulos.
  if (routePermission && !pathname.startsWith("/settings")) {
    if (!userId) redirect(`/login?next=${encodeURIComponent(pathname)}`);
    if (routeDefinition.requiresStore && data?.needs_store_selection) {
      redirect("/welcome");
    }
    if (!can(storeRole, routePermission)) redirect("/");
  }

  return (
    <MyProvider
      key={userId ?? "guest"}
      user={userId}
      data={data || {}}
      sessionError={errorType}
    >
      {children}
    </MyProvider>
  );
}

function shouldLoadLayoutData(pathname) {
  return !LIGHT_ROUTES.some((route) => matchesRoute(pathname, route));
}

function shouldLoadAnalytics(pathname) {
  return pathname === "/" || matchesRoute(pathname, "/sales/analytics");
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
