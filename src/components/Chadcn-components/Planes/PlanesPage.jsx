"use client";
import { useContext, useEffect, useMemo, useState } from "react";
import { ThemeContext } from "@/context/useContext";
import { mapPlanFeatures, usePlan, PLAN_CONFIG } from "@/hooks/usePlan";
import { FeatureLocked } from "@/components/Chadcn-components/Planes/PlanGuard";
import { getSupabaseClient } from "@/lib/supabase";
import {
  Check,
  Crown,
  Zap,
  Clock,
  AlertTriangle,
  Loader2,
  Lock,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import axios from "axios";

// ─── Icono por plan ───────────────────────────────────────────────────────────
const PLAN_ICON = {
  trial: <Clock size={16} aria-hidden="true" />,
  starter: <Zap size={16} aria-hidden="true" />,
  growth: <Zap size={16} aria-hidden="true" />,
  pro: <Crown size={16} aria-hidden="true" />,
  business: <Crown size={16} aria-hidden="true" />,
};

function formatUsd(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

// ─── Card de un plan ─────────────────────────────────────────────────────────
function PlanCard({
  planId,
  config,
  prices,
  billingPeriod,
  isCurrent,
  onActivar,
  loading,
  adminMode,
  sitioUUID,
}) {
  const isUnlimited = config.max_productos === -1;
  const planPeriod = planId === "trial" ? "trial" : billingPeriod;
  const price = prices.find(
    (item) =>
      item.plan_id === planId && item.billing_period === planPeriod,
  );

  const features = [
    {
      key: "productos",
      label: `${isUnlimited ? "Ilimitados" : config.max_productos} productos`,
      active: true,
    },
    {
      key: "marketing",
      label: "Marketing y descuentos",
      active: config.marketing,
      planMinimo: "growth",
    },
    {
      key: "stocks",
      label: "Control de stock",
      active: config.stocks,
      planMinimo: "pro",
    },
    {
      key: "inventory_audit",
      label: "Auditoría física de inventario",
      active: config.inventory_audit,
      planMinimo: "business",
    },
    {
      key: "stock_alerts",
      label: "Alertas de stock por correo",
      active: config.stock_alerts,
      planMinimo: "pro",
    },
    {
      key: "product_comparison",
      label: "Comparación de productos",
      active: config.product_comparison,
      planMinimo: "growth",
    },
    {
      key: "discount_codes",
      label: "Códigos de descuento",
      active: config.discount_codes,
      planMinimo: "growth",
    },
    {
      key: "blog",
      label: "Blog",
      active: config.blog,
      planMinimo: "growth",
    },
    {
      key: "events",
      label: "Eventos",
      active: config.events,
      planMinimo: "growth",
    },
    {
      key: "marketing_subscriptions",
      label: "Suscripción por correo",
      active: config.marketing_subscriptions,
      planMinimo: "business",
    },
    {
      key: "domicilio",
      label: "Envíos a domicilio",
      active: config.domicilio,
      planMinimo: "pro",
    },
    {
      key: "carrito",
      label: "Carrito y pedidos",
      active: config.carrito ?? true,
      planMinimo: "starter",
    },
    {
      key: "analytics_basic",
      label: "Estadísticas básicas",
      active: config.analytics_basic,
      planMinimo: "starter",
    },
    {
      key: "analitycs",
      label: "Estadísticas avanzadas",
      active: config.analitycs,
      planMinimo: "pro",
    },
    {
      key: "theme_basic",
      label: "Personalización básica",
      active: config.theme_basic,
      planMinimo: "starter",
    },
    {
      key: "theme",
      label: "Personalización avanzada",
      active: config.theme,
      planMinimo: "growth",
    },
    {
      key: "soporte_prioritario",
      label: "Soporte prioritario",
      active: config.soporte_prioritario,
      planMinimo: "pro",
    },
    {
      key: "rouai_sales",
      label: "RouAI Sales",
      active: config.rouai_sales,
      planMinimo: "growth",
    },
    {
      key: "rouai_guide",
      label: "RouAI Guide",
      active: config.rouai_guide,
      planMinimo: "growth",
    },
    {
      key: "rouai_guide_pro",
      label: "RouAI Guide Pro",
      active: config.rouai_guide_pro,
      planMinimo: "pro",
    },
  ];

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={`relative flex flex-col rounded-xl border p-5 gap-4 transition-[border-color,background-color] ${
        isCurrent
          ? "border-primary bg-primary/5"
          : "border-border bg-background hover:border-primary/30"
      }`}
    >
      {/* Badge actual */}
      {isCurrent && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] font-medium bg-primary text-primary-foreground px-3 py-0.5 rounded-full whitespace-nowrap">
          Plan actual
        </span>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center ${config.bg} ${config.color}`}
          >
            {PLAN_ICON[planId]}
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">
              {config.nombre}
            </p>
            <p className={`text-[11px] font-medium ${config.color}`}>
              {price
                ? planId === "trial"
                  ? "Prueba de 7 días · Gratis"
                  : `${formatUsd(price.amount)} · ${
                      billingPeriod === "yearly"
                        ? "anual, pago único"
                        : "mensual"
                    }`
                : planId === "trial"
                  ? "Prueba de 7 días · Gratis"
                  : "Precio USD no disponible"}
            </p>
          </div>
        </div>
      </div>

      {/* Features */}
      <ul className="space-y-2 flex-1">
        {features.map(({ key, label, active, planMinimo }) =>
          active ? (
            <li key={key} className="flex items-center gap-2">
              <div className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 bg-primary/15 text-primary">
                <Check size={10} aria-hidden="true" />
              </div>
              <span className="text-xs text-foreground">{label}</span>
            </li>
          ) : (
            <li key={key} className="w-full">
              <FeatureLocked
                compact
                titulo={label}
                descripcion={`Esta función no está incluida en ${config.nombre}.`}
                planMinimo={planMinimo ?? "pro"}
              />
            </li>
          ),
        )}
      </ul>

      {/* Botón — solo en modo admin */}
      {adminMode && !isCurrent && (
        <button
          type="button"
          onClick={() => onActivar(sitioUUID, planId, planPeriod)}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 text-xs py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {loading ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
          Activar {config.nombre}
        </button>
      )}
    </motion.div>
  );
}

// ─── Vista del usuario: su plan actual + barra de uso ────────────────────────
function VistaUsuario({
  productCount,
  subscription,
  subscriptionError,
}) {
  const {
    plan,
    config,
    billingPeriod,
    diasRestantes,
    vencido,
    productosActuales,
    usoPct,
    puedeAgregarProducto,
  } = usePlan({ productCount });

  return (
    <div className="space-y-6">
      {/* Banner de alerta */}
      <AnimatePresence>
        {(vencido || (diasRestantes !== null && diasRestantes <= 3)) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`flex items-start gap-3 px-4 py-3 rounded-xl border ${
              vencido
                ? "bg-destructive/10 border-destructive/30 text-destructive"
                : "bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/20 dark:border-amber-800 dark:text-amber-400"
            }`}
          >
            <AlertTriangle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm">
              {vencido
                ? "Tu plan ha vencido. Contacta al soporte para renovarlo."
                : `Tu plan vence en ${diasRestantes} día${diasRestantes !== 1 ? "s" : ""}. Contacta al soporte para renovarlo.`}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Plan actual */}
      <div
        className={`flex items-center justify-between px-5 py-4 rounded-xl border ${config.bg} border-border`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center bg-background/80 ${config.color}`}
          >
            {PLAN_ICON[plan]}
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.08em]">
              Plan activo
            </p>
            <p className={`text-lg font-semibold tracking-[-0.01em] ${config.color}`}>
              {config.nombre}
            </p>
            <p className="text-xs text-muted-foreground">
              {billingPeriod === "yearly"
                ? "Anual · pago único"
                : billingPeriod === "trial"
                  ? "Prueba de 7 días"
                  : "Mensual"}
              {subscription?.price_amount != null &&
                ` · ${formatUsd(subscription.price_amount)}`}
            </p>
          </div>
        </div>

        {subscriptionError && (
          <p role="status" className="text-xs text-amber-700 dark:text-amber-400">
            No se pudo consultar la periodicidad de la suscripción. Contacta al
            administrador si la información no coincide.
          </p>
        )}
        {diasRestantes !== null && (
          <div className="text-right">
            <p className="text-2xl font-semibold text-foreground tabular-nums">
              {diasRestantes}
            </p>
            <p className="text-[11px] text-muted-foreground">días restantes</p>
          </div>
        )}
      </div>

      {/* Uso de productos */}
      <div className="bg-background border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.08em]">
            Productos
          </p>
          <p className="text-sm font-medium text-foreground tabular-nums">
            {productosActuales}
            {config.max_productos !== -1 && ` / ${config.max_productos}`}
            {config.max_productos === -1 && " / ∞"}
          </p>
        </div>
        {config.max_productos !== -1 && (
          <div
            role="progressbar"
            aria-label="Uso de productos"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(usoPct)}
            className="h-1.5 bg-secondary rounded-full overflow-hidden"
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${usoPct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
              className={`h-full rounded-full ${usoPct >= 90 ? "bg-destructive" : usoPct >= 70 ? "bg-amber-500" : "bg-primary"}`}
            />
          </div>
        )}
        {!puedeAgregarProducto && (
          <div className="flex items-center gap-1.5 text-xs text-destructive">
            <Lock size={11} aria-hidden="true" />
            Límite de productos alcanzado — contacta al soporte para ampliar
          </div>
        )}
      </div>

      {/* Features del plan actual */}
      <div className="bg-background border border-border rounded-xl p-5 space-y-3">
        <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.08em]">
          Incluido en tu plan
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { label: "Marketing y descuentos", active: config.marketing },
            { label: "Control de stock", active: config.stocks },
            { label: "Envíos a domicilio", active: config.domicilio },
            { label: "Carrito de compras", active: true },
            { label: "Analíticas y ventas", active: config.analitycs },
            { label: "Temas y Social", active: config.theme },
            {
              label: "Soporte prioritario",
              active: config.soporte_prioritario,
            },
          ].map(({ label, active }) => (
            <div key={label} className="flex items-center gap-2">
              <div
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  active
                    ? "bg-primary/15 text-primary"
                    : "bg-secondary text-muted-foreground/40"
                }`}
              >
                <Check size={10} aria-hidden="true" />
              </div>
              <span
                className={`text-xs ${active ? "text-foreground" : "text-muted-foreground/50"}`}
              >
                {label}
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Para cambiar de plan o renovar, contacta al soporte por WhatsApp.
      </p>
    </div>
  );
}

// ─── Vista admin: gestión de planes de UNA tienda ────────────────────────────
function VistaAdmin({
  sitioUUID,
  planActual,
  currentBillingPeriod,
}) {
  const [loading, setLoading] = useState(false);
  const [notas, setNotas] = useState("");
  const [billingPeriod, setBillingPeriod] = useState(
    currentBillingPeriod === "yearly" ? "yearly" : "monthly",
  );
  const [prices, setPrices] = useState([]);
  const [pricesError, setPricesError] = useState("");
  const [planFeatures, setPlanFeatures] = useState(null);
  const [planLimits, setPlanLimits] = useState(null);
  const [planCatalogError, setPlanCatalogError] = useState("");
  const [planCatalogSource, setPlanCatalogSource] = useState("loading");

  useEffect(() => {
    setBillingPeriod(currentBillingPeriod === "yearly" ? "yearly" : "monthly");
  }, [currentBillingPeriod]);

  useEffect(() => {
    let active = true;
    axios
      .get("/api/admin/planes")
      .then(({ data }) => {
        if (active) setPrices(data?.prices ?? []);
      })
      .catch((error) => {
        if (active) {
          setPricesError(
            error?.response?.data?.error ??
              error?.message ??
              "No se pudieron cargar los precios USD.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadPlanCatalog() {
      setPlanCatalogSource("loading");
      setPlanCatalogError("");

      try {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("Supabase no está disponible.");

        const [featuresResult, limitsResult] = await Promise.all([
          supabase
            .from("plan_features")
            .select("plan_id, feature_key, enabled, level")
            .order("plan_id")
            .order("feature_key"),
          supabase
            .from("plan_limits")
            .select("plan_id, limit_key, limit_value")
            .eq("limit_key", "products"),
        ]);

        if (!active) return;
        if (featuresResult.error) throw featuresResult.error;
        if (limitsResult.error) throw limitsResult.error;

        setPlanFeatures(featuresResult.data ?? []);
        setPlanLimits(limitsResult.data ?? []);
        setPlanCatalogSource("supabase");
      } catch (error) {
        if (!active) return;
        setPlanFeatures([]);
        setPlanLimits([]);
        setPlanCatalogSource("error");
        setPlanCatalogError(
          error?.message ?? "No se pudieron cargar plan_features.",
        );
      }
    }

    loadPlanCatalog();
    return () => {
      active = false;
    };
  }, []);

  const mergedPlanConfigs = useMemo(() => {
    const featuresByPlan = new Map();
    for (const row of planFeatures ?? []) {
      if (!row?.plan_id || !row?.feature_key) continue;
      const rows = featuresByPlan.get(row.plan_id) ?? [];
      rows.push(row);
      featuresByPlan.set(row.plan_id, rows);
    }

    const limitsByPlan = new Map();
    for (const row of planLimits ?? []) {
      if (!row?.plan_id || row?.limit_value == null) continue;
      const value = Number(row.limit_value);
      if (Number.isFinite(value)) limitsByPlan.set(row.plan_id, value);
    }

    const measuredFeatures = planFeatures === null ? null : planFeatures;
    return Object.fromEntries(
      Object.entries(PLAN_CONFIG).map(([planId, baseConfig]) => [
        planId,
        {
          ...baseConfig,
          ...(measuredFeatures
            ? mapPlanFeatures(featuresByPlan.get(planId) ?? [])
            : {}),
          max_productos: limitsByPlan.get(planId) ?? baseConfig.max_productos,
        },
      ]),
    );
  }, [planFeatures, planLimits]);

  const activarPlan = async (uuid, planId, planPeriod) => {
    setLoading(true);
    const promise = axios.post("/api/admin/planes", {
      sitio_uuid: uuid,
      plan: planId,
      billing_period: planPeriod,
      notas: notas || undefined,
    });
    toast.promise(promise, {
      loading: `Activando ${PLAN_CONFIG[planId]?.nombre} (${planPeriod})...`,
      success: () => {
        setLoading(false);
        return "Plan activado correctamente";
      },
      error: (err) => {
        setLoading(false);
        return (
          err?.response?.data?.error ??
          err?.message ??
          "No se pudo activar el plan."
        );
      },
    });
  };

  return (
    <div className="space-y-5">
      {pricesError && (
        <p role="alert" className="text-sm text-destructive">
          {pricesError}
        </p>
      )}
      <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
        <span>Periodicidad para planes comerciales</span>
        <select
          value={billingPeriod}
          onChange={(event) => setBillingPeriod(event.target.value)}
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-xs"
        >
          <option value="monthly">Mensual</option>
          <option value="yearly">Anual · pago único</option>
        </select>
      </label>

      {/* Notas opcionales */}
      <div className="space-y-1.5">
        <label
          htmlFor="plan-nota"
          className="text-[11px] font-medium text-muted-foreground uppercase tracking-[0.08em]"
        >
          Nota interna (opcional)
        </label>
        <textarea
          id="plan-nota"
          rows={2}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          placeholder="Ej: Pago recibido por transferencia..."
          className="w-full bg-secondary/50 border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 resize-none transition-all"
        />
      </div>

      {/* Cards de planes */}
      <p
        className="text-[11px] text-muted-foreground"
        data-plan-catalog-source={planCatalogSource}
      >
        Funciones por plan:{" "}
        {planCatalogSource === "supabase"
          ? "Supabase plan_features + plan_limits"
          : planCatalogSource === "error"
            ? "no se pudo verificar Supabase"
            : "comprobando Supabase…"}
      </p>
      {planCatalogError && (
        <p role="alert" className="text-sm text-destructive">
          No se pudieron cargar las limitaciones de Supabase:{" "}
          {planCatalogError}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Object.entries(mergedPlanConfigs).map(([planId, config]) => (
          <PlanCard
            key={planId}
            planId={planId}
            config={config}
            prices={prices}
            billingPeriod={billingPeriod}
            isCurrent={
              planActual === planId &&
              currentBillingPeriod ===
                (planId === "trial" ? "trial" : billingPeriod)
            }
            onActivar={activarPlan}
            loading={loading}
            adminMode
            sitioUUID={sitioUUID}
          />
        ))}
      </div>
    </div>
  );
}

// ─── Página principal — detecta si es admin o usuario ────────────────────────
export default function PlanesPage({
  adminMode = false,
  sitioUUID = null,
  initialData,
}) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const { plan, billingPeriod } = usePlan();

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <p className="text-[11px] text-muted-foreground uppercase tracking-[0.08em] font-medium mb-1">
          {adminMode ? "Gestión" : "Cuenta"}
        </p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">
          {adminMode ? "Gestionar plan" : "Mi plan"}
        </h1>
        {adminMode && sitioUUID && (
          <p className="text-sm text-muted-foreground mt-0.5">
            Tienda:{" "}
            <code className="font-mono text-xs bg-secondary px-2 py-0.5 rounded">
              {sitioUUID.substring(0, 12)}...
            </code>
          </p>
        )}
      </div>

      {adminMode ? (
        <VistaAdmin
          sitioUUID={sitioUUID ?? webshop?.store?.UUID}
          planActual={plan}
          currentBillingPeriod={billingPeriod}
        />
      ) : (
        <VistaUsuario
          productCount={initialData?.productCount}
          subscription={initialData?.subscription}
          subscriptionError={initialData?.subscriptionError}
        />
      )}
    </div>
  );
}
