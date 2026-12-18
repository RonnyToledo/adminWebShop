"use client";
import React, { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// Una sola definición de radio/borde para todas las cards de Configuración.
export const CARD_CLASS = "rounded-xl border-border bg-card shadow-none";

/** Título de sección (agrupa varias cards). */
export function SectionHeading({ title, description, icon: Icon }) {
  return (
    <div className="space-y-1">
      {Icon && (
        <div className="flex items-center justify-start gap-2">
          <Icon className="size-4" />
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        </div>
      )}
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );
}

/** Header de card con el mismo tile de ícono que el resto del workbench. */
export function CardHeading({
  icon: Icon,
  title,
  description,
  action,
  children,
}) {
  return (
    <CardHeader>
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
          <Icon className="size-4" />
        </span>
        <CardTitle className="text-base">{title}</CardTitle>
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </div>
      {description && <CardDescription>{description}</CardDescription>}
      {children}
    </CardHeader>
  );
}

/** Fila de ajuste: texto a la izquierda, control a la derecha, footer opcional. */
export function SettingRow({ label, description, htmlFor, control, footer }) {
  return (
    <div className="rounded-xl border border-border">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <div className="min-w-0 flex-1 space-y-0.5">
          <Label htmlFor={htmlFor} className="text-sm font-medium">
            {label}
          </Label>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {control}
      </div>
      {footer && (
        <div className="border-t border-border/60 px-4 py-3">{footer}</div>
      )}
    </div>
  );
}

// ─── Navegación por secciones (pill negra en la sección activa) ──────────────

function useActiveSection(ids) {
  const [active, setActive] = useState(ids[0]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [ids]);

  return active;
}

export function SectionNav({ sections }) {
  const ids = useMemo(() => sections.map((s) => s.id), [sections]);
  const active = useActiveSection(ids);

  return (
    <nav
      aria-label="Secciones de configuración"
      className="nav-motion header-motion sticky z-20 -mx-4 max-w-full overflow-x-auto bg-linear-to-b from-background to-transparent px-4 py-1 sm:py-2 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 h-10 sm:h-12 lg:h-14"
    >
      <ul className="flex w-full justify-evenly gap-1 rounded-full p-1 md:w-fit">
        {sections.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={active === id ? "true" : undefined}
              className={cn(
                "flex min-h-6 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 py-0.5 sm:py-1.5 text-center text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] md:min-h-8 md:w-auto",
                active === id
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
