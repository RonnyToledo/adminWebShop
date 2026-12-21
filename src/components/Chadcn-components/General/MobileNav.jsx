"use client";
// ─── MobileNav.jsx ───────────────────────────────────────────────────────────
// Barra de navegación inferior para móvil (< lg).
//   Inicio · Productos · [Nuevo] · Blog · Configuración
//
// · "Nuevo": botón central elevado. Al tocarlo se abre un abanico radial
//   (estilo Opera GX) sobre un velo desenfocado. La opción que corresponde a la
//   sección actual aparece resaltada.
// · "Configuración": Popover de shadcn con el árbol de navegación en cuadrícula
//   compacta. Las cuentas viven en un segundo Popover anidado, así el árbol
//   completo cabe sin scroll largo.
//
// Requiere: npx shadcn@latest add popover

import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Package,
  Plus,
  Newspaper,
  Settings2,
  FolderTree,
  BadgePercent,
  BarChart3,
  ClipboardList,
  CreditCard,
  Bell,
  Palette,
  Users,
  ReceiptText,
  MoreHorizontal,
  CalendarDays,
  MessageSquare,
} from "lucide-react";
import { NAVIGATION_GROUPS as navLinks } from "@/config/navigation/routes";
import { can } from "@/lib/permissions";
import { usePlan } from "@/hooks/usePlan";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { useScrollHide } from "@/hooks/useHeaderBehavior";
import { useDockMetrics } from "@/hooks/useNavMetrics";

// Rutas que ya tienen un botón directo en la barra: no se repiten en el popover.
const DIRECT_HREFS = new Set(["/", "/catalog/products", "/content/blog"]);
const HEADER_MENU_HREFS = new Set(["/settings/notifications"]);

const LINK_ICONS = {
  HomeRoundedIcon: Home,
  Inventory2RoundedIcon: Package,
  CategoryRoundedIcon: FolderTree,
  BookIcon: Newspaper,
  CalendarDays,
  AttachMoneyRoundedIcon: BadgePercent,
  BarChartIcon: BarChart3,
  ListIcon: ClipboardList,
  AddCardIcon: CreditCard,
  Settings: Settings2,
  NotificationsIcon: Bell,
  EditIcon: Palette,
  GroupIcon: Users,
  ChecklistIcon: ReceiptText,
  ReviewsRoundedIcon: MessageSquare,
};

const NEW_OPTIONS = [
  {
    key: "category",
    label: "Nueva categoría",
    short: "Categoría",
    href: "/catalog/categories?new=1",
    icon: FolderTree,
  },
  {
    key: "product",
    label: "Nuevo producto",
    short: "Producto",
    href: "/catalog/products/new",
    icon: Package,
  },
  {
    key: "post",
    label: "Nuevo post",
    short: "Post",
    href: "/content/blog/new",
    icon: Newspaper,
    feature: "blog",
  },
];

// ── Geometría del abanico ────────────────────────────────────────────────────
const FAN_RADIUS = 104; // distancia del centro del botón a cada burbuja (px)
const FAN_ANGLES = [155, 90, 25]; // grados desde el eje X positivo (izq → der)
const FAN_LIFT = 34; // sube todo el abanico para que las etiquetas no toquen la barra
const DISC_RADIUS = 184; // radio del semicírculo de fondo
const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

const FAN_OFFSETS = FAN_ANGLES.map((deg) => {
  const rad = (deg * Math.PI) / 180;
  return {
    x: Math.round(Math.cos(rad) * FAN_RADIUS),
    y: -Math.round(Math.sin(rad) * FAN_RADIUS) - FAN_LIFT,
  };
});

