"use client";

import React, {
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";

import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronDown,
  Clock3,
  Monitor,
  MousePointer2,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTrigger,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// Colores basados en los tokens del tema (funcionan en claro y oscuro)
const PRIMARY = "var(--primary)";
const PRIMARY_SOFT = "color-mix(in oklab, var(--primary) 40%, transparent)";
const AXIS_TICK = "var(--muted-foreground)";

const CARD = "rounded-xl border border-border bg-secondary/30 p-4";
const TILE =
  "flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground";
const EYEBROW =
  "text-[11px] font-medium uppercase tracking-[0.16em] text-primary";

const TOOLTIP_STYLE = {
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "var(--background)",
  color: "var(--foreground)",
  fontSize: 12,
};

function KpiCard({ label, value, hint, icon: Icon, trend }) {
  return (
    <div className={CARD}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
          {label}
        </p>
        <span className={TILE}>
          <Icon className="size-4" />
        </span>
      </div>

      <p className="mt-3 text-2xl font-medium tabular-nums text-foreground">
        {value}
      </p>

      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
        <span>{hint}</span>
        {trend}
      </div>
    </div>
  );
}

function Variation({ value, pill = false }) {
  if (value === null) return null;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const color = up ? "text-emerald-600" : "text-red-600";

  if (pill) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${
          up ? "bg-emerald-500/10" : "bg-red-500/10"
        } ${color}`}
      >
        <Icon size={13} />
        {Math.abs(value).toFixed(0)}%
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-0.5 font-medium ${color}`}>
      <Icon size={12} />
      {Math.abs(value).toFixed(0)}%
    </span>
  );
}

const HEAT_CLASSES = [
  "bg-muted",
  "bg-primary/15",
  "bg-primary/30",
  "bg-primary/50",
  "bg-primary/75",
  "bg-primary",
];
const heatClass = (count) =>
  HEAT_CLASSES[Math.min(Math.max(Number(count) || 0, 0), 5)];

