/**
 * Contratos de navegación y carga por ruta.
 * Esta es la fuente única para los metadatos y la clasificación de datos
 * consumidos por el layout del workspace. Los aliases se migran de forma gradual.
 */
export const PUBLIC_ROUTES = [
  "/login",
  "/createAccount",
  "/configPage",
  "/forgotPassword",
  "/resetPassword",
  "/auth/callback",
  "/auth/verification",
  "/updatePassword/updatePassword",
];

export const LIGHT_ROUTES = [
  ...PUBLIC_ROUTES,
  "/welcome",
  "/updatePassword",
  "/account/feedback",
  // Aliases legacy: Next redirects los lleva a su ruta canónica antes del layout.
  "/conditions-of-service",
  "/teams-of-service",
  "/mi-opinion",
  "/settings/feedback",
  "/settings/reviews",
  "/settings/notifications",
  "/planes",
  "/guia",
  "/rouai-guide",
  "/configuracion",
  "/configuracion/domicilios",
  "/theme",
  "/social",
  "/newProduct",
  "/products",
  "/category",
  "/orders",
  "/ventas",
  "/analytics",
  "/codeDiscount",
  "/premium-clientes",
  "/blog",
  "/events",
  "/inventory/audit",
];

export const ROUTE_DATA_MIGRATED = [
  "/",
  "/catalog",
  "/inventory",
  "/sales",
  "/marketing",
  "/content",
  "/reviews",
  "/settings",
];

export const NAVIGATION_GROUPS = [
  {
    group: "Inicio",
    requiredAction: "read",
    links: [
      {
        label: "Inicio",
        href: "/",
        icon: "HomeRoundedIcon",
        requiredAction: null,
        requiresStore: false,
      },
    ],
  },
  {
    group: "Catálogo",
    requiredAction: "write",
    links: [
      {
        label: "Productos",
        href: "/catalog/products",
        icon: "Inventory2RoundedIcon",
        requiredAction: "write",
      },
      {
        label: "Categorías",
        href: "/catalog/categories",
        icon: "CategoryRoundedIcon",
        requiredAction: "write",
      },
    ],
  },

  {
    group: "Ventas",
    requiredAction: "read",
    links: [
      {
        label: "Pedidos",
        href: "/sales/orders",
        icon: "ListIcon",
        requiredAction: "read",
      },
      {
        label: "Ventas",
        href: "/sales",
        icon: "AddCardIcon",
        requiredAction: "analytics",
      },
      {
        label: "Analíticas",
        href: "/sales/analytics",
        icon: "BarChartIcon",
        requiredAction: "analytics",
      },
      {
        label: "Descuentos",
        href: "/marketing/discounts",
        icon: "AttachMoneyRoundedIcon",
        requiredAction: "write",
        feature: "promotions",
      },
    ],
  },

  {
    group: "Contenido",
    requiredAction: "write",
    links: [
      {
        label: "Blog",
        href: "/content/blog",
        icon: "BookIcon",
        requiredAction: "write",
        feature: "blog",
      },
      {
        label: "Eventos",
        href: "/content/events",
        icon: "CalendarDays",
        requiredAction: "write",
        feature: "events",
      },

      {
        label: "Opiniones",
        href: "/reviews",
        icon: "ReviewsRoundedIcon",
        requiredAction: "moderate_reviews",
      },
    ],
  },

  {
    group: "Configuración",
    requiredAction: "settings",
    links: [
      {
        label: "Configuración",
        href: "/settings",
        icon: "Settings",
        requiredAction: "settings",
      },
    ],
  },
];

