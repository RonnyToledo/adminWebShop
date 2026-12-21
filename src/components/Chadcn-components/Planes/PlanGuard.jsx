// components/PlanGuard.jsx
// ─── Bloquea acceso a features según el plan activo ──────────────────────────
// Uso:
//   <PlanGuard feature="marketing">
//     <MarketingPage />
//   </PlanGuard>
//
//   <PlanGuard feature="productos" requirePro>
//     <BulkImport />
//   </PlanGuard>

"use client";
import { useState } from "react";
import { PLAN_CONFIG, usePlan } from "@/hooks/usePlan";
import { Crown, ArrowRight, Check, Sparkles } from "lucide-react";
import Link from "next/link";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const FEATURE_LABELS = {
  marketing: "Marketing y descuentos",
  transactional_email: "Correo a clientes",
  stocks: "Control de stock",
  inventory: "Inventario real",
  inventory_audit: "Auditoría de inventario",
  blog: "Blog",
  events: "Eventos",
  stock_alerts: "Alertas de stock por correo",
  product_comparison: "Comparación de productos",
  discount_codes: "Códigos de descuento",
  marketing_subscriptions: "Suscripción por correo",
  domicilio: "Envíos a domicilio",
  soporte_prioritario: "Soporte prioritario",
  productos: "Límite de productos alcanzado",
  analitycs: "Analitycs y Ventas",
  theme: "Personalización de tienda y Social",
  social_links: "Redes sociales y contacto",
};

const FEATURE_PLAN_MINIMO = {
  marketing: "growth",
  transactional_email: "pro",
  domicilio: "pro",
  stocks: "pro",
  inventory: "pro",
  inventory_audit: "business",
  blog: "growth",
  events: "growth",
  stock_alerts: "pro",
  product_comparison: "growth",
  discount_codes: "growth",
  marketing_subscriptions: "business",
  soporte_prioritario: "pro",
  analitycs: "pro",
  theme: "growth",
  social_links: "starter",
};

const PRODUCT_PLAN_ORDER = ["trial", "starter", "growth", "pro", "business"];

function minimumPlanForProducts(requiredProducts) {
  return (
    PRODUCT_PLAN_ORDER.find((planId) => {
      const limit = PLAN_CONFIG[planId]?.max_productos ?? 0;
      return limit === -1 || limit >= requiredProducts;
    }) ?? "business"
  );
}

export default function PlanGuard({ feature, requirePro = false, children }) {
  const { plan, config, puedeAgregarProducto, productosActuales, vencido, planFeaturesLoading } =
    usePlan();

  if (planFeaturesLoading) {
    return (
      <div role="status" aria-live="polite" className="my-4 flex min-h-24 items-center justify-center rounded-xl border border-border bg-muted/20 text-sm text-muted-foreground">
        Comprobando las funciones incluidas en tu plan…
      </div>
    );
  }
  // Plan vencido — bloquear todo
  if (vencido) {
    return (
      <FeatureLocked
        titulo="Plan vencido"
        descripcion="Tu plan ha expirado. Contacta al soporte para renovarlo."
        planMinimo={null}
      />
    );
  }

  // Feature de productos
  if (feature === "productos" && !puedeAgregarProducto) {
    return (
      <FeatureLocked
        titulo="Límite de productos alcanzado"
        descripcion={`Tu plan ${config.nombre} permite hasta ${config.max_productos} productos.`}
        planMinimo={minimumPlanForProducts(productosActuales + 1)}
      />
    );
  }

  // Feature booleana
  if (feature && feature !== "productos") {
    const tieneFeature = config[feature] ?? false;
    if (!tieneFeature) {
      const planMinimo = FEATURE_PLAN_MINIMO[feature] ?? "pro";
      const planName = PLAN_NAMES[planMinimo] ?? planMinimo;
      return (
        <FeatureLocked
          titulo={`${FEATURE_LABELS[feature] ?? feature} no disponible`}
          descripcion={`Esta función requiere el plan ${planName} o superior.`}
          planMinimo={planMinimo}
        />
      );
    }
  }

  // requirePro explícito
  if (requirePro && plan !== "pro" && plan !== "business") {
    return (
      <FeatureLocked
        titulo="Función exclusiva Pro o Business"
        descripcion="Esta función está disponible en los planes Pro y Business."
        planMinimo="pro"
      />
    );
  }

  return children;
}

const PLAN_NAMES = {
  trial: "Prueba gratuita",
  starter: "Starter",
  basico: "Starter",
  growth: "Growth",
  pro: "Pro",
  business: "Business",
};

