"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext } from "react";
import {
  ArrowLeft,
  Bell,
  Building2,
  CalendarClock,
  CreditCard,
  FileText,
  MessageSquare,
  Palette,
  Truck,
  UserRound,
  Users,
  Settings2,
} from "lucide-react";
import { ThemeContext } from "@/context/useContext";
import { can } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    label: "Tienda",
    items: [
      { href: "/settings", label: "Resumen", description: "Vista general de configuración", icon: Settings2 },
      { href: "/settings/general", label: "Identidad", description: "Nombre, presentación e imágenes", icon: UserRound },
      { href: "/settings/business", label: "Negocio", description: "Contacto, ubicación y operación", icon: Building2 },
      { href: "/settings/schedule", label: "Horarios", description: "Días y turnos de atención", icon: CalendarClock },
      { href: "/settings/delivery", label: "Envíos", description: "Zonas y tarifas de entrega", icon: Truck },
      { href: "/settings/payments", label: "Pagos y monedas", description: "Moneda principal y conversiones", icon: CreditCard },
    ],
  },
  {
    label: "Experiencia",
    items: [
      { href: "/settings/theme", label: "Apariencia", description: "Diseño y catálogo", icon: Palette },
      { href: "/settings/social", label: "Redes y contacto", description: "Canales públicos", icon: MessageSquare },
      { href: "/settings/notifications", label: "Notificaciones", description: "Avisos y preferencias", icon: Bell },
    ],
  },
  {
    label: "Confianza",
    items: [
      { href: "/settings/reviews", label: "Opiniones", description: "Moderación de la tienda", icon: MessageSquare },
      { href: "/settings/feedback", label: "Mi opinión", description: "Tu experiencia con RouMenu", icon: Users },
      { href: "/settings/legal", label: "Legal", description: "Privacidad y condiciones", icon: FileText },
    ],
  },
];

export default function SettingsShell({ children }) {
  const context = useContext(ThemeContext);
  const pathname = usePathname();
  const role = context?.webshop?.store_role ?? (context?.webshop?.is_store_owner === true ? "owner" : null);
  const hasSettingsAccess = can(role, "settings");
  const isFeedbackPage = pathname === "/settings/feedback";
  const isNotificationsPage = pathname === "/settings/notifications";
  const allowed =
    hasSettingsAccess ||
    isFeedbackPage ||
    (isNotificationsPage && can(role, "read"));
  const visibleGroups = hasSettingsAccess
    ? GROUPS.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => item.href !== "/settings/reviews" || can(role, "moderate_reviews"),
        ),
      }))
    : GROUPS.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.href === "/settings/feedback" ||
            (item.href === "/settings/notifications" && can(role, "read")),
        ),
      })).filter((group) => group.items.length > 0);

  if (!allowed) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-5 text-center">
        <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Settings2 className="size-5" />
        </span>
        <h1 className="text-xl font-semibold text-foreground">Configuración restringida</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Tu rol no tiene permiso para administrar la configuración de esta tienda. Contacta con su propietario o administrador.
        </p>
        <Link href="/" className="mt-5 text-sm font-medium text-primary hover:underline">Volver al panel</Link>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/80 bg-background/90">
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" aria-label="Volver al panel" className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">RouAdmin</p>
            <h1 className="truncate text-lg font-semibold tracking-tight text-foreground sm:text-xl">Configuración</h1>
          </div>
          <span className="ml-auto hidden rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:inline-flex">Preferencias de la tienda</span>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] gap-6 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-9 lg:px-8">
        <aside className="min-w-0 lg:sticky lg:top-5 lg:h-[calc(100svh-2.5rem)] lg:self-start">
          <nav aria-label="Secciones de configuración" className="flex gap-2 overflow-x-auto pb-2 lg:block lg:space-y-6 lg:overflow-visible lg:pb-0">
            {visibleGroups.map((group) => (
              <section key={group.label} className="min-w-max lg:min-w-0">
                <h2 className="hidden px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground lg:block">{group.label}</h2>
                <div className="flex gap-1 lg:block lg:space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href || (item.href !== "/settings/legal" && pathname.startsWith(item.href + "/"));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group flex min-h-10 items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition-colors lg:border-transparent",
                          active
                            ? "border-primary/20 bg-primary/8 text-foreground lg:border-primary/15 lg:bg-primary/8"
                            : "border-border/70 bg-card text-muted-foreground hover:bg-muted/70 hover:text-foreground lg:bg-transparent",
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                        <span className="whitespace-nowrap font-medium">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </nav>
        </aside>

        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
