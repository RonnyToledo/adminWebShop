import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  Building2,
  CalendarClock,
  CreditCard,
  FileText,
  MessageSquare,
  Palette,
  Truck,
  UserRound,
} from "lucide-react";

const groups = [
  {
    title: "Tienda",
    description: "La información y las reglas con las que opera tu negocio.",
    items: [
      { href: "/settings/general", title: "Identidad", detail: "Nombre, presentación, logo y portada", icon: UserRound },
      { href: "/settings/business", title: "Datos del negocio", detail: "Contacto, ubicación y modalidades", icon: Building2 },
      { href: "/settings/schedule", title: "Horarios", detail: "Días y turnos de atención", icon: CalendarClock },
      { href: "/settings/delivery", title: "Envíos", detail: "Cobertura y tarifas de entrega", icon: Truck },
      { href: "/settings/payments", title: "Pagos y monedas", detail: "Moneda principal y tasas", icon: CreditCard },
    ],
  },
  {
    title: "Experiencia del cliente",
    description: "La forma en que tus clientes descubren e interactúan con la tienda.",
    items: [
      { href: "/settings/theme", title: "Apariencia", detail: "Colores, catálogo y presentación", icon: Palette },
      { href: "/settings/social", title: "Redes y contacto", detail: "Canales de comunicación públicos", icon: MessageSquare },
      { href: "/settings/notifications", title: "Notificaciones", detail: "Avisos y preferencias", icon: Bell },
    ],
  },
  {
    title: "Confianza y plataforma",
    description: "Opiniones, privacidad y documentos de RouMenu.",
    items: [
      { href: "/settings/reviews", title: "Opiniones de la tienda", detail: "Revisión y moderación de clientes", icon: MessageSquare },
      { href: "/settings/feedback", title: "Mi opinión sobre RouMenu", detail: "Tu valoración de la plataforma", icon: UserRound },
      { href: "/settings/legal", title: "Centro legal", detail: "Privacidad y condiciones del servicio", icon: FileText },
    ],
  },
];

export default function SettingsHome() {
  return (
    <div className="space-y-8 pb-10">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Centro de control</p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Todo en orden, desde un solo lugar.</h2>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">Administra los datos, la operación y la experiencia de tu tienda. Cada sección conserva sus propios cambios y controles de guardado.</p>
      </header>

      <div className="space-y-7">
        {groups.map((group) => (
          <section key={group.title} className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">{group.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{group.description}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} className="group flex min-h-[112px] items-start gap-3 rounded-2xl border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary"><Icon className="size-[18px]" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground">{item.title}<ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span>
                      <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.detail}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