export function FeatureLocked({
  titulo,
  descripcion,
  planMinimo,
  compact = false,
}) {
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const requiredPlan = planMinimo === "basico" ? "starter" : planMinimo;
  const requiredPlanName = PLAN_NAMES[requiredPlan] ?? "Pro";
  const requiredPlanLabel = requiredPlan ? requiredPlanName : "un plan activo";
  const dialogTitle = !requiredPlan
    ? "Renueva tu plan para continuar"
    : requiredPlan === "pro"
      ? "Mejora a Pro"
      : `Mejora a ${requiredPlanName}`;
  const ctaLabel = !requiredPlan
    ? "Ver planes"
    : requiredPlan === "pro"
      ? "Mejorar a Pro"
      : `Mejorar a ${requiredPlanName}`;

  const benefits = [
    "Accede a esta función cuando tu plan la incluya.",
    `Disponible en ${requiredPlanLabel}.`,
    "Conserva tus productos, pedidos y configuración.",
    "Añade herramientas para hacer crecer tu negocio.",
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setUpgradeOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${titulo}. Requiere ${requiredPlanLabel}. Ver opciones de mejora.`}
        data-pro-component="true"
        data-plan-required={requiredPlan ?? undefined}
        className={
          compact
            ? "group flex w-full items-center gap-2 rounded-lg border border-dashed border-muted-foreground/30 bg-muted/30 px-3 py-2 text-left opacity-80 transition-all hover:border-primary/30 hover:bg-muted/50 hover:opacity-100 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            : "group relative my-4 flex min-h-48 w-full flex-col items-center justify-center gap-3 overflow-visible rounded-xl border border-dashed border-muted-foreground/30 bg-muted/30 px-5 py-12 text-center opacity-80 transition-[opacity,border-color,background-color] duration-200 motion-reduce:transition-none hover:border-primary/30 hover:bg-muted/50 hover:opacity-100 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
        }
      >
        {compact ? (
          <>
            <Crown
              size={12}
              aria-hidden="true"
              className="shrink-0 text-amber-600 dark:text-amber-300"
            />
            <span className="min-w-0 flex-1 text-xs text-muted-foreground">
              {titulo}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/70 bg-background px-1.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              {requiredPlan === "pro" ? "Pro" : "Premium"}
            </span>
          </>
        ) : (
          <>
            <span className="absolute -top-3 right-4 inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-background px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <Crown size={12} aria-hidden="true" />
              {requiredPlan === "pro" ? "Pro" : "Premium"}
            </span>

            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-background/80 text-muted-foreground transition-colors group-hover:text-amber-600">
              <Crown size={22} aria-hidden="true" />
            </span>
            <span className="max-w-sm font-medium text-foreground">
              {titulo}
            </span>
            <span className="max-w-md text-sm leading-relaxed text-muted-foreground">
              {descripcion}
            </span>
            <span className="text-xs font-medium text-primary">
              Haz clic para ver opciones de mejora
            </span>
          </>
        )}
      </button>

      <Dialog open={upgradeOpen} onOpenChange={setUpgradeOpen}>
        <DialogContent className="max-w-lg gap-0 overflow-hidden p-0 sm:max-w-lg">
          <div className="relative border-b border-border bg-muted/30 px-5 pb-5 pt-7 text-center sm:px-6">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300">
              <Crown size={24} aria-hidden="true" />
            </div>
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <Sparkles size={12} aria-hidden="true" />
              Componente premium
            </span>
            <DialogTitle className="text-xl font-semibold tracking-[-0.01em] text-foreground">
              {dialogTitle}
            </DialogTitle>
            <DialogDescription className="mx-auto mt-2 max-w-sm leading-relaxed">
              {titulo}. {descripcion}
            </DialogDescription>
          </div>

          <div className="px-5 py-5 sm:px-6">
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {benefits.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Check size={12} aria-hidden="true" />
                  </span>
                  <span className="leading-relaxed">{benefit}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 rounded-xl border border-border bg-muted/30 p-3 text-center text-xs text-muted-foreground">
              {requiredPlan === "pro" ? (
                <>
                  Tu plan actual no incluye esta función. Mejora a{" "}
                  <strong className="text-foreground">Pro</strong> para
                  desbloquearla.
                </>
              ) : requiredPlan ? (
                <>
                  Tu plan actual no incluye esta función. El acceso comienza en{" "}
                  <strong className="text-foreground">{requiredPlanName}</strong>
                  .
                </>
              ) : (
                <>Tu plan ha expirado. Renueva para recuperar el acceso.</>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border bg-muted/30 px-5 py-4 sm:flex-row sm:px-6">
            <DialogClose render={<Button variant="outline" className="flex-1" />}>
              Ahora no
            </DialogClose>
            <Link
              href="/billing/plans"
              onClick={() => setUpgradeOpen(false)}
              className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
            >
              {ctaLabel}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
