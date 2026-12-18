"use client";
import React, { useContext, useEffect, useState, useMemo } from "react";
import Image from "next/image";
import navLinks from "@/components/json/link.json";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  CreditCard,
  Users,
  UserRound,
  MessageSquareQuote,
} from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { supabase } from "@/lib/supa";
import { can, NAV_PERMISSIONS } from "@/lib/permissions";
import { HeaderActionsContext } from "@/context/useContext";
import { AccountSwitcherInline } from "@/components/AccountSwitcher";
import { signOutClient } from "@/lib/signOutClient";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { useIsMobile } from "@/hooks/use-mobile";
import { useScrollHide } from "@/hooks/useHeaderBehavior";
import { useHeaderMetrics } from "@/hooks/useNavMetrics";
import { useAccountSwitcher } from "@/lib/useAccountSwitcher";
import StoreSwitcher from "@/components/Chadcn-components/General/StoreSwitcher";
import { cn } from "@/lib/utils";
// ─── Generador de títulos dinámicos ──────────────────────────────────────────
function getDynamicTitle(pathname, webshop) {
  const hour = new Date().getHours();
  const name = webshop?.user?.name ?? "";

  const greeting =
    hour < 12 ? "Buenos días" : hour < 18 ? "Buenas tardes" : "Buenas noches";

  if (/^\/products\/[^/]+$/.test(pathname))
    return { name: "Detalle del producto", group: "Catálogo" };
  if (/^\/category\/[^/]+$/.test(pathname))
    return { name: "Detalle de categoría", group: "Catálogo" };
  if (/^\/orders\/[^/]+$/.test(pathname))
    return { name: "Detalle del pedido", group: "Ventas y análisis" };
  if (/^\/analytics\/new$/.test(pathname))
    return { name: "Nuevo reporte", group: "Ventas y análisis" };
  if (/^\/events\/[^/]+\/edit$/.test(pathname))
    return { name: "Editar evento", group: "Contenido" };

  const titles = {
    "/": { name: `${greeting}${name ? ", " + name : ""} 👋`, group: "Inicio" },
    "/newProduct": { name: "Crear producto", group: "Catálogo" },
    "/products": { name: "Todos los productos", group: "Catálogo" },
    "/category": { name: "Categorías", group: "Catálogo" },
    "/blog": { name: "Blog", group: "Contenido" },
    "/blog/new": { name: "Crear entrada del blog", group: "Contenido" },
    "/events": { name: "Eventos", group: "Contenido" },
    "/events/new": { name: "Crear evento", group: "Contenido" },
    "/orders": { name: "Pedidos", group: "Ventas y análisis" },
    "/ventas": { name: "Ventas", group: "Ventas y análisis" },
    "/analytics": { name: "Analíticas", group: "Ventas y análisis" },
    "/codeDiscount": {
      name: "Marketing y descuentos",
      group: "Ventas y análisis",
    },
    "/settings": { name: "Configuración", group: "Configuración" },
    "/settings/general": { name: "Identidad de la tienda", group: "Configuración" },
    "/settings/business": { name: "Datos del negocio", group: "Configuración" },
    "/settings/schedule": { name: "Horarios", group: "Configuración" },
    "/settings/delivery": { name: "Envíos", group: "Configuración" },
    "/settings/payments": { name: "Pagos y monedas", group: "Configuración" },
    "/settings/theme": { name: "Apariencia", group: "Configuración" },
    "/settings/social": { name: "Redes y contacto", group: "Configuración" },
    "/settings/notifications": { name: "Notificaciones", group: "Configuración" },
    "/settings/reviews": { name: "Opiniones", group: "Configuración" },
    "/settings/feedback": { name: "Mi opinión sobre RouMenu", group: "Cuenta" },
    "/settings/legal": { name: "Centro legal", group: "Configuración" },
    "/inventory/audit": { name: "Auditoría de inventario", group: "Catálogo" },
    "/planes": { name: "Planes", group: "Configuración" },
    "/team": { name: "Equipo", group: "Equipo" },
    "/teams-of-service": { name: "Miembros", group: "Equipo" },
    "/mi-opinion": { name: "Mi opinión sobre RouMenu", group: "Cuenta" },
    "/rouai-guide": { name: "RouAI Guide", group: "Ayuda" },
  };

  return (
    titles[pathname] ?? {
      name: "Panel de administración",
      group: "Configuración",
    }
  );
}

