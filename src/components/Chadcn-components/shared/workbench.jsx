"use client";

import React from "react";
import { AlertCircle, Check, Circle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** Estado compacto que se usa dentro de la cabecera de una ruta. */
export function DirtyStatus({ dirty, saving, className }) {
  if (saving) {
    return (
      <span
        role="status"
        className={cn(
          "inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        Guardando...
      </span>
    );
  }

  if (dirty) {
    return (
      <span
        role="status"
        className={cn(
          "inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300",
          className,
        )}
      >
        <AlertCircle className="size-3.5" aria-hidden="true" />
        Cambios sin guardar
      </span>
    );
  }

  return (
    <span
      role="status"
      className={cn(
        "inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary",
        className,
      )}
    >
      <Check className="size-3.5" aria-hidden="true" />
      Todo guardado
    </span>
  );
}

/** Estado del dock: punto o ícono en un círculo suave + texto. */
export function SaveStatusText({
  dirty,
  saving,
  missingFields = [],
  error,
  savedLabel = "Todo guardado",
  className,
}) {
  const missing = missingFields.length > 0;
  const tone = saving
    ? "muted"
    : error
      ? "error"
      : missing || dirty
        ? "warning"
        : "ok";
  const text = saving
    ? "Guardando..."
    : error
      ? error
      : missing
        ? `Falta: ${missingFields.join(", ")}`
        : dirty
          ? "Cambios sin guardar"
          : savedLabel;

  return (
    <div
      aria-live="polite"
      className={cn("flex min-w-0 items-center gap-2", className)}
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full",
          tone === "muted" && "bg-secondary text-muted-foreground",
          tone === "error" && "bg-destructive/10 text-destructive",
          tone === "warning" && "bg-amber-500/15",
          tone === "ok" && "bg-primary/10 text-primary",
        )}
        aria-hidden="true"
      >
        {tone === "muted" ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : tone === "error" ? (
          <AlertCircle className="size-3.5" />
        ) : tone === "warning" ? (
          <Circle size={8} className="fill-amber-500 text-amber-500" />
        ) : (
          <Check className="size-3.5" />
        )}
      </span>
      <span
        title={text}
        className={cn(
          "line-clamp-2 min-w-0 text-xs font-medium leading-snug",
          tone === "error" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {text}
      </span>
    </div>
  );
}

/**
 * Cabecera única para las rutas de trabajo: catálogo, configuración y
 * formularios de producto. Una sola acción principal, estado a la vista y
 * métricas como una superficie continua.
 */
export function WorkbenchHeader({
  eyebrow,
  title,
  description,
  status,
  actions,
  meta,
  children,
  className,
}) {
  return (
    <header
      className={cn(
        " flex-col gap-4 border-b border-border pb-0 sm:pb-6 space-y-2 hidden sm:flex",
        className,
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
              {eyebrow}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-[28px]">
              {title}
            </h1>
            {status}
          </div>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
      {meta ? <div className="min-w-0">{meta}</div> : null}
      {children}
    </header>
  );
}

/** Métricas en una sola tarjeta dividida, en vez de varias tarjetas sueltas. */
export function WorkbenchMetrics({ items, label = "Resumen" }) {
  return (
    <section
      aria-label={label}
      className="grid grid-cols-2 divide-x divide-y divide-border rounded-xl border border-border bg-card lg:grid-cols-4 lg:divide-y-0"
    >
      {items.map(({ label: itemLabel, value, icon: Icon }) => (
        <div
          key={itemLabel}
          className="flex min-w-0 items-center gap-3 px-4 py-4 sm:px-5"
        >
          {Icon ? (
            <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
          ) : null}
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              {itemLabel}
            </p>
            <p
              className="mt-0.5 wrap-break-word text-lg font-semibold leading-tight tabular-nums text-foreground"
              title={String(value)}
            >
              {value}
            </p>
          </div>
        </div>
      ))}
    </section>
  );
}

/**
 * Dock inferior flotante, compartido por catálogo, configuración, producto y
 * blog. El contenedor externo se encarga de la posición (nav-motion /
 * doc-motion) y la tarjeta interna de la apariencia.
 */
export function StickyActionBar({ status, actions, className }) {
  return (
    <div
      className={cn(
        "nav-motion doc-motion pointer-events-none sticky z-30 w-full px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-6",
        className,
      )}
    >
      <div className="pointer-events-auto mx-auto flex w-full min-w-0 max-w-3xl items-center justify-between gap-2 rounded-2xl border border-border bg-card/90 p-2 shadow-lg shadow-black/10 backdrop-blur-xl dark:shadow-black/40">
        <div className="min-w-0 flex-1 pl-1">{status}</div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Botón estándar del dock: mismo alto y radio en todas las pantallas.
 * Con `compact` muestra solo el ícono en móvil (para acciones secundarias).
 */
export function DockButton({
  icon: Icon,
  iconPosition = "start",
  label,
  mobileLabel,
  loading = false,
  compact = false,
  className,
  type = "button",
  ...props
}) {
  const CurrentIcon = loading ? Loader2 : Icon;
  const iconNode = CurrentIcon ? (
    <CurrentIcon
      className={cn("size-4 shrink-0", loading && "animate-spin")}
      aria-hidden="true"
    />
  ) : null;

  return (
    <Button
      type={type}
      aria-label={label}
      title={label}
      aria-busy={loading || undefined}
      className={cn(
        "h-11 gap-2 rounded-xl px-4 text-sm font-medium transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 md:h-10",
        compact && "w-11 px-0 sm:w-auto sm:px-4",
        className,
      )}
      {...props}
    >
      {iconPosition === "start" && iconNode}
      {compact ? (
        <span className="hidden sm:inline">{label}</span>
      ) : mobileLabel ? (
        <>
          <span className="sm:hidden">{mobileLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </>
      ) : (
        <span>{label}</span>
      )}
      {iconPosition === "end" && iconNode}
    </Button>
  );
}
