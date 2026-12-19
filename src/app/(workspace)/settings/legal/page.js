import Link from "next/link";
import { FileText, ShieldCheck, ArrowUpRight } from "lucide-react";

const documents = [
  {
    href: "/legal/privacy",
    title: "Política de privacidad",
    description:
      "Información recopilada, uso, proveedores, seguridad y derechos.",
    icon: ShieldCheck,
  },
  {
    href: "/legal/terms",
    title: "Condiciones de servicio",
    description: "Reglas de uso, responsabilidades, suspensión y terminación.",
    icon: FileText,
  },
];

export const metadata = {
  title: "Centro legal | RouAdmin",
  robots: { index: false, follow: false },
};

export default function LegalHome() {
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Confianza
        </p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          Centro legal
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">
          Consulta los documentos que regulan el uso de RouAdmin. El contenido
          oficial se conserva en sus rutas públicas originales.
        </p>
      </header>
      <div className="space-y-3">
        {documents.map(({ href, title, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-4 rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/30 hover:bg-muted/30"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
              <Icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">
                {title}
              </span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                {description}
              </span>
            </span>
            <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </section>
  );
}
