// hooks/usePlan.js
// ─── Hook central de planes — úsalo en cualquier componente del admin ─────────
"use client";
import { useContext, useEffect, useMemo, useState } from "react";
import { ThemeContext } from "@/context/useContext";
import { getSupabaseClient } from "@/lib/supabase";

// Metadatos y límites base. Los permisos booleanos NO se leen de aquí:
// la fuente de verdad es public.plan_features en Supabase.
const PLAN_CONFIG = {
  trial: {
    nombre: "Prueba gratuita",
    color: "text-muted-foreground",
    bg: "bg-secondary",
    max_productos: 10,
    marketing: false,
    analitycs: false,
    analytics_basic: false,
    theme: false,
    theme_basic: false,
    stocks: false,
    domicilio: false,
    soporte_prioritario: false,
    carrito: false,
  },
  starter: {
    nombre: "Starter",
    color: "text-blue-600",
    bg: "bg-blue-50 dark:bg-blue-950/30",
    max_productos: 50,
    marketing: false,
    analitycs: false,
    analytics_basic: true,
    theme: false,
    theme_basic: true,
    stocks: false,
    domicilio: false,
    soporte_prioritario: false,
    carrito: true,
  },
  growth: {
    nombre: "Growth",
    color: "text-emerald-700",
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
    max_productos: 150,
    marketing: true,
    analitycs: false,
    analytics_basic: true,
    theme: true,
    theme_basic: true,
    stocks: false,
    domicilio: false,
    soporte_prioritario: false,
    carrito: true,
  },
  pro: {
    nombre: "Pro",
    color: "text-primary",
    bg: "bg-primary/10",
    max_productos: 600,
    marketing: true,
    analitycs: true,
    analytics_basic: true,
    theme: true,
    theme_basic: true,
    stocks: true,
    domicilio: true,
    soporte_prioritario: true,
    carrito: true,
  },
  business: {
    nombre: "Business",
    color: "text-violet-700",
    bg: "bg-violet-50 dark:bg-violet-950/30",
    max_productos: 1500,
    marketing: true,
    analitycs: true,
    analytics_basic: true,
    theme: true,
    theme_basic: true,
    stocks: true,
    domicilio: true,
    soporte_prioritario: true,
    carrito: true,
  },
};

// Nombres usados por admin → claves reales de public.plan_features.
// Verificado contra el esquema y los datos activos de Supabase.
const PLAN_FEATURE_KEYS = {
  carrito: "cart",
  marketing: "promotions",
  discount_codes: "discount_codes",
  promotions: "promotions",
  transactional_email: "transactional_email",
  marketing_subscriptions: "marketing_subscriptions",
  blog: "blog",
  events: "events",
  analitycs: "analytics_advanced",
  analytics_basic: "analytics_basic",
  analytics_advanced: "analytics_advanced",
  theme_basic: "theme_basic",
  theme: "theme_advanced",
  theme_advanced: "theme_advanced",
  stocks: "inventory",
  inventory: "inventory",
  inventory_audit: "inventory_audit",
  stock_alerts: "stock_alerts",
  product_comparison: "product_comparison",
  domicilio: "delivery",
  delivery: "delivery",
  soporte_prioritario: "priority_support",
  priority_support: "priority_support",
  social_links: "social_links",
  store_contacts: "store_contacts",
  reviews_edit: "reviews_edit",
  reviews_moderation: "reviews_moderation",
  reviews_full_control: "reviews_full_control",
};

const PLAN_FEATURE_DEFAULTS = Object.fromEntries(
  [
    ...Object.keys(PLAN_FEATURE_KEYS),
    ...Object.values(PLAN_FEATURE_KEYS),
  ].map((key) => [key, false]),
);

function mapPlanFeatures(rows) {
  const dbFeatures = {};
  for (const row of rows ?? []) {
    if (!row?.feature_key) continue;
    dbFeatures[row.feature_key] = row.enabled === true;
  }

  const aliases = {};
  for (const [appKey, dbKey] of Object.entries(PLAN_FEATURE_KEYS)) {
    aliases[appKey] = dbFeatures[dbKey] === true;
  }

  // Conservar claves reales y añadir aliases históricos usados por admin.
  return { ...dbFeatures, ...aliases };
}