export default function MobileNav({ ThemeContext }) {
  const { webshop } = useContext(ThemeContext);
  const pathname = usePathname();
  const router = useRouter();
  const storeRole = webshop?.store_role ?? null;
  const { config: planConfig, planFeaturesLoading } = usePlan();
  const canModerateReviews = webshop?.is_store_owner === true;
  const canWrite = can(storeRole, "write");
  const availableNewOptions = useMemo(
    () => NEW_OPTIONS.filter((option) => !option.feature || (!planFeaturesLoading && planConfig[option.feature] === true)),
    [planConfig, planFeaturesLoading],
  );
  const canWriteBlog = canWrite && !planFeaturesLoading && planConfig.blog === true;
  const isMobile = useIsMobile();
  const [fanOpen, setFanOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const fanRef = useRef(null);
  const newButtonRef = useRef(null);
  // Centro del botón "Nuevo" en coordenadas de viewport (ancla del abanico)
  const [anchor, setAnchor] = useState(null);

  const closeAll = useCallback(() => {
    setFanOpen(false);
    setConfigOpen(false);
  }, []);

  // Mide el centro del botón para anclar el abanico (fuera de la barra, así
  // el desenfoque del velo no queda atrapado por el backdrop-blur de la barra).
  const measure = useCallback(() => {
    const el = newButtonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    setAnchor((prev) =>
      prev && Math.abs(prev.x - x) < 0.5 && Math.abs(prev.y - y) < 0.5
        ? prev
        : { x, y },
    );
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, canWrite]);

  // Cierra todo al navegar
  useEffect(() => {
    closeAll();
  }, [pathname, closeAll]);

  // Escape cierra el abanico (el Popover de shadcn gestiona el suyo)
  useEffect(() => {
    if (!fanOpen) return;
    const handleKey = (e) => {
      if (e.key === "Escape") {
        setFanOpen(false);
        newButtonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [fanOpen]);

  // Al abrir el abanico, el foco entra en la primera opción
  useEffect(() => {
    if (fanOpen) fanRef.current?.querySelector("button")?.focus();
  }, [fanOpen]);

  // Secciones del árbol sin botón directo, filtradas por permisos.
  // Todos los enlaces sin botón directo, filtrados por permisos, sin agrupar.
  const configLinks = useMemo(
    () =>
      navLinks.flatMap((section) => {
        const requiredAction = section.requiredAction ?? "read";
        if (
          requiredAction === "moderate_reviews"
            ? !canModerateReviews
            : !can(storeRole, requiredAction)
        ) {
          return [];
        }
        return section.links.filter(
          (item) =>
            !DIRECT_HREFS.has(item.href) &&
            !HEADER_MENU_HREFS.has(item.href.split("?")[0]) &&
            (item.requiredAction === "moderate_reviews"
              ? canModerateReviews
              : !item.requiredAction || can(storeRole, item.requiredAction)) &&
            (!item.feature || (!planFeaturesLoading && planConfig[item.feature] === true)),
        );
      }),
    [canModerateReviews, storeRole, planConfig, planFeaturesLoading],
  );

  // Opción "Nuevo" que corresponde a la sección actual (se resalta en el abanico)
  const newContext = useMemo(() => {
    if (pathname === "/catalog/products" || pathname.startsWith("/catalog/products/"))
      return "product";
    if (pathname === "/content/blog" || pathname.startsWith("/content/blog/")) return "post";
    if (pathname === "/catalog/categories" || pathname.startsWith("/catalog/categories/"))
      return "category";
    return null;
  }, [pathname]);

  const runNewOption = (option) => {
    setFanOpen(false);
    if (option.key === "category" && pathname === "/catalog/categories") {
      // La creación de categoría vive en un diálogo de esa página.
      window.dispatchEvent(new CustomEvent("rou:new-category"));
      return;
    }
    router.push(option.href);
  };

  const toggleFan = () => {
    measure();
    setConfigOpen(false);
    setFanOpen((v) => !v);
  };

  const handleConfigOpenChange = (open) => {
    setConfigOpen(open);
    if (open) setFanOpen(false);
  };

  const isActive = (href) => {
    if (href === "/") return pathname === "/";
    if (href === "/catalog/products") {
      return pathname.startsWith("/catalog/products");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const overlayOpen = fanOpen || configOpen;
  const scrollHide = useScrollHide();
  const hidden = isMobile && scrollHide && !(fanOpen || configOpen);
  const refDock = useDockMetrics(hidden);

  return (
    <>
      {/* Velo desenfocado: cierra al tocar fuera (deja libre la barra) */}
      <button
        type="button"
        aria-label="Cerrar menú"
        tabIndex={-1}
        onClick={closeAll}
        className={cn(
          "fixed block inset-0 z-40 bg-slate-900/25 backdrop-blur-md transition-opacity duration-300 motion-reduce:transition-none lg:hidden",
          overlayOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      {/* ── Abanico radial de "Nuevo" ── */}
      {canWrite && anchor && (
        <div
          aria-hidden={!fanOpen}
          className="pointer-events-none fixed z-49 lg:hidden"
          style={{ left: anchor.x, top: anchor.y }}
        >
          {/* Semicírculo de fondo */}
          <div
            className="absolute rounded-full border border-white/70 bg-white/55 shadow-2xl shadow-slate-900/15 backdrop-blur-xl motion-reduce:transition-none"
            style={{
              width: DISC_RADIUS * 2,
              height: DISC_RADIUS * 2,
              left: -DISC_RADIUS,
              top: -DISC_RADIUS,
              clipPath: "inset(0 0 50% 0)",
              transform: fanOpen ? "scale(1)" : "scale(0.25)",
              opacity: fanOpen ? 1 : 0,
              transition: `transform 450ms ${SPRING}, opacity 220ms ease-out`,
            }}
          />

          <div ref={fanRef} role="menu" aria-label="Crear contenido nuevo">
            {availableNewOptions.map((option, index) => {
              const Icon = option.icon;
              const { x, y } = FAN_OFFSETS[index];
              const highlighted = newContext === option.key;
              const delay = fanOpen
                ? index * 55
                : (availableNewOptions.length - 1 - index) * 30;

              return (
                <button
                  key={option.key}
                  type="button"
                  role="menuitem"
                  aria-label={option.label}
                  tabIndex={fanOpen ? 0 : -1}
                  onClick={() => runNewOption(option)}
                  style={{
                    transform: fanOpen
                      ? `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1)`
                      : "translate(-50%, -50%) scale(0.3)",
                    opacity: fanOpen ? 1 : 0,
                    transition: `transform 430ms ${SPRING} ${delay}ms, opacity 200ms ease-out ${delay}ms`,
                  }}
                  className={cn(
                    "absolute left-0 top-0 flex h-14 w-14 items-center justify-center rounded-full border shadow-lg shadow-slate-900/10 backdrop-blur-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 motion-reduce:transition-none",
                    fanOpen ? "pointer-events-auto" : "pointer-events-none",
                    highlighted
                      ? "border-slate-800 bg-slate-800 text-white"
                      : "border-white/80 bg-white/85 text-slate-700",
                  )}
                >
                  <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
                  <span
                    style={{
                      opacity: fanOpen ? 1 : 0,
                      transition: `opacity 200ms ease-out ${fanOpen ? delay + 160 : 0}ms`,
                    }}
                    className="pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-800/90 px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    {option.short}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Barra inferior ── */}
      <nav
        style={{
          transform: hidden ? "translateY(150%)" : "translateY(0)",
        }}
        ref={refDock}
        aria-label="Navegación principal"
        className="nav-motion sticky inset-x-0 bottom-0 z-50 border-t border-slate-200/70 bg-white/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden h-16"
      >
        <ul className="mx-auto flex max-w-lg items-stretch px-1 pb-1.5">
          <li className="flex-1">
            <NavItem
              href="/"
              label="Inicio"
              icon={Home}
              active={isActive("/")}
            />
          </li>

          {canWrite && (
            <li className="flex-1">
              <NavItem
                href="/catalog/products"
                label="Productos"
                icon={Package}
                active={isActive("/catalog/products")}
              />
            </li>
          )}

          {/* Nuevo: botón central elevado */}
          {canWrite && (
            <li className="flex-1">
              <div className="flex min-h-14 flex-col items-center justify-end gap-0.5 pb-1.5">
                <button
                  ref={newButtonRef}
                  type="button"
                  onClick={toggleFan}
                  aria-haspopup="menu"
                  aria-expanded={fanOpen}
                  aria-label="Crear contenido nuevo"
                  className={cn(
                    "-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-white shadow-lg shadow-slate-900/25 ring-4 ring-slate-50 transition-transform duration-300 active:scale-90 focus-visible:outline-none focus-visible:ring-slate-300 motion-reduce:transition-none",
                    fanOpen && "scale-105",
                  )}
                >
                  <Plus
                    size={22}
                    strokeWidth={2.2}
                    style={{
                      transform: fanOpen ? "rotate(135deg)" : "rotate(0deg)",
                      transition: `transform 400ms ${SPRING}`,
                    }}
                  />
                </button>
                <span
                  className={cn(
                    "text-[11px] font-medium transition-colors duration-150",
                    fanOpen ? "text-slate-900" : "text-slate-500",
                  )}
                >
                  Nuevo
                </span>
              </div>
            </li>
          )}

          {canWriteBlog && (
            <li className="flex-1">
              <NavItem
                href="/content/blog"
                label="Blog"
                icon={Newspaper}
                active={isActive("/content/blog")}
              />
            </li>
          )}

          {/* Más: Popover de navegación secundaria */}
          <li className="flex-1">
            <Popover open={configOpen} onOpenChange={handleConfigOpenChange}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Más opciones"
                  className={cn(
                    "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-inset",
                    configOpen ? "text-slate-900" : "text-slate-500",
                  )}
                >
                  <NavPill active={configOpen}>
                    <MoreHorizontal
                      size={19}
                      strokeWidth={configOpen ? 2.3 : 1.9}
                      className={cn(
                        "transition-transform duration-300 motion-reduce:transition-none",
                        configOpen
                          ? "text-slate-900"
                          : "text-slate-500",
                      )}
                    />
                  </NavPill>
                  <span>Más</span>
                </button>
              </PopoverTrigger>

              <PopoverContent
                side="top"
                align="end"
                sideOffset={14}
                collisionPadding={8}
                className="z-60 w-[calc(100vw-1rem)] max-w-sm overflow-hidden rounded-3xl border border-slate-200/80 bg-white/90 p-0 shadow-2xl shadow-slate-900/20 backdrop-blur-xl"
              >
                {/* Árbol de navegación en cuadrícula */}
                {/* Todos los enlaces en una sola cuadrícula */}
                <div className="max-h-[min(58dvh,26rem)] overflow-y-auto overscroll-contain px-3 pb-3 pt-3">
                  <p className="px-1 pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400">
                    Más secciones
                  </p>
                  <ul className="grid grid-cols-3 gap-1">
                    {configLinks.map((item, index) => {
                      const Icon = LINK_ICONS[item.icon] ?? Package;
                      const active =
                        pathname === item.href ||
                        (item.href !== "/" &&
                          pathname.startsWith(`${item.href}/`));
                      return (
                        <li
                          key={item.href}
                          style={{ animationDelay: `${index * 30}ms` }}
                          className="animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both duration-300"
                        >
                          <Link
                            href={item.href}
                            onClick={closeAll}
                            aria-current={active ? "page" : undefined}
                            className="group flex flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-center transition-colors duration-150 hover:bg-slate-100 active:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                          >
                            <span
                              className={cn(
                                "flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-150",
                                active
                                  ? "bg-slate-800 text-white"
                                  : "bg-slate-100 text-slate-600 group-hover:bg-slate-200",
                              )}
                            >
                              <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
                            </span>
                            <span
                              className={cn(
                                "line-clamp-2 text-[11px] font-medium leading-tight",
                                active ? "text-slate-900" : "text-slate-600",
                              )}
                            >
                              {item.label}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>

              </PopoverContent>
            </Popover>
          </li>
        </ul>
      </nav>
    </>
  );
}

// Píldora animada detrás del icono activo
function NavPill({ active, children }) {
  return (
    <span className="relative flex h-7 w-11 items-center justify-center">
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-full bg-slate-200 transition-all duration-300 ease-out motion-reduce:transition-none",
          active ? "scale-x-100 opacity-100" : "scale-x-50 opacity-0",
        )}
      />
      <span className="relative flex items-center justify-center">
        {children}
      </span>
    </span>
  );
}

function NavItem({ href, label, icon: Icon, active }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-inset",
        active ? "text-slate-900" : "text-slate-500 hover:text-slate-700",
      )}
    >
      <NavPill active={active}>
        <Icon
          size={19}
          strokeWidth={active ? 2.3 : 1.9}
          className={cn(
            "transition-transform duration-150 group-active:scale-90",
            active ? "text-slate-900" : "text-slate-500",
          )}
        />
      </NavPill>
      <span>{label}</span>
    </Link>
  );
}
