"use client";
// ─── AppSidebar.jsx ───────────────────────────────────────────────────────────
// Drawer en móvil (cuando el dock está oculto) y sidebar fijo en escritorio.
// Mismo lenguaje visual que MobileNav: paleta slate, vidrio con desenfoque,
// iconos lucide y animaciones que responden a la acción del usuario.

import React, { useContext, useEffect, useMemo } from "react";
import { useRouter, usePathname } from "next/navigation";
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
  Settings2,
  LogOut,
  AlignHorizontalJustifyStart,
  ReceiptText,
} from "lucide-react";
import navLinks from "@/components/json/link.json";
import { cn } from "@/lib/utils";
import { can, NAV_PERMISSIONS } from "@/lib/permissions";
import AccountSwitcher from "@/components/AccountSwitcher";
import { signOutClient } from "@/lib/signOutClient";

const iconMap = {
  ChecklistIcon: ReceiptText,
  HomeRoundedIcon: Home,
  PreviewRoundedIcon: Eye,
  EditIcon: Palette,
  DatasetLinkedRoundedIcon: Database,
  CategoryRoundedIcon: FolderTree,
  BarChartIcon: BarChart3,
  BookIcon: Newspaper,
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

export default function AppSidebar({ ThemeContext, isOpen, onClose }) {
  const { webshop } = useContext(ThemeContext);
  const pathname = usePathname();
  const router = useRouter();
  const storeRole = webshop?.store_role ?? "owner";

  const handleSignOut = async () => {
    await signOutClient(router);
  };

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === "Escape" && isOpen) onClose?.();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Secciones filtradas por permisos; cada enlace lleva un índice global
  // para escalonar la entrada del drawer en móvil.
  const sections = useMemo(() => {
    let index = 0;
    return navLinks
      .map((section) => {
        const requiredAction = NAV_PERMISSIONS[section.group ?? ""] ?? "read";
        if (!can(storeRole, requiredAction)) return null;
        const links = section.links
          .filter(
            (item) =>
              !item.requiredAction || can(storeRole, item.requiredAction),
          )
          .map((item) => ({ ...item, index: index++ }));
        return links.length ? { ...section, links } : null;
      })
      .filter(Boolean);
  }, [storeRole]);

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
    <>
      {/* Velo móvil */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 top-14 z-40 bg-slate-900/25 backdrop-blur-md transition-opacity duration-300 motion-reduce:transition-none lg:hidden",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed bottom-0 left-0 top-14 z-[49] flex h-[calc(100dvh-3.5rem)] w-[220px] shrink-0 flex-col lg:sticky lg:top-14",
          "border-r border-slate-200/70 bg-slate-50/90 backdrop-blur-xl",
          "transform transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none lg:transform-none",
          isOpen
            ? "translate-x-0 shadow-2xl shadow-slate-900/20 lg:shadow-none"
            : "-translate-x-full lg:translate-x-0",
        )}
      >
        {/* Navegación (key: reinicia la entrada escalonada cada vez que se abre) */}
        <nav
          key={String(isOpen)}
          aria-label="Navegación del panel"
          className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-3 [scrollbar-width:thin]"
        >
          {sections.map((section, sectionIndex) => (
            <div key={section.group ?? `seccion-${sectionIndex}`}>
              {section.group && (
                <p className="mb-1.5 px-3 text-xs font-medium text-slate-400">
                  {sentenceCase(section.group)}
                </p>
              )}
              <ul className="space-y-0.5">
                {section.links.map((item) => {
                  const Icon = iconMap[item.icon] || Home;
                  const isActive = pathOf(item.href) === activeHref;
                  return (
                    <li
                      key={item.href}
                      style={
                        isOpen
                          ? { animationDelay: `${item.index * 28}ms` }
                          : undefined
                      }
                      className={cn(
                        isOpen &&
                          "max-lg:animate-in max-lg:fade-in-0 max-lg:slide-in-from-left-3 max-lg:fill-mode-both max-lg:duration-300",
                      )}
                    >
                      <Link
                        href={item.href}
                        onClick={() => onClose?.()}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-[background-color,color,box-shadow,transform] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 motion-reduce:transition-none",
                          isActive
                            ? "bg-slate-800 text-white shadow-sm shadow-slate-900/20"
                            : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900",
                        )}
                      >
                        <Icon
                          size={18}
                          strokeWidth={isActive ? 2.2 : 1.9}
                          className={cn(
                            "shrink-0 transition-colors duration-200",
                            isActive
                              ? "text-white"
                              : "text-slate-400 group-hover:text-slate-700",
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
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
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Cuenta */}
        <div className="sticky bottom-0 border-t border-slate-200/70 bg-slate-50/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static">
          <AccountSwitcher webshop={webshop} onSignOut={handleSignOut} />
        </div>
      </aside>
    </>
  );
}
