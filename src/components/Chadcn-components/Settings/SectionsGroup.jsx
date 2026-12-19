"use client";
import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { groups } from "./groups";

const isActive = (pathname, href) =>
  pathname === href ||
  (href !== "/settings/legal" && pathname.startsWith(href + "/"));

// variant="expanded": menú completo agrupado (home de /settings, todos los tamaños)
// variant="bar": barra horizontal compacta (solo md+, dentro de subpáginas)
export default function SectionsGroup({ variant = "expanded" }) {
  const pathname = usePathname();
  const barRef = useRef(null);

  useEffect(() => {
    barRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);

  if (variant === "bar") {
    return (
      <nav
        ref={barRef}
        aria-label="Secciones de configuración"
        className="flex h-12 items-center gap-1 overflow-x-auto scrollbar-none"
      >
        {groups.map((group, i) => (
          <React.Fragment key={group.title}>
            {i > 0 && <span className="mx-1 h-5 w-px shrink-0 bg-border/70" />}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary/10 text-foreground"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  )}
                >
                  <Icon className={cn("size-4", active && "text-primary")} />
                  <span className="whitespace-nowrap">{item.title}</span>
                </Link>
              );
            })}
          </React.Fragment>
        ))}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Secciones de configuración"
      className="-mx-3 space-y-6 sm:-mx-6 md:mx-0 md:space-y-8"
    >
      {groups.map((group) => (
        <section key={group.title}>
          <div className="px-4 pb-1.5 md:px-0 md:pb-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground md:text-sm md:normal-case md:tracking-normal md:text-foreground">
              {group.title}
            </h3>
            <p className="hidden text-xs leading-5 text-muted-foreground md:block">
              {group.description}
            </p>
          </div>
          <div className="divide-y divide-border/70 border-y border-border/70 bg-card md:grid md:grid-cols-2 md:gap-2 md:divide-y-0 md:border-0 md:bg-transparent xl:grid-cols-3">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/70 md:rounded-xl md:border md:border-border/70 md:bg-card md:px-3"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground md:size-9 md:rounded-lg md:bg-primary/10 md:text-primary">
                    <Icon className="size-4.5 md:size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground">
                      {item.title}
                    </span>
                    <span className="hidden text-xs leading-5 text-muted-foreground md:block">
                      {item.detail}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform md:group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );
}
