"use client";
// ─── AppSidebar.jsx ───────────────────────────────────────────────────────────
// < lg : no se muestra nada.
// ≥ lg : dock lateral flotante bajo el header, contraíble a iconos
//        (botón del header, rail o Ctrl/⌘ + B).
// El SidebarProvider vive en MyProvider.

import React, { useContext, useEffect, useMemo } from "react";

import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  Home,
  Eye,
  Palette,
  Database,
  FolderTree,
  BarChart3,
  Newspaper,
  Bell,
  CreditCard,
  PlusCircle,
  ClipboardList,
  Users,
  AppWindow,
  Package,
  Puzzle,
  PenLine,
  BadgePercent,
  MessageSquareText,
  Settings2,
  LogOut,
  AlignHorizontalJustifyStart,
  ReceiptText,
  CalendarDays,
} from "lucide-react";
import { NAVIGATION_GROUPS as navLinks } from "@/config/navigation/routes";
import { cn } from "@/lib/utils";
import { can } from "@/lib/permissions";
import { usePlan } from "@/hooks/usePlan";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

const iconMap = {
  ChecklistIcon: ReceiptText,
  HomeRoundedIcon: Home,
  PreviewRoundedIcon: Eye,
  EditIcon: Palette,
  DatasetLinkedRoundedIcon: Database,
  CategoryRoundedIcon: FolderTree,
  BarChartIcon: BarChart3,
  BookIcon: Newspaper,
  CalendarDays,
  NotificationsIcon: Bell,
  AddCardIcon: CreditCard,
  AddCircleRoundedIcon: PlusCircle,
  ListIcon: ClipboardList,
  GroupIcon: Users,
  AppRegistrationRoundedIcon: AppWindow,
  Inventory2RoundedIcon: Package,
  ExtensionOffRoundedIcon: Puzzle,
  EditNoteRoundedIcon: PenLine,
  ColorLensRoundedIcon: Palette,
  AttachMoneyRoundedIcon: BadgePercent,
  ReviewsRoundedIcon: MessageSquareText,
  AppSettingsAltRoundedIcon: Settings2,
  Settings: Settings2,
  Eye,
  LogoutRoundedIcon: LogOut,
  AlignHorizontalLeftRoundedIcon: AlignHorizontalJustifyStart,
};

// "VENTAS Y ANÁLISIS" → "Ventas y análisis"
const sentenceCase = (text = "") =>
  text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

const pathOf = (href) => href.split("?")[0];
const HEADER_MENU_HREFS = new Set(["/settings/notifications"]);

export default function AppSidebar({ ThemeContext }) {
  const { webshop } = useContext(ThemeContext);
  const pathname = usePathname();
  const storeRole = webshop?.store_role ?? null;
  const { config: planConfig, planFeaturesLoading } = usePlan();
  // La moderación comercial es exclusiva del propietario titular de la tienda
  // (stores.editor_id). El rol de membresía por sí solo no la habilita.
  const canModerateReviews = webshop?.is_store_owner === true;

  // Secciones filtradas por permisos
  const sections = useMemo(() => {
    return navLinks
      .map((section) => {
        const requiredAction = section.requiredAction ?? "read";
        if (
          requiredAction === "moderate_reviews"
            ? !canModerateReviews
            : !can(storeRole, requiredAction)
        ) {
          return null;
        }
        const links = section.links.filter(
          (item) =>
            !HEADER_MENU_HREFS.has(pathOf(item.href)) &&
            (item.requiredAction === "moderate_reviews"
              ? canModerateReviews
              : !item.requiredAction || can(storeRole, item.requiredAction)) &&
            (!item.feature || (!planFeaturesLoading && planConfig[item.feature] === true)),
        );
        return links.length ? { ...section, links } : null;
      })
      .filter(Boolean);
  }, [canModerateReviews, storeRole, planConfig, planFeaturesLoading]);

  // Solo el enlace más específico queda activo (p. ej. /blog/new no enciende /blog)
  const activeHref = useMemo(() => {
    let best = null;
    for (const section of sections) {
      for (const item of section.links) {
        const path = pathOf(item.href);
        const matches =
          path === "/"
            ? pathname === "/"
            : pathname === path || pathname.startsWith(`${path}/`);
        if (matches && (!best || path.length > best.length)) best = path;
      }
    }
    return best;
  }, [sections, pathname]);

  return (
    <TooltipProvider delayDuration={0}>
      <DisableShadcnSheet />

      {/* Solo visible desde lg. El hueco no fuerza 100svh (ya hay header) */}
      <div className="hidden shrink-0 lg:block **:data-[slot=sidebar-gap]:h-auto">
        <Sidebar
          variant="floating"
          collapsible="icon"
          className={cn(
            // Empieza donde termina el header: no lo tapa
            "top-(--header-height)! bottom-auto! h-[calc(100svh-var(--header-height))]! p-3!",
            // Superficie del dock
            "**:data-[sidebar=sidebar]:overflow-hidden **:data-[sidebar=sidebar]:rounded-2xl! **:data-[sidebar=sidebar]:border **:data-[sidebar=sidebar]:border-slate-200/80 **:data-[sidebar=sidebar]:bg-white/80 **:data-[sidebar=sidebar]:shadow-lg! **:data-[sidebar=sidebar]:shadow-slate-900/10 **:data-[sidebar=sidebar]:backdrop-blur-xl",
          )}
        >
          <SidebarPanel sections={sections} activeHref={activeHref} />
          <SidebarRail />
        </Sidebar>
      </div>
    </TooltipProvider>
  );
}