export default function Page({ ThemeContext, initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);

  const [logins, setLogins] = useState({
    filterDatesInLast30Days: 0,
    countEntriesInLast7Days: [],
    countEntriesInLast90Days: [],
    contarVisitasPorHora: [],
    calcularPromedioVisitasPorDia: {
      visitasPorDia: {},
      promedio: 0,
    },
    promedioVisitasPorMes: {
      porMes: [],
      promedio: 0,
    },
    cant: 0,
    visitasProductos: {},
    visitasBlog: {},
    usuarios: {
      activos: 0,
      nuevos: 0,
    },
    duracionPromedioSesionSeg: 0,
    tasaRebote: 0,
    visitasPorDispositivo: {},
    visitasPorCanal: {},
  });

  // initialData -> webshop
  useEffect(() => {
    if (!initialData) return;

    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: {
        ...previous?.store,
        ...(initialData.store ?? {}),
      },
    }));
  }, [initialData, setWebshop]);

  // webshop.ga -> logins
  useEffect(() => {
    if (webshop?.ga) {
      setLogins(webshop.ga);
    }
  }, [webshop?.ga]);

  const [range, setRange] = useState("Últimos 30 días");

  // ── Fechas ──────────────────────────────────────────────────────────────
  const parseDateOnlyAsLocal = (dateString) => {
    const [y, m, d] = String(dateString).split("-").map(Number);
    return new Date(y, m - 1, d);
  };

  const formatDate = useCallback((dateString) => {
    if (!dateString) return "";
    return parseDateOnlyAsLocal(dateString).toLocaleDateString("es-ES", {
      day: "numeric",
      month: "short",
    });
  }, []);

  const formatMonth = (clave) => {
    if (!clave) return "";
    const [year, month] = String(clave).split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("es-ES", {
      month: "short",
    });
  };

  // ── Actividad diaria ────────────────────────────────────────────────────
  const dailyData = useMemo(() => {
    return (logins.countEntriesInLast90Days ?? []).map((item) => ({
      date: formatDate(item.date),
      rawDate: item.date,
      value: Number(item.count) || 0,
    }));
  }, [formatDate, logins.countEntriesInLast90Days]);

  const visibleDaily = useMemo(() => {
    if (range === "Últimos 7 días") return dailyData.slice(-7);
    if (range === "Últimos 90 días") return dailyData;
    return dailyData.slice(-30);
  }, [range, dailyData]);

  // ── Totales ─────────────────────────────────────────────────────────────
  const totalVisits90Days = useMemo(() => {
    return (logins.countEntriesInLast90Days ?? []).reduce(
      (sum, day) => sum + (Number(day.count) || 0),
      0,
    );
  }, [logins.countEntriesInLast90Days]);

  const activeDays90Days = useMemo(() => {
    return (logins.countEntriesInLast90Days ?? []).filter(
      (day) => Number(day.count) > 0,
    ).length;
  }, [logins.countEntriesInLast90Days]);

  const activeDaysLast7 = useMemo(() => {
    return (logins.countEntriesInLast7Days ?? []).filter(
      (day) => Number(day.count) > 0,
    ).length;
  }, [logins.countEntriesInLast7Days]);

  // ── Horas ───────────────────────────────────────────────────────────────
  const hourlyData = useMemo(() => {
    return (logins.contarVisitasPorHora ?? []).map((item) => ({
      hour: item.hora,
      value: Number(item.cantidad) || 0,
    }));
  }, [logins.contarVisitasPorHora]);

  const peakHour = useMemo(() => {
    if (!hourlyData.length) return null;
    return hourlyData.reduce((max, item) =>
      item.value > max.value ? item : max,
    );
  }, [hourlyData]);

  // ── Meses ───────────────────────────────────────────────────────────────
  const months = useMemo(() => {
    return (logins.promedioVisitasPorMes?.porMes ?? []).map((item) => ({
      month: formatMonth(item.clave),
      visits: Number(item.sessions) || 0,
    }));
  }, [logins.promedioVisitasPorMes]);

  // ── Productos ───────────────────────────────────────────────────────────
  const products = useMemo(() => {
    return Object.entries(logins.visitasProductos ?? {})
      .map(([name, visits]) => ({
        name: name.replaceAll("_", " "),
        visits: Number(visits) || 0,
      }))
      .sort((a, b) => b.visits - a.visits);
  }, [logins.visitasProductos]);

  // ── Canales ─────────────────────────────────────────────────────────────
  const channels = useMemo(() => {
    const channelColors = [
      "var(--foreground)",
      PRIMARY,
      PRIMARY_SOFT,
      "var(--muted-foreground)",
    ];

    return Object.entries(logins.visitasPorCanal ?? {})
      .map(([name, value], index) => ({
        name:
          name === "Direct"
            ? "Acceso por Link"
            : name === "Organic Search"
              ? "Búsqueda en Internet"
              : name,
        value: Number(value) || 0,
        color: channelColors[index % channelColors.length],
      }))
      .sort((a, b) => b.value - a.value);
  }, [logins.visitasPorCanal]);

  const totalChannelVisits = channels.reduce(
    (sum, channel) => sum + channel.value,
    0,
  );

  // ── Dispositivos ────────────────────────────────────────────────────────
  const devices = useMemo(
    () => ({
      mobile: Number(logins.visitasPorDispositivo?.mobile) || 0,
      desktop: Number(logins.visitasPorDispositivo?.desktop) || 0,
    }),
    [logins.visitasPorDispositivo],
  );

  const totalDevices = devices.mobile + devices.desktop;
  const mobilePercentage =
    totalDevices > 0 ? (devices.mobile / totalDevices) * 100 : 0;
  const desktopPercentage =
    totalDevices > 0 ? (devices.desktop / totalDevices) * 100 : 0;

  // ── Comparativa ─────────────────────────────────────────────────────────
  const periodComparison = useMemo(() => {
    const data = logins.countEntriesInLast90Days ?? [];
    const sum = (items) =>
      items.reduce((acc, item) => acc + (Number(item.count) || 0), 0);

    const current = sum(data.slice(-30));
    const previous = sum(data.slice(-60, -30));
    const variation =
      previous > 0 ? ((current - previous) / previous) * 100 : null;

    return { current, previous, variation };
  }, [logins.countEntriesInLast90Days]);

  // ── Valores ─────────────────────────────────────────────────────────────
  const visitsLast30Days = Number(logins.filterDatesInLast30Days) || 0;
  const monthlyAverage = Number(logins.promedioVisitasPorMes?.promedio) || 0;
  const dailyAverage =
    Number(logins.calcularPromedioVisitasPorDia?.promedio) || 0;
  const totalVisits = Number(logins.cant) || totalVisits90Days;
  const normalizedProducts = products
    .map((product, index) => ({
      ...product,
      visits: Math.max(0, Number(product.visits) || 0),
      _key: product.id ?? `${product.name}-${index}`,
    }))
    .filter((product) => product.visits > 0)
    .sort((a, b) => b.visits - a.visits);

  const activeProducts = normalizedProducts.length;
  const averageVisits = activeProducts > 0 ? totalVisits / activeProducts : 0;

  const topProduct = normalizedProducts[0];
  const maxVisits = topProduct?.visits ?? 0;

  const topThree = normalizedProducts.slice(0, 3);
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
            Analytics / Resumen
          </p>
          <h1 className="text-2xl font-normal italic text-foreground">
            Actividad de tu tienda
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Entiende cómo interactúan tus clientes con tu sitio web.
          </p>
        </div>

        <span className="inline-flex h-9 items-center gap-2 self-start rounded-xl border border-border bg-secondary/30 px-3 text-sm text-foreground sm:self-auto">
          <CalendarDays size={15} className="text-muted-foreground" />
          {dailyData.length
            ? dailyData[dailyData.length - 1].date
            : "Sin datos"}
        </span>
      </header>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Visitas este mes"
          value={visitsLast30Days}
          hint="últimos 30 días"
          icon={MousePointer2}
          trend={<Variation value={periodComparison.variation} />}
        />
        <KpiCard
          label="Promedio mensual"
          value={monthlyAverage.toFixed(1)}
          hint="visitas / mes"
          icon={TrendingUp}
        />
        <KpiCard
          label="Total visitas"
          value={totalVisits}
          hint="histórico"
          icon={BarChart3}
        />
        <KpiCard
          label="Días con actividad"
          value={activeDaysLast7}
          hint="últimos 7 días"
          icon={Clock3}
        />
      </div>

      {/* Main */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Actividad */}
        <section className="overflow-hidden rounded-xl border border-border bg-secondary/30 lg:col-span-2">
          <div className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className={EYEBROW}>Tráfico</p>
              <h2 className="mt-1 text-base font-medium text-foreground">
                Actividad reciente
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Visitas durante los últimos 90 días
              </p>
            </div>

            <div className="relative">
              <select
                aria-label="Seleccionar periodo"
                value={range}
                onChange={(event) => setRange(event.target.value)}
                className="h-9 appearance-none rounded-xl border border-border bg-background py-0 pl-3 pr-9 text-xs text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/10"
              >
                <option>Últimos 30 días</option>
                <option>Últimos 7 días</option>
                <option>Últimos 90 días</option>
              </select>

              <ChevronDown
                size={13}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
            </div>
          </div>

          <div className="h-70 w-full p-4 sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={visibleDaily}
                margin={{ top: 12, right: 4, left: -25, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="visitsGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor={PRIMARY} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={PRIMARY} stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="3 4"
                />

                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: AXIS_TICK, fontSize: 10 }}
                  interval={
                    range === "Últimos 7 días"
                      ? 0
                      : Math.max(1, Math.floor(visibleDaily.length / 7))
                  }
                />

                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: AXIS_TICK, fontSize: 10 }}
                  allowDecimals={false}
                  domain={[0, "dataMax + 1"]}
                />

                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value) => [value, "Visitas"]}
                />

                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={PRIMARY}
                  strokeWidth={2.5}
                  fill="url(#visitsGradient)"
                  dot={false}
                  activeDot={{
                    r: 5,
                    fill: PRIMARY,
                    stroke: "var(--background)",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-col gap-2 border-t border-border px-5 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-primary" />
              {totalVisits90Days} visitas registradas
            </span>

            <span>Promedio diario: {dailyAverage.toFixed(2)}</span>
          </div>
        </section>

        {/* Comparativa */}
        <section className={CARD}>
          <p className={EYEBROW}>Comparativa</p>
          <h2 className="mt-1 text-base font-medium text-foreground">
            Promedio de uso
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Visitas agrupadas por mes
          </p>

          <div className="mt-5">
            <span className="text-3xl font-medium tracking-tight text-foreground">
              {monthlyAverage.toFixed(2)}
            </span>
            <span className="ml-1 text-xs text-muted-foreground">
              visitas / mes
            </span>
          </div>

          <div className="mt-4 h-26.25">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={months}
                margin={{ top: 8, right: 2, left: -27, bottom: 0 }}
              >
                <YAxis hide domain={[0, "dataMax + 5"]} />

                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: AXIS_TICK, fontSize: 10 }}
                />

                <Bar dataKey="visits" radius={[4, 4, 0, 0]}>
                  {months.map((entry, index) => (
                    <Cell
                      key={`${entry.month}-${index}`}
                      fill={
                        index === months.length - 1 ? PRIMARY : PRIMARY_SOFT
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
            <div className="flex flex-col">
              <span className="text-[11px] text-muted-foreground">
                Periodo actual
              </span>
              <strong className="text-xl font-medium text-foreground">
                {periodComparison.current}
              </strong>
              <span className="text-[11px] text-muted-foreground">visitas</span>
            </div>

            <Variation value={periodComparison.variation} pill />
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
            <div className="flex flex-col">
              <span className="text-[11px] text-muted-foreground">
                Periodo anterior
              </span>
              <strong className="text-xl font-medium text-foreground">
                {periodComparison.previous}
              </strong>
              <span className="text-[11px] text-muted-foreground">visitas</span>
            </div>

            <span className="text-[11px] text-muted-foreground">
              30 días anteriores
            </span>
          </div>
        </section>
      </div>

      {/* Horarios */}
      <section className="overflow-hidden rounded-xl border border-border bg-secondary/30">
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className={EYEBROW}>Patrones de uso</p>
            <h2 className="mt-1 flex items-center gap-2 text-base font-medium text-foreground">
              <Clock3 size={17} className="text-primary" />
              Horarios de mayor actividad
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Distribución de visitas por hora del día (00:00 — 23:00)
            </p>
          </div>

          {peakHour && (
            <span className="inline-flex w-fit items-center rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
              Pico: {peakHour.hour} · {peakHour.value}{" "}
              {peakHour.value === 1 ? "visita" : "visitas"}
            </span>
          )}
        </div>

        <div className="h-55 w-full p-4 sm:h-62.5">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={hourlyData}
              margin={{ top: 12, right: 4, left: -25, bottom: 0 }}
            >
              <defs>
                <linearGradient id="hourGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={PRIMARY} stopOpacity={0.34} />
                  <stop offset="100%" stopColor={PRIMARY} stopOpacity={0.02} />
                </linearGradient>
              </defs>

              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="3 4"
              />

              <XAxis
                dataKey="hour"
                tickLine={false}
                axisLine={false}
                tick={{ fill: AXIS_TICK, fontSize: 9 }}
                interval={1}
              />

              <YAxis hide domain={[0, "dataMax + 2"]} />

              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [value, "Visitas"]}
              />

              <Area
                type="monotone"
                dataKey="value"
                stroke={PRIMARY}
                strokeWidth={2.5}
                fill="url(#hourGradient)"
                dot={false}
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Bottom */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Heatmap */}
        <section className={CARD}>
          <p className={EYEBROW}>Actividad diaria</p>
          <h2 className="mt-1 text-base font-medium text-foreground">
            Uso del sitio web
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Actividad durante los últimos 90 días
          </p>

          <div className="mt-5 grid grid-cols-12 gap-1.5">
            {(logins.countEntriesInLast90Days ?? []).map((day, index) => (
              <span
                key={`${day.date}-${index}`}
                title={`${day.date}: ${day.count || 0} visitas`}
                className={`aspect-square w-full rounded-[3px] transition-opacity hover:opacity-70 ${heatClass(day.count)}`}
              />
            ))}
          </div>

          <div className="mt-4 flex items-center justify-end gap-2 text-[11px] text-muted-foreground">
            <span>Menos</span>
            {HEAT_CLASSES.map((cls) => (
              <span key={cls} className={`h-3 w-3 rounded-xs ${cls}`} />
            ))}
            <span>Más</span>
          </div>

          <div className="mt-5 grid grid-cols-2 divide-x divide-border border-t border-border pt-4">
            <div>
              <p className="text-[11px] text-muted-foreground">
                Total de visitas
              </p>
              <p className="mt-1 text-2xl font-medium tabular-nums text-foreground">
                {totalVisits90Days}
              </p>
            </div>

            <div className="pl-5">
              <p className="text-[11px] text-muted-foreground">Días activos</p>
              <p className="mt-1 text-2xl font-medium tabular-nums text-foreground">
                {activeDays90Days}
              </p>
            </div>
          </div>
        </section>

        {/* Productos */}
        <section className={CARD}>
          <div className="flex items-start gap-3">
            <span className={TILE}>
              <TrendingUp className="size-4" />
            </span>

            <div>
              <h2 className="text-base font-medium text-foreground">
                Productos más visitados
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Rendimiento por producto
              </p>
            </div>
          </div>

          {activeProducts === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
              Sin datos de productos
            </div>
          ) : (
            <>
              {/* Indicadores */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">
                    Visualizaciones
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                    {totalVisits.toLocaleString()}
                  </p>
                </div>

                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">
                    Productos vistos
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                    {activeProducts.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Top 3 */}
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-foreground">
                    Top 3 productos
                  </h3>
                  <span className="text-xs text-muted-foreground">
                    Por visualizaciones
                  </span>
                </div>

                {topThree.map((product, index) => (
                  <div key={product._key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`shrink-0 font-mono text-[11px] ${
                            index === 0
                              ? "text-primary"
                              : "text-muted-foreground"
                          }`}
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>

                        <span className="truncate text-sm text-foreground">
                          {product.name}
                        </span>
                      </div>

                      <span className="shrink-0 text-xs font-medium tabular-nums text-foreground">
                        {product.visits.toLocaleString()}
                      </span>
                    </div>

                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300"
                        style={{
                          width: `${(product.visits / maxVisits) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Dialog completo */}
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    className="mt-5 w-full justify-between"
                  >
                    Ver análisis completo
                    <ArrowUpRight className="size-4" />
                  </Button>
                </DialogTrigger>

                <DialogContent className="flex max-h-[85dvh] flex-col overflow-hidden sm:max-w-xl">
                  <DialogHeader>
                    <DialogTitle>Rendimiento de productos</DialogTitle>
                    <DialogDescription>
                      Análisis detallado de visualizaciones.
                    </DialogDescription>
                  </DialogHeader>

                  {/* Indicadores */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-muted/50 p-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        Visualizaciones
                      </p>
                      <p className="mt-1 text-lg font-semibold tabular-nums">
                        {totalVisits.toLocaleString()}
                      </p>
                    </div>

                    <div className="rounded-lg bg-muted/50 p-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        Productos
                      </p>
                      <p className="mt-1 text-lg font-semibold tabular-nums">
                        {activeProducts}
                      </p>
                    </div>

                    <div className="rounded-lg bg-muted/50 p-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        Promedio
                      </p>
                      <p className="mt-1 text-lg font-semibold tabular-nums">
                        {averageVisits.toFixed(1)}
                      </p>
                    </div>
                  </div>

                  {/* Listado */}
                  <div className="mt-2 flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium">
                        Ranking de productos
                      </h3>
                      <span className="text-xs text-muted-foreground">
                        {activeProducts} productos
                      </span>
                    </div>

                    <ProductRankingList
                      products={normalizedProducts}
                      totalVisits={totalVisits}
                      maxVisits={maxVisits}
                    />
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}
        </section>

        {/* Audiencia */}
        <section className={CARD}>
          <p className={EYEBROW}>Audiencia</p>
          <h2 className="mt-1 text-base font-medium text-foreground">
            Quién te visita
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Dispositivos y canales de adquisición
          </p>

          {/* Dispositivos */}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-border bg-background p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Smartphone size={14} />
                Mobile
              </div>

              <div className="mt-2 flex items-baseline gap-1">
                <strong className="text-xl font-medium text-foreground">
                  {devices.mobile}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {mobilePercentage.toFixed(1)}%
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Monitor size={14} />
                Desktop
              </div>

              <div className="mt-2 flex items-baseline gap-1">
                <strong className="text-xl font-medium text-foreground">
                  {devices.desktop}
                </strong>
                <span className="text-[11px] text-muted-foreground">
                  {desktopPercentage.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* Donut */}
          <div className="mt-5 flex items-center justify-center gap-5">
            <div className="h-32.5 w-32.5">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={channels}
                    innerRadius={43}
                    outerRadius={59}
                    paddingAngle={4}
                    dataKey="value"
                    stroke="none"
                  >
                    {channels.map((channel, index) => (
                      <Cell
                        key={`${channel.name}-${index}`}
                        fill={channel.color}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-col">
              <strong className="text-2xl font-medium tabular-nums text-foreground">
                {totalChannelVisits}
              </strong>
              <span className="max-w-20 text-xs leading-4 text-muted-foreground">
                visitas con canal
              </span>
            </div>
          </div>

          {/* Canales */}
          <div className="mt-4 space-y-2">
            {channels.map((channel, index) => (
              <div
                key={`${channel.name}-${index}`}
                className="flex items-center justify-between text-xs"
              >
                <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: channel.color }}
                  />
                  <span className="truncate">{channel.name}</span>
                </span>

                <strong className="ml-3 font-medium tabular-nums text-foreground">
                  {channel.value}
                </strong>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="flex flex-col gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span className="inline-flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Datos actualizados desde la API
        </span>

        <span>Fuente: API de analítica</span>
      </footer>
    </main>
  );
}

function ProductRankingList({ products, totalVisits, maxVisits }) {
  const [limit, setLimit] = React.useState("10");

  const visibleProducts =
    limit === "all" ? products : products.slice(0, Number(limit));

  return (
    <>
      <div className="flex gap-1 rounded-lg bg-muted p-1">
        {[
          { label: "Top 10", value: "10" },
          { label: "Top 20", value: "20" },
          { label: "Todos", value: "all" },
        ].map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setLimit(option.value)}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              limit === option.value
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {visibleProducts.map((product, index) => {
          const percentage =
            totalVisits > 0 ? (product.visits / totalVisits) * 100 : 0;

          const barWidth =
            maxVisits > 0 ? (product.visits / maxVisits) * 100 : 0;

          return (
            <div key={product._key} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-5 shrink-0 font-mono text-[11px] text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <span className="truncate text-sm text-foreground">
                    {product.name}
                  </span>
                </div>

                <div className="shrink-0 text-right">
                  <span className="text-sm font-medium tabular-nums">
                    {product.visits.toLocaleString()}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {percentage.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${barWidth}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