export const ROUTE_METADATA = [
  {
    route: "/reviews",
    title: "Opiniones",
    description:
      "Consulta y modera las opiniones de los clientes de tu tienda.",
  },
  {
    route: "/notifications",
    title: "Notificaciones",
    description: "Consulta y administra las notificaciones de tu tienda.",
  },
  {
    route: "/team",
    title: "Equipo",
    description: "Administra los miembros y permisos de tu tienda.",
  },
  {
    route: "/catalog/products/new",
    title: "Nuevo producto",
    description: "Agrega un producto nuevo al catálogo de tu tienda.",
  },
  {
    route: "/catalog/products/",
    title: "Editar producto",
    description: "Consulta y edita la información de un producto.",
  },
  {
    route: "/catalog/products",
    title: "Productos",
    description: "Administra los productos y variantes de tu catálogo.",
  },
  {
    route: "/catalog/categories/",
    title: "Editar categoría",
    description: "Consulta y edita la información de una categoría.",
  },
  {
    route: "/catalog/categories",
    title: "Categorías",
    description: "Organiza las categorías del catálogo de tu tienda.",
  },
  {
    route: "/inventory/audits",
    title: "Auditorías de inventario",
    description:
      "Compara las existencias físicas con el inventario del sistema.",
  },
  {
    route: "/sales/orders/",
    title: "Detalle del pedido",
    description: "Consulta los productos, pagos y estado de un pedido.",
  },
  {
    route: "/sales/orders",
    title: "Pedidos",
    description: "Consulta y administra los pedidos de tu tienda.",
  },
  {
    route: "/sales/analytics",
    title: "Analíticas",
    description: "Consulta las métricas y el rendimiento de tu tienda.",
  },
  {
    route: "/sales",
    title: "Ventas",
    description: "Revisa el resumen y el rendimiento de tus ventas.",
  },
  {
    route: "/marketing/discounts",
    title: "Descuentos",
    description: "Administra descuentos y campañas comerciales.",
  },
  {
    route: "/marketing/premium-customers",
    title: "Clientes premium",
    description: "Administra los clientes y beneficios premium.",
  },
  {
    route: "/content/blog/new",
    title: "Crear entrada del blog",
    description: "Crea publicaciones para el blog de tu tienda.",
  },
  {
    route: "/content/blog/",
    title: "Editar entrada del blog",
    description: "Edita una publicación del blog de tu tienda.",
  },
  {
    route: "/content/blog",
    title: "Blog",
    description: "Administra las publicaciones del blog de tu tienda.",
  },
  {
    route: "/content/events/new",
    title: "Crear evento",
    description: "Crea y planifica un evento para tu tienda.",
  },
  {
    route: "/content/events/",
    title: "Editar evento",
    description: "Edita la fecha, el lugar y la portada de un evento.",
  },
  {
    route: "/content/events",
    title: "Eventos",
    description: "Crea y planifica los eventos de tu tienda.",
  },
  {
    route: "/help/guide",
    title: "Guía",
    description: "Encuentra ayuda para configurar y administrar tu tienda.",
  },
  {
    route: "/help/rouai",
    title: "RouAI Guide",
    description: "Recibe orientación contextual para utilizar RouAdmin.",
  },
  {
    route: "/legal/privacy",
    title: "Política de privacidad",
    description: "Consulta la política de privacidad de RouAdmin.",
  },
  {
    route: "/legal/terms",
    title: "Condiciones de servicio",
    description: "Consulta las condiciones de servicio de RouAdmin.",
  },
  {
    route: "/settings/account/feedback",
    title: "Mi opinión sobre RouMenu",
    description: "Consulta y administra tu opinión personal sobre RouMenu.",
  },
  {
    route: "/settings/billing/plans",
    title: "Planes y suscripción",
    description: "Consulta los planes disponibles para tu tienda.",
  },
  {
    route: "/settings/help/guide",
    title: "Guía",
    description: "Encuentra ayuda para configurar y administrar tu tienda.",
  },
  {
    route: "/settings/help/rouai",
    title: "RouAI Guide",
    description: "Recibe orientación contextual para utilizar RouAdmin.",
  },
  {
    route: "/settings/team",
    title: "Equipo",
    description: "Administra los miembros y permisos de tu tienda.",
  },
  {
    route: "/settings/general",
    title: "Identidad de la tienda",
    description:
      "Administra el nombre, la presentación y los recursos visuales de tu negocio.",
  },
  {
    route: "/settings/business",
    title: "Datos del negocio",
    description:
      "Administra el contacto, la ubicación y las modalidades de atención.",
  },
  {
    route: "/settings/schedule",
    title: "Horarios",
    description: "Configura los días y turnos de atención de tu tienda.",
  },
  {
    route: "/settings/delivery",
    title: "Envíos",
    description: "Administra las zonas y tarifas de entrega.",
  },
  {
    route: "/settings/payments",
    title: "Pagos y monedas",
    description: "Configura la moneda principal y las tasas de conversión.",
  },
  {
    route: "/settings/theme",
    title: "Apariencia",
    description: "Personaliza la apariencia del catálogo de tu tienda.",
  },
  {
    route: "/settings/social",
    title: "Redes y contacto",
    description: "Administra los canales públicos de comunicación.",
  },
  {
    route: "/settings/notifications",
    title: "Notificaciones",
    description: "Consulta y administra las notificaciones de tu tienda.",
  },
  {
    route: "/settings/reviews",
    title: "Opiniones",
    description: "Modera las opiniones de clientes de tu tienda.",
  },
  {
    route: "/settings/feedback",
    title: "Mi opinión sobre RouMenu",
    description: "Administra tu valoración personal de la plataforma.",
  },
  {
    route: "/account/feedback",
    title: "Mi opinión sobre RouMenu",
    description: "Administra tu valoración personal de la plataforma.",
  },
  {
    route: "/billing/plans",
    title: "Planes y suscripción",
    description: "Consulta los planes disponibles para tu tienda.",
  },
  {
    route: "/settings/legal",
    title: "Centro legal",
    description:
      "Consulta la política de privacidad y las condiciones de servicio.",
  },
  {
    route: "/settings",
    title: "Configuración",
    description:
      "Administra los datos, la operación y las preferencias de tu tienda.",
  },
  {
    route: "/inventory/audit",
    title: "Auditoría de inventario",
    description:
      "Compara las existencias físicas con el inventario del sistema.",
  },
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
    route: "/planes",
    title: "Planes",
    description: "Consulta los planes disponibles para tu tienda.",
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

export function matchesRoute(pathname, route) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function getRouteMetadata(pathname) {
  return (
    ROUTE_METADATA.find(({ route }) =>
      route.endsWith("/")
        ? pathname.startsWith(route)
        : matchesRoute(pathname, route),
    ) ?? null
  );
}

const ROUTE_ACCESS = [
  // Los permisos de páginas no dependen de que exista un enlace visible en el menú.
  { href: "/inventory/audits", requiredAction: "write", requiresStore: true },
  { href: "/marketing/premium-customers", requiredAction: "read", requiresStore: true },
];

const NAVIGATION_ROUTE_ITEMS = NAVIGATION_GROUPS.flatMap((section) =>
  section.links.map((item) => ({
    ...item,
    group: section.group,
    groupRequiredAction: section.requiredAction,
  })),
);

function matchesNavigationPath(pathname, href) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function getRouteDefinition(pathname) {
  const metadata = getRouteMetadata(pathname);
  const navigationRoute = [...NAVIGATION_ROUTE_ITEMS]
    .sort((first, second) => second.href.length - first.href.length)
    .find((item) => matchesNavigationPath(pathname, item.href));
  const accessRoute = [...ROUTE_ACCESS]
    .sort((first, second) => second.href.length - first.href.length)
    .find((item) => matchesNavigationPath(pathname, item.href));

  const group =
    navigationRoute?.group ??
    (pathname.startsWith("/legal/") ? "Legal" : "Administración");
  const requiredAction = accessRoute
    ? accessRoute.requiredAction
    : navigationRoute
      ? Object.prototype.hasOwnProperty.call(navigationRoute, "requiredAction")
        ? navigationRoute.requiredAction
        : navigationRoute.groupRequiredAction
      : null;

  return {
    ...metadata,
    group,
    requiredAction,
    requiresStore:
      accessRoute?.requiresStore !== false && navigationRoute?.requiresStore !== false,
  };
}