// shadcn trae su propio Sheet móvil (< 768px) y Ctrl/⌘ + B podría abrirlo.
// Por debajo de lg no se muestra nada, así que se mantiene siempre cerrado.
function DisableShadcnSheet() {
  const { openMobile, setOpenMobile } = useSidebar();

  useEffect(() => {
    if (openMobile) setOpenMobile(false);
  }, [openMobile, setOpenMobile]);

  return null;
}

function SidebarPanel({ sections, activeHref }) {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <>
      <SidebarContent className="min-h-0 flex-1 overscroll-contain py-2 scrollbar-thin group-data-[collapsible=icon]:overflow-y-auto group-data-[collapsible=icon]:scrollbar-none">
        <nav aria-label="Navegación del panel" className="space-y-2">
          {sections.map((section, sectionIndex) => (
            <SidebarGroup
              key={section.group ?? `seccion-${sectionIndex}`}
              className={cn(
                "px-3 py-1 group-data-[collapsible=icon]:px-2",
                collapsed &&
                  sectionIndex > 0 &&
                  "border-t border-slate-200/70 pt-3",
              )}
            >
              {section.group && (
                <SidebarGroupLabel className="px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400 group-data-[collapsible=icon]:pointer-events-none">
                  {sentenceCase(section.group)}
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5 group-data-[collapsible=icon]:items-center">
                  {section.links.map((item) => {
                    const Icon = iconMap[item.icon] || Home;
                    const isActive = pathOf(item.href) === activeHref;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          isActive={isActive}
                          tooltip={item.label}
                          className={cn(
                            "group/link h-auto min-h-11 gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-[width,height,padding,background-color,color,box-shadow,transform] duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-slate-400 motion-reduce:transition-none",
                            "group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:min-h-10! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0! [&>svg]:size-4.5!",
                            isActive
                              ? "bg-slate-800! text-white! shadow-sm shadow-slate-900/20 hover:bg-slate-800! hover:text-white!"
                              : "text-slate-600! hover:bg-slate-200/70! hover:text-slate-900!",
                          )}
                        >
                          <Link
                            href={item.href}
                            aria-current={isActive ? "page" : undefined}
                            aria-label={collapsed ? item.label : undefined}
                            className={cn(
                              "flex w-full items-center",
                              !collapsed
                                ? "gap-3 justify-start"
                                : "justify-center",
                            )}
                          >
                            <Icon
                              strokeWidth={isActive ? 2.2 : 1.9}
                              className={cn(
                                "shrink-0 transition-colors duration-200",
                                isActive
                                  ? "text-white!"
                                  : "text-slate-400 group-hover/link:text-slate-700",
                              )}
                            />
                            {!collapsed && (
                              <span className="truncate">{item.label}</span>
                            )}
                            {!collapsed && item.badge && (
                              <span
                                className={cn(
                                  "ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                  isActive
                                    ? "bg-white/20 text-white"
                                    : "bg-slate-200 text-slate-600",
                                )}
                              >
                                {item.badge}
                              </span>
                            )}
                          </Link>
                        </SidebarMenuButton>
                        {/* Contraído: el badge se resume en un punto */}
                        {collapsed && item.badge && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-1 top-1 size-2 rounded-full bg-rose-500 ring-2 ring-slate-50"
                          />
                        )}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </>
  );
}