export function usePlan({ productCount } = {}) {
  const { webshop } = useContext(ThemeContext);

  const storedPlan = webshop?.store?.plan ?? "trial";
  const plan =
    storedPlan === "basico"
      ? "starter"
      : storedPlan === "anual"
        ? "pro"
        : storedPlan;

  // null = comprobando; [] = comprobado sin permisos / error; rows = Supabase.
  const [planFeatures, setPlanFeatures] = useState(null);
  const [maxProductosSupabase, setMaxProductosSupabase] = useState(null);
  const [planFeaturesLoading, setPlanFeaturesLoading] = useState(true);
  const [planFeaturesError, setPlanFeaturesError] = useState(null);
  const [planLimitsError, setPlanLimitsError] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadPlanFeatures() {
      setPlanFeatures(null);
      setMaxProductosSupabase(null);
      setPlanFeaturesLoading(true);
      setPlanFeaturesError(null);
      setPlanLimitsError(null);

      let supabase;
      try {
        supabase = getSupabaseClient();
      } catch (error) {
        if (!active) return;
        setPlanFeatures([]);
        setPlanFeaturesLoading(false);
        setPlanFeaturesError(error?.message ?? "Supabase no está disponible.");
        return;
      }

      if (!supabase) {
        if (!active) return;
        setPlanFeatures([]);
        setPlanFeaturesLoading(false);
        setPlanFeaturesError("Supabase no está disponible.");
        return;
      }

      try {
        const [featuresResult, limitsResult] = await Promise.all([
          supabase
            .from("plan_features")
            .select("feature_key, enabled, level")
            .eq("plan_id", plan),
          supabase
            .from("plan_limits")
            .select("limit_value")
            .eq("plan_id", plan)
            .eq("limit_key", "products")
            .maybeSingle(),
        ]);

        if (!active) return;

        if (featuresResult.error) throw featuresResult.error;

        setPlanFeatures(featuresResult.data ?? []);

        if (limitsResult.error) {
          setPlanLimitsError(limitsResult.error.message ?? "Límite no disponible.");
        } else if (limitsResult.data?.limit_value != null) {
          const limit = Number(limitsResult.data.limit_value);
          if (Number.isFinite(limit)) setMaxProductosSupabase(limit);
        }
      } catch (error) {
        if (!active) return;
        // Fail closed: si no se puede verificar el plan, no se conceden extras.
        setPlanFeatures([]);
        setPlanFeaturesError(error?.message ?? "No se pudo leer plan_features.");
      } finally {
        if (active) setPlanFeaturesLoading(false);
      }
    }

    loadPlanFeatures();
    return () => {
      active = false;
    };
  }, [plan]);

  return useMemo(() => {
    const billingPeriod =
      webshop?.subscription?.billing_period ??
      (storedPlan === "anual"
        ? "yearly"
        : plan === "trial"
          ? "trial"
          : "monthly");
    const plan_vence = webshop?.store?.plan_vence ?? null;
    const baseConfig = PLAN_CONFIG[plan] ?? PLAN_CONFIG.trial;
    const measuredFeatures = mapPlanFeatures(planFeatures ?? []);
    const max_productos = maxProductosSupabase ?? baseConfig.max_productos;
    const config = {
      ...baseConfig,
      ...PLAN_FEATURE_DEFAULTS,
      ...measuredFeatures,
      max_productos,
    };

    // La hora del dispositivo puede estar desfasada. El shell aporta un
    // instante UTC del servidor; conservamos su offset para cálculos relativos.
    const serverNowMs = Date.parse(webshop?.server_now ?? "");
    const serverOffsetMs = Number.isFinite(serverNowMs)
      ? serverNowMs - Date.now()
      : 0;
    const nowMs = Date.now() + serverOffsetMs;
    const expiresAtMs = plan_vence ? new Date(plan_vence).getTime() : null;

    // Calcular días restantes usando la referencia temporal del servidor.
    const diasRestantes =
      expiresAtMs != null && Number.isFinite(expiresAtMs)
        ? Math.max(0, Math.ceil((expiresAtMs - nowMs) / 86_400_000))
        : null;

    const vencido =
      expiresAtMs != null && Number.isFinite(expiresAtMs)
        ? expiresAtMs < nowMs
        : false;

    // Cuántos productos tiene actualmente
    const productosActuales =
      productCount ?? webshop?.products?.length ?? 0;

    // ¿Puede agregar más productos?
    const puedeAgregarProducto =
      config.max_productos === -1 || productosActuales < config.max_productos;

    // Porcentaje de uso de productos (para la barra de progreso)
    const usoPct =
      config.max_productos === -1 || config.max_productos <= 0
        ? 0
        : Math.min(
            100,
            Math.round((productosActuales / config.max_productos) * 100),
          );

    return {
      plan,
      billingPeriod,
      config,
      diasRestantes,
      vencido,
      productosActuales,
      puedeAgregarProducto,
      usoPct,
      // Límites y permisos verificados en Supabase.
      planFeatures: planFeatures ?? [],
      planFeaturesLoading,
      planFeaturesError,
      planLimitsError,
      planFeaturesSource:
        planFeatures === null ? "loading" : planFeaturesError ? "error" : "supabase",
      // Shortcuts de plan, sin overrides por tienda.
      tieneMarketing: config.marketing,
      tieneStocks: config.stocks,
      tieneDomicilio: config.domicilio,
      tieneSoportePrioritario: config.soporte_prioritario,
      tieneAnalitycs: config.analitycs,
      esPro: plan === "pro" || plan === "business",
      esAnual: billingPeriod === "yearly",
      esTrial: plan === "trial",
    };
  }, [
    webshop?.products?.length,
    webshop?.store,
    webshop?.subscription?.billing_period,
    webshop?.server_now,
    productCount,
    plan,
    storedPlan,
    planFeatures,
    maxProductosSupabase,
    planFeaturesLoading,
    planFeaturesError,
    planLimitsError,
  ]);
}

// ─── PLAN_CONFIG exportado para la página de pricing ─────────────────────────
export { PLAN_CONFIG, mapPlanFeatures };
