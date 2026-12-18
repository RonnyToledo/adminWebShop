import { headers } from "next/headers";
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

const PUBLIC_ROUTES = [
  "/login",
  "/createAccount",
  "/configPage",
  "/forgotPassword",
  "/resetPassword",
  "/auth/callback",
];

const LIGHT_ROUTES = [
  ...PUBLIC_ROUTES,
  "/welcome",
  "/updatePassword",
  "/conditions-of-service",
  "/teams-of-service",
  "/mi-opinion",
  "/settings/feedback",
];

const ROUTE_DATA_MIGRATED = [
  "/category",
  "/products",
  "/orders",
  "/reviews",
  "/codeDiscount",
  "/blog",
  "/events",
  "/analytics",
  "/configuracion",
  "/theme",
  "/social",
  "/ventas",
  "/newProduct",
  "/configuracion/domicilios",
  "/premium-clientes",
  "/guia",
  "/",
  "/notifications",
  "/planes",
  "/rouai-guide",
  "/settings",
  "/inventory",
];

const adminTitle = "RouAdmin | Panel de administración para tiendas online";
const adminDescription =
  "Administra tu tienda, catálogo, ventas y pedidos desde RouAdmin.";

const ROUTE_METADATA = [
  { route: "/settings/general", title: "Identidad de la tienda", description: "Administra el nombre, la presentación y los recursos visuales de tu negocio." },
  { route: "/settings/business", title: "Datos del negocio", description: "Administra el contacto, la ubicación y las modalidades de atención." },
  { route: "/settings/schedule", title: "Horarios", description: "Configura los días y turnos de atención de tu tienda." },
  { route: "/settings/delivery", title: "Envíos", description: "Administra las zonas y tarifas de entrega." },
  { route: "/settings/payments", title: "Pagos y monedas", description: "Configura la moneda principal y las tasas de conversión." },
  { route: "/settings/theme", title: "Apariencia", description: "Personaliza la apariencia del catálogo de tu tienda." },
  { route: "/settings/social", title: "Redes y contacto", description: "Administra los canales públicos de comunicación." },
  { route: "/settings/notifications", title: "Notificaciones", description: "Consulta y administra las notificaciones de tu tienda." },
  { route: "/settings/reviews", title: "Opiniones", description: "Modera las opiniones de clientes de tu tienda." },
  { route: "/settings/feedback", title: "Mi opinión sobre RouMenu", description: "Administra tu valoración personal de la plataforma." },
  { route: "/settings/legal", title: "Centro legal", description: "Consulta la política de privacidad y las condiciones de servicio." },
  { route: "/settings", title: "Configuración", description: "Administra los datos, la operación y las preferencias de tu tienda." },
  { route: "/inventory/audit", title: "Auditoría de inventario", description: "Compara las existencias físicas con el inventario del sistema." },
  {
    route: "/configuracion/domicilios",
    title: "Domicilios y envíos",
    description: "Configura las opciones de entrega y envío de tu tienda.",
  },
  {
    route: "/blog/new",
    title: "Crear entrada del blog",
    description: "Crea y edita publicaciones para el blog de tu tienda.",
  },
  {
    route: "/blog/",
    title: "Editar entrada del blog",
    description: "Edita una publicación del blog de tu tienda.",
  },
  {
    route: "/events/new",
    title: "Crear evento",
    description: "Crea y planifica un evento para tu tienda.",
  },
  {
    route: "/events/",
    title: "Editar evento",
    description: "Edita la fecha, el lugar y la portada de un evento.",
  },
  {
    route: "/events",
    title: "Eventos",
    description: "Crea y planifica los eventos de tu tienda.",
  },
  {
    route: "/category/",
    title: "Editar categoría",
    description: "Consulta y edita la información de una categoría.",
  },
  {
    route: "/products/",
    title: "Editar producto",
    description: "Consulta y edita la información de un producto.",
  },
  {
    route: "/orders/",
    title: "Detalle del pedido",
    description: "Consulta los productos, pagos y estado de un pedido.",
  },
  {
    route: "/category",
    title: "Categorías",
    description: "Organiza las categorías del catálogo de tu tienda.",
  },
  {
    route: "/products",
    title: "Productos",
    description: "Administra los productos y variantes de tu catálogo.",
  },
  {
    route: "/orders",
    title: "Pedidos",
    description: "Consulta y administra los pedidos de tu tienda.",
  },
  {
    route: "/reviews",
    title: "Opiniones",
    description:
      "Modera las opiniones de tienda y producto, y responde a tus clientes.",
  },
  {
    route: "/codeDiscount",
    title: "Marketing y descuentos",
    description:
      "Administra descuentos y campañas de correo con consentimiento.",
  },
  {
    route: "/blog",
    title: "Blog",
    description: "Administra las publicaciones del blog de tu tienda.",
  },
  {
    route: "/analytics",
    title: "Analíticas",
    description: "Consulta las métricas y el rendimiento de tu tienda.",
  },
  {
    route: "/configuracion",
    title: "Configuración",
    description: "Administra los datos y preferencias de tu tienda.",
  },
  {
    route: "/theme",
    title: "Diseño de tienda",
    description: "Personaliza la apariencia de tu tienda online.",
  },
  {
    route: "/social",
    title: "Redes sociales",
    description: "Administra los enlaces y canales sociales de tu tienda.",
  },
  {
    route: "/ventas",
    title: "Ventas",
    description: "Revisa el resumen y el rendimiento de tus ventas.",
  },
  {
    route: "/newProduct",
    title: "Nuevo producto",
    description: "Agrega un producto nuevo al catálogo de tu tienda.",
  },
  {
    route: "/premium-clientes",
    title: "Clientes premium",
    description: "Administra los clientes y beneficios premium.",
  },
  {
    route: "/guia",
    title: "Guía",
    description: "Encuentra ayuda para configurar y administrar tu tienda.",
  },
  {
    route: "/notifications",
    title: "Notificaciones",
    description: "Consulta las notificaciones de administración de tu tienda.",
  },
  {
    route: "/planes",
    title: "Planes",
    description: "Consulta los planes disponibles para tu tienda.",
  },
  {
    route: "/team",
    title: "Equipo",
    description: "Administra el acceso de los miembros de tu equipo.",
  },
  {
    route: "/rouai-guide",
    title: "RouAI Guide",
    description: "Recibe orientación contextual para utilizar RouAdmin.",
  },
  {
    route: "/mi-opinion",
    title: "Mi opinión sobre RouMenu",
    description: "Consulta y administra tu opinión personal sobre RouMenu.",
  },
  {
    route: "/welcome",
    title: "Bienvenido",
    description: "Completa la configuración inicial de tu tienda en RouAdmin.",
  },
  {
    route: "/updatePassword",
    title: "Actualizar contraseña",
    description: "Actualiza la contraseña de acceso a tu cuenta de RouAdmin.",
  },
  {
    route: "/",
    title: "Inicio",
    description: "Resumen de actividad y accesos rápidos de tu tienda.",
  },
];

export async function generateMetadata() {
  const pathname = (await headers()).get("x-pathname") ?? "/";
  const pageMetadata = ROUTE_METADATA.find(({ route }) =>
    route.endsWith("/")
      ? pathname.startsWith(route)
      : matchesRoute(pathname, route),
  );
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

  // Settings requiere permiso explícito y se valida en servidor usando el
  // contexto que ya cargó el layout; no se hace una segunda consulta de membresía.
  if (pathname === "/settings" || pathname.startsWith("/settings/")) {
    if (!userId) {
      redirect(`/login?next=${encodeURIComponent(pathname)}`);
    }
    // Feedback es una preferencia personal de cuenta y no exige tener tienda.
    if (pathname !== "/settings/feedback") {
      if (data?.needs_store_selection) redirect("/");
      const storeRole = data?.store_role ?? (data?.is_store_owner === true ? "owner" : null);
      const requiredAction = pathname === "/settings/notifications" ? "read" : "settings";
      if (!can(storeRole, requiredAction)) redirect("/");
    }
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

function matchesRoute(pathname, route) {
  return pathname === route || pathname.startsWith(`${route}/`);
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
