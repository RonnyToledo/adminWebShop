/**
 * Contratos de navegación y carga por ruta.
 * Esta es la fuente única para los metadatos y la clasificación de datos
 * consumidos por el layout raíz. Los aliases se migran de forma gradual.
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
  "/notifications",
  "/billing/plans",
  "/settings",
  "/team",
  "/help",
];


export const ROUTE_METADATA = [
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
  { route: "/account/feedback", title: "Mi opinión sobre RouMenu", description: "Administra tu valoración personal de la plataforma." },
  { route: "/billing/plans", title: "Planes y suscripción", description: "Consulta los planes disponibles para tu tienda." },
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


export function matchesRoute(pathname, route) {
  return pathname === route || pathname.startsWith(`${route}/`);
}

export function getRouteMetadata(pathname) {
  return ROUTE_METADATA.find(({ route }) =>
    route.endsWith("/")
      ? pathname.startsWith(route)
      : matchesRoute(pathname, route),
  ) ?? null;
}

const ROUTE_GROUPS = {
  "/": "Inicio",
  "/category": "Catálogo", "/category/": "Catálogo",
  "/products": "Catálogo", "/products/": "Catálogo", "/newProduct": "Catálogo",
  "/inventory/audit": "Inventario",
  "/orders": "Ventas", "/orders/": "Ventas", "/ventas": "Ventas", "/analytics": "Ventas",
  "/codeDiscount": "Marketing", "/premium-clientes": "Marketing",
  "/blog": "Contenido", "/blog/": "Contenido", "/events": "Contenido", "/events/": "Contenido",
  "/reviews": "Opiniones", "/settings/reviews": "Opiniones",
  "/team": "Equipo",
  "/settings": "Configuración", "/configuracion": "Configuración",
  "/reviews": "Opiniones", "/notifications": "Notificaciones",
  "/theme": "Configuración", "/social": "Configuración",
  "/planes": "Suscripción",
  "/notifications": "Notificaciones", "/settings/notifications": "Notificaciones",
  "/settings/feedback": "Cuenta", "/mi-opinion": "Cuenta",
  "/guia": "Ayuda", "/rouai-guide": "Ayuda",
};

export function getRouteDefinition(pathname) {
  const metadata = getRouteMetadata(pathname);
  if (!metadata) return null;
  const group = Object.entries(ROUTE_GROUPS)
    .sort(([first], [second]) => second.length - first.length)
    .find(([route]) =>
      route.endsWith("/")
        ? pathname.startsWith(route)
        : matchesRoute(pathname, route),
    )?.[1] ?? "Administración";
  return { ...metadata, group };
}

