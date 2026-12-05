"use client";
import { useContext, useEffect, useState } from "react";
import { ThemeContext } from "@/context/useContext";
import { usePlan, PLAN_CONFIG } from "@/hooks/usePlan";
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
  trial: <Clock size={16} />,
  starter: <Zap size={16} />,
  growth: <Zap size={16} />,
  pro: <Crown size={16} />,
  business: <Crown size={16} />,
};

// ─── Card de un plan ─────────────────────────────────────────────────────────
function PlanCard({
  planId,
  config,
  isCurrent,
  onActivar,
  loading,
  adminMode,
  sitioUUID,
  billingPeriod,
}) {
  const isUnlimited = config.max_productos === -1;

  const features = [
    {
      label: `${isUnlimited ? "Ilimitados" : config.max_productos} productos`,
      active: true,
    },
    { label: "Marketing y descuentos", active: config.marketing },
    { label: "Control de stock", active: config.stocks },
    { label: "Envíos a domicilio", active: config.domicilio },
    { label: "Carrito de compras", active: config.carrito ?? true },
    { label: "Estadísticas básicas", active: config.analitycs },
    { label: "Estadísticas avanzadas", active: config.analytics_advanced ?? (planId === "pro" || planId === "business") },
    { label: "Personalización básica", active: planId !== "trial" },
    { label: "Personalización avanzada", active: config.theme },
    { label: "RouAI Sales", active: config.sales_agent },
    { label: "RouAI Guide", active: planId !== "trial" },
    { label: "Soporte prioritario", active: config.soporte_prioritario },
  ];

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={`relative flex flex-col rounded-2xl border p-6 gap-4 transition-all ${
        isCurrent
          ? "border-primary bg-primary/5 shadow-sm"
          : "border-border bg-background hover:border-primary/30"
      }`}
    >
      {/* Badge actual */}
      {isCurrent && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] font-medium bg-primary text-primary-foreground px-3 py-0.5 rounded-full">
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
            {billingPeriod === "yearly" && <p className="text-xs text-muted-foreground">Facturación anual · pago único</p>}
            {billingPeriod === "yearly" && <p className="text-[10px] text-muted-foreground">Pago único · 12 meses</p>}
            <p className={`text-[11px] font-medium ${config.color}`}>
              {planId === "trial"
                ? "Gratis"
                : `${(billingPeriod === "yearly" ? config.precio_anual : config.precio_mensual) ?? "—"}/${billingPeriod === "yearly" ? "año" : "mes"}`}
            </p>
          </div>
        </div>
      </div>

      {/* Features */}
      <ul className="space-y-2 flex-1">
        {features.map(({ label, active }) => (
          <li key={label} className="flex items-center gap-2">
            <div
              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                active
                  ? "bg-primary/15 text-primary"
                  : "bg-secondary text-muted-foreground/40"
              }`}
            >
              <Check size={10} />
            </div>
            <span
              className={`text-xs ${active ? "text-foreground" : "text-muted-foreground/50 line-through"}`}
            >
              {label}
            </span>
          </li>
        ))}
      </ul>

      {/* Botón — solo en modo admin */}
      {adminMode && !isCurrent && (
        <button
          onClick={() => onActivar(sitioUUID, planId, billingPeriod)}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 text-xs py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 font-medium"
        >
          {loading ? <Loader2 size={13} className="animate-spin" /> : null}
          Activar {config.nombre}
        </button>
      )}
    </motion.div>
  );
}

// ─── Vista del usuario: su plan actual + barra de uso ────────────────────────
function VistaUsuario({ productCount }) {
  const {
    plan,
    billingPeriod,
    config,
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
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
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
        className={`flex items-center justify-between px-5 py-4 rounded-2xl border ${config.bg} border-border`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center bg-background/80 ${config.color}`}
          >
            {PLAN_ICON[plan]}
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground uppercase tracking-[0.12em]">
              Plan activo
            </p>
            <p className={`text-lg font-medium ${config.color}`}>
              {config.nombre}
            </p>
          </div>
        </div>
        {diasRestantes !== null && (
          <div className="text-right">
            <p className="text-2xl font-medium text-foreground tabular-nums">
              {diasRestantes}
            </p>
            <p className="text-[11px] text-muted-foreground">días restantes</p>
          </div>
        )}
      </div>

      {/* Uso de productos */}
      <div className="bg-background border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] text-muted-foreground uppercase tracking-[0.12em]">
            Productos
          </p>
          <p className="text-sm font-medium text-foreground tabular-nums">
            {productosActuales}
            {config.max_productos !== -1 && ` / ${config.max_productos}`}
            {config.max_productos === -1 && " / ∞"}
          </p>
        </div>
        {config.max_productos !== -1 && (
          <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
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
            <Lock size={11} />
            Límite de productos alcanzado — contacta al soporte para ampliar
          </div>
        )}
      </div>

      {/* Features del plan actual */}
      <div className="bg-background border border-border rounded-xl p-5 space-y-3">
        <p className="text-[11px] text-muted-foreground uppercase tracking-[0.12em]">
          Incluido en tu plan
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            { label: "Marketing y descuentos", active: config.marketing },
            { label: "Control de stock", active: config.stocks },
            { label: "Envíos a domicilio", active: config.domicilio },
            { label: "Carrito de compras", active: true },
            { label: "Analíticas y ventas", active: config.analitycs },
            { label: "Personalización avanzada", active: config.theme },
            { label: "RouAI Sales", active: config.sales_agent },
            { label: "RouAI Guide", active: plan !== "trial" },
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
                <Check size={10} />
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
function VistaAdmin({ sitioUUID, planActual, currentBillingPeriod, isExpired }) {
  const [loading, setLoading] = useState(false);
  const [notas, setNotas] = useState("");
  const [billingPeriod, setBillingPeriod] = useState(currentBillingPeriod ?? "monthly");
  const [exchangeRate, setExchangeRate] = useState("");
  const [rateLoading, setRateLoading] = useState(true);
  const [rateSaving, setRateSaving] = useState(false);
  const [rateMessage, setRateMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/admin/pricing/exchange-rate")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No se pudo cargar la tasa");
        if (active) setExchangeRate(data.usd_to_cup_rate == null ? "" : String(data.usd_to_cup_rate));
      })
      .catch((error) => active && setRateMessage(error.message))
      .finally(() => active && setRateLoading(false));
    return () => { active = false; };
  }, []);

  const saveExchangeRate = async () => {
    setRateSaving(true);
    setRateMessage("");
    try {
      const response = await fetch("/api/admin/pricing/exchange-rate", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usd_to_cup_rate: Number(exchangeRate) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo guardar la tasa");
      setExchangeRate(String(data.usd_to_cup_rate));
      setRateMessage("Tasa guardada. Los precios públicos se actualizarán automáticamente.");
    } catch (error) {
      setRateMessage(error.message || "Error al guardar la tasa");
    } finally {
      setRateSaving(false);
    }
  };

  const disableExchangeRate = async () => {
    setRateSaving(true);
    setRateMessage("");
    try {
      const response = await fetch("/api/admin/pricing/exchange-rate", { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo desactivar la tasa");
      setExchangeRate("");
      setRateMessage("Conversión CUP desactivada. Se mostrarán únicamente los precios en USD.");
    } catch (error) {
      setRateMessage(error.message || "Error al desactivar la tasa");
    } finally {
      setRateSaving(false);
    }
  };

  const activarPlan = async (uuid, planId, period) => {
    setLoading(true);
    const promise = axios.post("/api/admin/planes", {
      sitio_uuid: uuid,
      plan: planId,
      billing_period: period,
      notas: notas || undefined,
    });
    toast.promise(promise, {
      loading: `Activando plan ${PLAN_CONFIG[planId]?.nombre}...`,
      success: () => {
        setLoading(false);
        return "Plan activado correctamente";
      },
      error: (err) => {
        setLoading(false);
        return (
          "Error",
          {
            description: err?.response?.data?.error ?? err?.message,
          }
        );
      },
    });
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border bg-card p-4 space-y-3">
        <div>
          <p className="text-sm font-medium text-foreground">Conversión pública USD → CUP</p>
          <p className="text-xs text-muted-foreground mt-1">Tasa configurable de plataforma. No se aplica ninguna tasa fija ni se infiere automáticamente.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">1 USD =</span>
          <input
            type="number"
            min="0.0001"
            max="1000000"
            step="0.0001"
            value={exchangeRate}
            onChange={(event) => setExchangeRate(event.target.value)}
            placeholder={rateLoading ? "Cargando..." : "Configurar tasa"}
            disabled={rateLoading || rateSaving}
            className="w-36 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          />
          <span className="text-xs text-muted-foreground">CUP</span>
          <button type="button" onClick={saveExchangeRate} disabled={rateLoading || rateSaving || !exchangeRate} className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-50">
            {rateSaving ? "Guardando..." : "Guardar tasa"}
          </button>
          {exchangeRate && (
            <button type="button" onClick={disableExchangeRate} disabled={rateSaving} className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground disabled:opacity-50">
              Desactivar
            </button>
          )}
        </div>
        {rateMessage && <p className="text-xs text-muted-foreground">{rateMessage}</p>}
      </section>

      {/* Notas opcionales */}
      <div className="space-y-1.5">
        <label className="text-[11px] text-muted-foreground uppercase tracking-[0.12em]">
          Nota interna (opcional)
        </label>
        <textarea
          rows={2}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          placeholder="Ej: Pago recibido por transferencia..."
          className="w-full bg-secondary/50 border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 resize-none transition-all"
        />
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary/40 p-1 w-fit">
        <button type="button" onClick={() => setBillingPeriod("monthly")} className={`rounded-lg px-3 py-2 text-xs font-medium ${billingPeriod === "monthly" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}>Mensual</button>
        <button type="button" onClick={() => setBillingPeriod("yearly")} className={`rounded-lg px-3 py-2 text-xs font-medium ${billingPeriod === "yearly" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground"}`}>Anual · ahorra 20%</button>
      </div>
      {/* Cards de planes comerciales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {Object.entries(PLAN_CONFIG).filter(([planId]) => planId !== "trial").map(([planId, config]) => (
          <PlanCard
            key={planId}
            planId={planId}
            config={config}
            isCurrent={planActual === planId && currentBillingPeriod === billingPeriod && !isExpired}
            onActivar={activarPlan}
            loading={loading}
            adminMode
            sitioUUID={sitioUUID}
            billingPeriod={billingPeriod}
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
  const { plan, billingPeriod, vencido } = usePlan();

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  return (
    <div className="p-6 space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <p className="text-[11px] text-primary uppercase tracking-[0.18em] font-medium mb-1">
          {adminMode ? "Gestión" : "Cuenta"}
        </p>
        <h1 className="text-2xl font-normal text-foreground italic">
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
          isExpired={vencido}
        />
      ) : (
        <VistaUsuario productCount={initialData?.productCount} />
      )}
    </div>
  );
}
