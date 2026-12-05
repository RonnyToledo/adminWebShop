// Configuración de presentación. La autorización y los límites efectivos se validan en la base de datos.
"use client";
import { useContext, useMemo } from "react";
import { ThemeContext } from "@/context/useContext";

const PLAN_CONFIG = {
  trial: { nombre: "Prueba gratuita", color: "text-muted-foreground", bg: "bg-secondary", max_productos: 10, precio_mensual: 0, marketing: false, analitycs: false, theme: false, theme_basic: false, theme_advanced: false, analytics_advanced: false, stocks: false, domicilio: false, carrito: true, soporte_prioritario: false, sales_agent: false, rouai_sales_level: "disabled", rouai_guide_level: "disabled" },
  starter: { nombre: "Starter", color: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-950/30", max_productos: 50, precio_mensual: 0.99, precio_anual: 9.50, marketing: false, analitycs: true, theme: false, theme_basic: true, theme_advanced: false, analytics_advanced: false, stocks: false, domicilio: false, carrito: true, soporte_prioritario: false, sales_agent: true, rouai_sales_level: "basic", rouai_guide_level: "basic" },
  growth: { nombre: "Growth", color: "text-cyan-700", bg: "bg-cyan-50 dark:bg-cyan-950/30", max_productos: 150, precio_mensual: 1.99, precio_anual: 19.10, marketing: true, analitycs: true, theme: false, theme_basic: true, theme_advanced: false, analytics_advanced: false, stocks: false, domicilio: true, carrito: true, soporte_prioritario: false, sales_agent: true, rouai_sales_level: "standard", rouai_guide_level: "standard" },
  pro: { nombre: "Pro", color: "text-primary", bg: "bg-primary/10", max_productos: 600, precio_mensual: 3.99, precio_anual: 38.30, marketing: true, analitycs: true, theme: true, theme_basic: true, theme_advanced: true, analytics_advanced: true, stocks: true, domicilio: true, carrito: true, soporte_prioritario: true, sales_agent: true, rouai_sales_level: "high", rouai_guide_level: "high" },
  business: { nombre: "Business", color: "text-violet-700", bg: "bg-violet-50 dark:bg-violet-950/30", max_productos: 1500, precio_mensual: 9.99, precio_anual: 95.90, marketing: true, analitycs: true, theme: true, theme_basic: true, theme_advanced: true, analytics_advanced: true, stocks: true, domicilio: true, carrito: true, soporte_prioritario: true, sales_agent: true, rouai_sales_level: "superior", rouai_guide_level: "superior" },
};

const LEGACY_PLAN_MAP = { basico: "starter", anual: "pro" };

export function usePlan({ productCount } = {}) {
  const { webshop } = useContext(ThemeContext);
  return useMemo(() => {
    const legacyPlan = String(webshop?.store?.plan ?? "trial").toLowerCase();
    const plan = LEGACY_PLAN_MAP[legacyPlan] ?? legacyPlan;
    const config = PLAN_CONFIG[plan] ?? PLAN_CONFIG.trial;
    const billingPeriod = webshop?.store?.billing_period ?? (legacyPlan === "anual" ? "yearly" : "monthly");
    const plan_vence = webshop?.store?.plan_vence ?? webshop?.store?.plan_expires_at ?? null;
    const diasRestantes = plan_vence ? Math.max(0, Math.ceil((new Date(plan_vence) - Date.now()) / 86400000)) : null;
    const vencido = plan_vence ? new Date(plan_vence) < new Date() : false;
    const productosActuales = productCount ?? webshop?.products?.length ?? 0;
    const puedeAgregarProducto = productosActuales < config.max_productos;
    const usoPct = Math.min(100, Math.round((productosActuales / config.max_productos) * 100));
    return {
      plan, billingPeriod, config, diasRestantes, vencido, productosActuales,
      puedeAgregarProducto, usoPct,
      tieneMarketing: webshop?.store?.marketing ?? config.marketing,
      tieneStocks: webshop?.store?.stocks ?? config.stocks,
      tieneDomicilio: webshop?.store?.domicilio ?? config.domicilio,
      tieneSoportePrioritario: config.soporte_prioritario,
      tieneAnalitycs: webshop?.store?.analitycs ?? config.analitycs,
      esPro: plan === "pro" || plan === "business",
      esAnual: billingPeriod === "yearly",
      esTrial: plan === "trial",
    };
  }, [webshop?.products?.length, webshop?.store, productCount]);
}

export { PLAN_CONFIG };