// Botón de icono uniforme (campana, búsqueda móvil, RouAI)
const ICON_BUTTON =
  "relative size-11 shrink-0 rounded-xl p-0 text-slate-500 transition-[background-color,color,transform] duration-150 hover:bg-slate-200/70 hover:text-slate-900 active:scale-95 focus-visible:ring-2 focus-visible:ring-slate-400 motion-reduce:transition-none";

// ─── HeaderAdmin ──────────────────────────────────────────────────────────────
export default function HeaderAdmin({
  ThemeContext,
  showSidebarToggle = true,
}) {
  const { webshop } = useContext(ThemeContext);
  const { accounts } = useAccountSwitcher();
  const activeAccount = accounts.find(
    (account) => account.id === webshop?.user?.id,
  );
  const accountName =
    activeAccount?.name ||
    webshop?.user?.name ||
    activeAccount?.email ||
    webshop?.user?.email;
  const accountEmail = activeAccount?.email || webshop?.user?.email;
  const accountImage = activeAccount?.avatar || webshop?.user?.image || "";
  const hasAccountName = Boolean(activeAccount?.name || webshop?.user?.name);
  const { actions: pageActions } = useContext(HeaderActionsContext);
  const { state, toggleSidebar } = useSidebar();
  const sidebarOpen = state === "expanded";
  const SidebarIcon = sidebarOpen ? PanelLeftClose : PanelLeftOpen;
  const sidebarLabel = sidebarOpen ? "Contraer menú" : "Expandir menú";
  const [notificaciones, setNotificaciones] = useState({
    count: 0,
    unread: false,
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [databaseResults, setDatabaseResults] = useState({
    products: [],
    categories: [],
  });
  const [searchingDatabase, setSearchingDatabase] = useState(false);
  const [databaseSearchError, setDatabaseSearchError] = useState("");
  const [accountsOpen, setAccountsOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const storeRole = webshop?.store_role ?? "owner";
  const canModerateReviews = webshop?.is_store_owner === true;
  const isMobile = useIsMobile();
  const isHidden = useScrollHide();
  const title = useMemo(
    () => getDynamicTitle(pathname, webshop),
    [pathname, webshop],
  );
  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery("");
  }, [pathname]);

  const searchableSections = useMemo(
    () =>
      navLinks
        .map((section) => {
          const requiredAction = NAV_PERMISSIONS[section.group ?? ""] ?? "read";
          if (
            requiredAction === "moderate_reviews"
              ? !canModerateReviews
              : !can(storeRole, requiredAction)
          ) {
            return null;
          }
          const links = section.links.filter(
            (item) =>
              item.requiredAction === "moderate_reviews"
                ? canModerateReviews
                : !item.requiredAction || can(storeRole, item.requiredAction),
          );
          return links.length ? { ...section, links } : null;
        })
        .filter(Boolean),
    [canModerateReviews, storeRole],
  );
  const navigateFromSearch = (href) => {
    setSearchOpen(false);
    setSearchQuery("");
    router.push(href);
  };
  const runPageAction = (action) => {
    if (action.href) router.push(action.href);
    else action.onSelect?.();
  };

  // Cargar notificaciones pendientes
  useEffect(() => {
    if (!webshop?.user?.id) return;
    let channel;

    const loadNotifications = async () => {
      try {
        const { count, error } = await supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", webshop.user.id)
          .eq("is_read", false);
        if (error) throw error;
        setNotificaciones({ count: count ?? 0, unread: (count ?? 0) > 0 });
      } catch (error) {
        console.error("Error cargando notificaciones:", error);
      }
    };

    loadNotifications();

    channel = supabase
      .channel(`notifications-${webshop.user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${webshop.user.id}`,
        },
        async () => await loadNotifications(),
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [webshop?.user?.id]);

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    const query = searchQuery.trim();
    const storeId = webshop?.store?.UUID;
    if (query.length < 2 || !storeId || !can(storeRole, "write")) {
      setDatabaseResults({ products: [], categories: [] });
      setSearchingDatabase(false);
      setDatabaseSearchError("");
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setSearchingDatabase(true);
      setDatabaseSearchError("");
      try {
        const params = new URLSearchParams({ q: query, storeId });
        const response = await fetch(`/api/admin/search?${params}`, {
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(
            result.message || "No se pudo completar la búsqueda.",
          );
        }
        setDatabaseResults({
          products: result.products ?? [],
          categories: result.categories ?? [],
        });
      } catch (error) {
        if (error.name !== "AbortError") {
          setDatabaseResults({ products: [], categories: [] });
          setDatabaseSearchError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) setSearchingDatabase(false);
      }
    }, 250);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [searchQuery, storeRole, webshop?.store?.UUID]);

  const hidden = isMobile && isHidden;
  const headerRef = useHeaderMetrics(hidden);

  // Grupos de secciones (se reutilizan con y sin consulta)
  const sectionGroups = searchableSections.map((section) => (
    <CommandGroup key={section.group} heading={section.group}>
      {section.links.map((item) => (
        <CommandItem
          key={item.href}
          value={`${item.label} ${section.group}`}
          onSelect={() => navigateFromSearch(item.href)}
        >
          {item.label}
        </CommandItem>
      ))}
    </CommandGroup>
  ));

  return (
    <header
      className="sticky top-0 z-30 flex h-14 w-full shrink-0 items-center justify-between gap-2 border-b border-slate-200/70 bg-slate-50/80 px-3 py-2 backdrop-blur-xl sm:gap-4 sm:px-6 lg:pl-5.75 transition-transform duration-300"
      style={{
        transform: hidden ? "translateY(-100%)" : "translateY(0)",
      }}
      ref={headerRef}
    >
      <div className="flex justify-start items-center gap-2">
        {showSidebarToggle && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden size-10 shrink-0 rounded-xl text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 lg:inline-flex"
            onClick={toggleSidebar}
            aria-label={sidebarLabel}
            aria-expanded={sidebarOpen}
            title={`${sidebarLabel} (Ctrl/⌘ + B)`}
          >
            <SidebarIcon size={18} />
          </Button>
        )}
        <div
          key={pathname}
          className="min-w-0 animate-in fade-in-0 slide-in-from-bottom-1 duration-300 motion-reduce:animate-none"
        >
          {/* Izquierda: migas + título (el título se anima al cambiar de ruta) */}
          <p className="flex items-center gap-1 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-slate-400">
            <span>RouAdmin</span>
            <span aria-hidden="true">/</span>
            <span className="truncate text-slate-500">{title.group}</span>
          </p>
          <h1 className="mt-1 truncate text-sm font-semibold leading-tight text-slate-900">
            {title.name}
          </h1>
        </div>
        <div className="ml-2 shrink-0">
          <StoreSwitcher ThemeContext={ThemeContext} />
        </div>
      </div>

      {/* Centro: búsqueda (escritorio) */}
      <div className="hidden max-w-xl flex-1 items-center md:flex">
        <Button
          variant="ghost"
          className="relative h-10 flex-1 justify-start gap-2 rounded-xl border border-slate-200 bg-white/70 text-sm font-normal text-slate-500 transition-colors duration-150 hover:bg-white hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-slate-400"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={16} strokeWidth={1.9} aria-hidden="true" />
          Buscar secciones, productos…
          <kbd
            aria-hidden="true"
            className="absolute right-2.5 rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500"
          >
            Ctrl K
          </kbd>
        </Button>
      </div>

      {/* Derecha: búsqueda y acciones contextuales */}
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className={cn(ICON_BUTTON, "md:hidden")}
          onClick={() => setSearchOpen(true)}
          aria-label="Buscar"
        >
          <Search size={18} strokeWidth={1.9} aria-hidden="true" />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={
              notificaciones.unread
                ? `Abrir acciones, ${notificaciones.count} notificaciones sin leer`
                : "Abrir acciones"
            }
            className="relative flex h-11 shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white/70 pl-1 pr-2 text-slate-500 transition-[background-color,color,transform] duration-150 hover:bg-white hover:text-slate-900 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 motion-reduce:transition-none data-[state=open]:bg-white data-[state=open]:text-slate-900"
          >
            <Avatar className="size-8">
              <AvatarImage src={accountImage} alt="" />
              <AvatarFallback className="bg-slate-100 text-slate-500">
                <UserRound className="size-4" aria-hidden="true" />
              </AvatarFallback>
            </Avatar>
            <ChevronDown size={15} strokeWidth={2} aria-hidden="true" />
            {notificaciones.unread && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 size-2.5 rounded-full bg-destructive ring-2 ring-slate-50"
              />
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {pageActions.length > 0 && (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{title.group}</DropdownMenuLabel>
                  {pageActions.map((action) => {
                    const Icon = action.icon;
                    return (
                      <DropdownMenuItem
                        key={action.id ?? action.label}
                        disabled={action.disabled}
                        onClick={() => runPageAction(action)}
                      >
                        {Icon ? <Icon size={16} /> : null}
                        <span>{action.label}</span>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
              </>
            )}

            <DropdownMenuGroup>
              <DropdownMenuLabel>Herramientas</DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() =>
                  router.push(
                    `/rouai-guide?from=${encodeURIComponent(pathname)}`,
                  )
                }
              >
                <Image src="/rouai-guide.svg" alt="" width={16} height={16} />
                RouAI
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => router.push("/settings/notifications")}>
                <Bell size={16} />
                <span className="flex-1">Notificaciones</span>
                {notificaciones.unread && (
                  <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[10px] font-semibold leading-none text-destructive-foreground">
                    {notificaciones.count > 9 ? "9+" : notificaciones.count}
                  </span>
                )}
              </DropdownMenuItem>
              {can(storeRole, "billing") && (
                <DropdownMenuItem onClick={() => router.push("/planes")}>
                  <CreditCard size={16} />
                  Planes
                </DropdownMenuItem>
              )}
              {can(storeRole, "members") && (
                <DropdownMenuItem onClick={() => router.push("/team")}>
                  <Users size={16} />
                  Miembros
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Cuenta</DropdownMenuLabel>
              {webshop?.user?.id && (
                <DropdownMenuItem onClick={() => router.push("/settings/feedback")}>
                  <MessageSquareQuote size={16} />
                  <span>Mi opinión sobre RouMenu</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => setAccountsOpen(true)}
                className={webshop?.user?.id ? "gap-3 py-2" : undefined}
              >
                {webshop?.user?.id ? (
                  <>
                    <Avatar className="size-8">
                      <AvatarImage src={accountImage} alt="" />
                      <AvatarFallback>
                        <UserRound className="size-4" />
                      </AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {accountName || "Cuenta activa"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {hasAccountName && accountEmail
                          ? accountEmail
                          : "Administrar cuentas"}
                      </span>
                    </span>
                  </>
                ) : (
                  <>
                    <UserRound size={16} />
                    <span>Cuentas</span>
                  </>
                )}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={accountsOpen} onOpenChange={setAccountsOpen}>
        <DialogContent className="max-w-sm p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Administrar cuentas</DialogTitle>
          </DialogHeader>
          <AccountSwitcherInline
            webshop={webshop}
            onSignOut={() => signOutClient(router)}
            onClose={() => setAccountsOpen(false)}
            showCloseButton={false}
          />
        </DialogContent>
      </Dialog>

      {/* Diálogo de búsqueda (compartido por escritorio y móvil) */}
      <CommandDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        className="max-h-[80vh]"
      >
        {/* Command aporta el contexto de cmdk que usan Input, List e Items */}
        <Command>
          <CommandInput
            placeholder="Buscar secciones, productos o categorías..."
            value={searchQuery}
            onValueChange={setSearchQuery}
          />
          <CommandList className="max-h-[calc(80vh-3.5rem)] overflow-y-auto">
            {searchQuery.trim().length < 2 ? (
              <>
                <CommandEmpty>Escribe al menos 2 caracteres.</CommandEmpty>
                {sectionGroups}
              </>
            ) : (
              <>
                {databaseSearchError ? (
                  <p
                    role="alert"
                    className="px-4 py-3 text-sm text-destructive"
                  >
                    {databaseSearchError}
                  </p>
                ) : null}
                {searchingDatabase ? (
                  <p
                    role="status"
                    className="px-4 py-3 text-sm text-muted-foreground"
                  >
                    Buscando en productos y categorías...
                  </p>
                ) : null}
                {sectionGroups}
                {databaseResults.products.length ? (
                  <CommandGroup heading="Productos">
                    {databaseResults.products.map((product) => (
                      <CommandItem
                        key={product.productId}
                        value={`${product.title} producto`}
                        onSelect={() =>
                          navigateFromSearch(
                            `/products/${encodeURIComponent(product.productId)}`,
                          )
                        }
                      >
                        {product.title}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null}
                {databaseResults.categories.length ? (
                  <CommandGroup heading="Categorías">
                    {databaseResults.categories.map((category) => (
                      <CommandItem
                        key={category.id}
                        value={`${category.name} categoría`}
                        onSelect={() =>
                          navigateFromSearch(
                            `/category/${encodeURIComponent(category.id)}`,
                          )
                        }
                      >
                        {category.name}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null}
                {!searchingDatabase &&
                !databaseSearchError &&
                !databaseResults.products.length &&
                !databaseResults.categories.length &&
                !searchableSections.some((section) =>
                  section.links.some((item) =>
                    `${item.label} ${section.group}`
                      .toLowerCase()
                      .includes(searchQuery.trim().toLowerCase()),
                  ),
                ) ? (
                  <CommandEmpty>No se encontraron resultados.</CommandEmpty>
                ) : null}
              </>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </header>
  );
}
