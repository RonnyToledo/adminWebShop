"use client";
import React, { useContext, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { ThemeContext } from "@/context/useContext";
import { OnboardingProgress } from "./dashborad/onboarding-progress";
import {
  Package,
  Store,
  CreditCard,
  ClipboardCheck,
  Globe,
  Link2,
  ShoppingCart,
  Users,
  TrendingUp,
  Plus,
} from "lucide-react";
import {
  getDisplayPrice,
  getTotalStock,
  isMultiVariant,
} from "@/utils/variants";
import { calcularGranosClientes } from "@/utils/granos";
import { GranosClientesCard } from "./GranosClientesCard";
import { storefrontUrl } from "@/lib/storefront";
import { BannerApp } from "@/utils/image";
import { toast } from "sonner";
import { getStoreDayRange } from "@/lib/time";
import { getEstadoAhora } from "@/types/horario";
// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatAmount(n, currency) {
  if (n == null || n === "") return "—";
  const amount = Number(n);
  if (!Number.isFinite(amount)) return "—";
  return amount.toLocaleString("es-CU") + " " + currency;
}

function getCurrencyName(currencyId, currencies, fallback) {
  return (
    currencies?.find((currency) => String(currency.id) === String(currencyId))
      ?.nombre ?? fallback
  );
}

function timeAgo(dateStr, timeZone = "America/Havana", now = new Date()) {
  const date = new Date(dateStr);
  const timestamp = date.getTime();
  if (!Number.isFinite(timestamp)) return "Fecha no disponible";
  const diff = (now.getTime() - timestamp) / 1000;
  if (diff < 3600) return `Hace ${Math.max(1, Math.round(diff / 60))} min`;
  if (diff < 86400) return `Hace ${Math.round(diff / 3600)} horas`;

  const dayKey = (value) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone,
    }).formatToParts(value);
    const part = (type) =>
      parts.find((item) => item.type === type)?.value ?? "0";
    return Date.UTC(
      Number(part("year")),
      Number(part("month")) - 1,
      Number(part("day")),
    );
  };
  const days = Math.round((dayKey(now) - dayKey(date)) / 86_400_000);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  return date.toLocaleDateString("es-CU", {
    day: "2-digit",
    month: "short",
    timeZone,
  });
}

function buildOnboardingSteps(store, products) {
  return [
    {
      id: "1",
      title: "Agregar productos",
      completed: products.length > 0,
      href: "/catalog/products/new",
    },
    {
      id: "2",
      title: "Configurar tienda",
      completed: !!(store.banner && store.name && store.history),
      href: "/settings/general",
    },
    {
      id: "3",
      title: "Configurar pagos",
      completed: store.monedas?.length > 0,
      href: "/settings/payments",
    },
    {
      id: "4",
      title: store.active ? "Tienda publicada" : "Publicación pendiente",
      completed: store.active === true,
    },
  ];
}

function buildToday(
  events,
  monedaDefault,
  timeZone = "America/Havana",
  now = new Date(),
) {
  const range = getStoreDayRange(now, timeZone);
  if (!range)
    return { pedidosHoy: 0, ingresosHoy: formatAmount(0, monedaDefault) };

  const todays = events.filter((event) => {
    if (event?.events !== "compra" || !event.created_at) return false;
    const createdAt = new Date(event.created_at).getTime();
    return (
      Number.isFinite(createdAt) &&
      createdAt >= range.start.getTime() &&
      createdAt < range.end.getTime()
    );
  });

  const ingresosPorMoneda = todays.reduce((totals, event) => {
    const currency = event.desc?.moneda || monedaDefault;
    totals.set(
      currency,
      (totals.get(currency) ?? 0) + Number(event.desc?.total ?? 0),
    );
    return totals;
  }, new Map());

  const pedidosHoy = todays.length;
  const ingresosHoy = ingresosPorMoneda.size
    ? [...ingresosPorMoneda.entries()]
        .map(([currency, total]) => formatAmount(total, currency))
        .join(" · ")
    : formatAmount(0, monedaDefault);

  return { pedidosHoy, ingresosHoy };
}

function buildRecentActivity(
  products,
  events,
  currencies,
  monedaDefault,
  timeZone = "America/Havana",
  now = new Date(),
) {
  const latestProducts = [...products]
    .sort((a, b) => new Date(b.modified) - new Date(a.modified))
    .slice(0, 2)
    .map((p) => ({
      icon: Package,
      title: `${p.title} agregado`,
      time: timeAgo(p.modified, timeZone, now),
      // Precio desde variantes
      price: formatAmount(
        getDisplayPrice(p),
        getCurrencyName(p.default_moneda, currencies, monedaDefault),
      ),
    }));

  const latestOrders = [...events]
    .filter((e) => e.events === "compra")
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 2)
    .map((e) => ({
      icon: ShoppingCart,
      title: `Nuevo pedido · ${e.nombre}`,
      time: timeAgo(e.created_at, timeZone, now),
      price: formatAmount(e.desc?.total, e.desc?.moneda || monedaDefault),
    }));

  return [...latestOrders, ...latestProducts].slice(0, 4);
}

// ─── DashboardHome ────────────────────────────────────────────────────────────

export default function DashboardHome({ initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const serverNowMs = Date.parse(webshop?.server_now ?? "");
  const now = useMemo(
    () => new Date(Number.isFinite(serverNowMs) ? serverNowMs : Date.now()),
    [serverNowMs],
  );

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);
  const store = useMemo(() => webshop?.store ?? {}, [webshop?.store]);
  const products = useMemo(() => webshop?.products ?? [], [webshop?.products]);
  const events = useMemo(() => webshop?.events ?? [], [webshop?.events]);
  const code = useMemo(() => webshop?.code ?? [], [webshop?.code]);

  const MonedaDefault =
    webshop?.store?.monedas?.find((m) => m.defecto)?.nombre ||
    webshop?.store?.monedas?.[0]?.nombre ||
    "CUP";

  // ── Métricas ──────────────────────────────────────────────────────────────

  const totalProductos = products.length;
  const compras = events.filter((event) => event.events === "compra");
  const totalPedidos = compras.length;
  const ingresosPorMoneda = compras.reduce((totals, event) => {
    const currency = event.desc?.moneda || MonedaDefault;
    totals.set(
      currency,
      (totals.get(currency) ?? 0) + Number(event.desc?.total ?? 0),
    );
    return totals;
  }, new Map());
  const totalIngresos = ingresosPorMoneda.size
    ? [...ingresosPorMoneda]
        .map(([currency, total]) => formatAmount(total, currency))
        .join(" · ")
    : formatAmount(0, MonedaDefault);

  // Productos con stock (usando helper de variantes)
  const productosConStock = products.filter((p) => getTotalStock(p) > 0).length;
  const productosMulti = products.filter((p) => isMultiVariant(p)).length;

  const clientesUnicos = new Set(
    compras
      .filter((event) => event.phonenumber)
      .map((event) => String(event.phonenumber)),
  ).size;

  const topCode = [...code].sort((a, b) => b.visitas - a.visitas)[0];

  const newestProduct = useMemo(
    () =>
      [...products].sort(
        (a, b) => new Date(b.modified) - new Date(a.modified),
      )[0],
    [products],
  );

  const onboardingSteps = useMemo(
    () => buildOnboardingSteps(store, products),
    [store, products],
  );

  const recentActivity = useMemo(
    () =>
      buildRecentActivity(
        products,
        events,
        store.monedas,
        MonedaDefault,
        store.timezone_name || "America/Havana",
        now,
      ),
    [products, events, store.monedas, MonedaDefault, store.timezone_name, now],
  );

  const today = useMemo(
    () =>
      buildToday(
        events,
        MonedaDefault,
        store.timezone_name || "America/Havana",
        now,
      ),
    [events, MonedaDefault, store.timezone_name, now],
  );
  const clientesGranos = useMemo(
    () => calcularGranosClientes(events),
    [events],
  );

  const storeUrl = storefrontUrl(store.sitioweb);
  const newestProductCurrency = newestProduct
    ? getCurrencyName(
        newestProduct.default_moneda,
        store.monedas,
        MonedaDefault,
      )
    : MonedaDefault;
  const newestProductImage = newestProduct?.product_variants?.find(
    (variant) => variant.image,
  )?.image;

  const metrics = [
    { label: "Productos", value: totalProductos, icon: Package },
    { label: "Pedidos", value: totalPedidos, icon: ShoppingCart },
    { label: "Clientes", value: clientesUnicos || "—", icon: Users },
    { label: "Ingresos", value: totalIngresos, icon: TrendingUp },
  ];

  const quickActions = [
    { label: "Pedidos", href: "/sales/orders", icon: ShoppingCart },
    { label: "Productos", href: "/catalog/products", icon: ClipboardCheck },
    { label: "Agregar producto", href: "/catalog/products/new", icon: Plus },
    { label: "Pagos", href: "/settings/payments", icon: CreditCard },
  ];

  return (
    <div className="w-full bg-background">
      <main className="mx-auto w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* ── Cabecera: una sola acción principal ─────────────────────── */}
        <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-[28px]">
                {store.name ?? "Mi tienda"}
              </h1>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  store.active
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {store.active ? "Publicada" : "Borrador"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {store.tipo ?? "Tienda online"} · {MonedaDefault}
            </p>
          </div>
          {storeUrl ? (
            <a
              href={storeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Ver tienda
              <Globe className="size-4" aria-hidden="true" />
            </a>
          ) : (
            <Link
              href="/settings/general"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Publica tu tienda
              <Store className="size-4" aria-hidden="true" />
            </Link>
          )}
        </header>

        {/* ── Accesos rápidos como barra, no como tarjetas ────────────── */}
        <nav aria-label="Accesos rápidos" className="flex flex-wrap gap-2">
          {quickActions.map(({ label, href, icon: Icon }) => (
            <Link
              key={label}
              href={href}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/60"
            >
              <Icon className="size-4 text-primary" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>

        {/* ── Tira de métricas: una superficie, no cuatro tarjetas ────── */}
        <section
          aria-label="Resumen de la tienda"
          className="grid grid-cols-2 divide-x divide-y divide-border rounded-xl border border-border bg-card lg:grid-cols-4 lg:divide-y-0"
        >
          {metrics.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="flex min-w-0 items-center gap-3 px-4 py-4 sm:px-5"
            >
              <Icon
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                  {label}
                </p>
                <p
                  className="mt-0.5 wrap-break-word text-lg font-semibold tabular-nums leading-tight text-foreground"
                  title={String(value)}
                >
                  {value}
                </p>
              </div>
            </div>
          ))}
        </section>

        {/* ── Hoy: prioridad del día, una sola acción ─────────────────── */}
        <section
          className={`flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between ${
            today.pedidosHoy > 0
              ? "border-primary/30 bg-primary/5"
              : "border-border bg-secondary/40"
          }`}
        >
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">
              {today.pedidosHoy > 0
                ? "Atiende tus pedidos de hoy"
                : "Día tranquilo hasta ahora"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {today.pedidosHoy} {today.pedidosHoy === 1 ? "pedido" : "pedidos"}{" "}
              · ingresos del día{" "}
              <span className="tabular-nums">{today.ingresosHoy}</span>
            </p>
          </div>
          <Link
            href="/sales/orders"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Revisar pedidos
            <span aria-hidden="true">→</span>
          </Link>
        </section>

        {/* ── Área de trabajo: actividad manda, tienda acompaña ───────── */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <section className="space-y-6 xl:col-span-8">
            {/* Libro de actividad */}
            <div className="rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
                <h2 className="text-sm font-semibold text-foreground">
                  Actividad reciente
                </h2>
                <Link
                  href="/sales/orders"
                  className="inline-flex min-h-11 items-center text-xs text-primary hover:underline"
                >
                  Ver pedidos
                </Link>
              </div>
              {recentActivity.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm font-medium text-foreground">
                    Todavía no hay actividad
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                    Cuando entregues un pedido o agregues un producto, aparecerá
                    aquí.
                  </p>
                  <Link
                    href="/catalog/products/new"
                    className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Agregar producto
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {recentActivity.map((item, index) => (
                    <li
                      key={index}
                      className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-secondary/40"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                        <item.icon
                          className="size-4 text-primary"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {item.title}
                        </span>
                        <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                          {item.time}
                        </span>
                      </span>
                      {item.price && (
                        <span className="shrink-0 text-sm font-medium tabular-nums text-foreground">
                          {item.price}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {topCode && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      Código promo activo
                    </p>
                    <p className="font-mono text-sm font-medium text-foreground">
                      {topCode.code}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Usos</p>
                    <p className="text-sm font-semibold tabular-nums text-foreground">
                      {topCode.visitas}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Catálogo e identidad: una superficie, dos grupos */}
            <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="flex min-w-0 items-center gap-3 p-5">
                {newestProductImage ? (
                  <Image
                    src={newestProductImage}
                    alt={newestProduct?.title ?? ""}
                    width={48}
                    height={48}
                    className="size-12 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Package
                      className="size-5 text-primary"
                      aria-hidden="true"
                    />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">
                    Último producto
                  </p>
                  <p className="truncate text-sm font-semibold text-foreground">
                    {newestProduct?.title ?? "Producto agregado"}
                  </p>
                  {newestProduct && (
                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                      {formatAmount(
                        getDisplayPrice(newestProduct),
                        newestProductCurrency,
                      )}
                    </p>
                  )}
                  <Link
                    href="/catalog/products/new"
                    className="mt-1 inline-flex min-h-8 items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Agregar otro
                    <Plus className="size-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
              <div className="flex min-w-0 items-start gap-3 p-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={store.banner || BannerApp}
                  alt=""
                  className="size-12 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">Tu tienda</p>
                  <p className="truncate text-sm font-semibold text-foreground">
                    Edita tu tienda
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                    {store.history ||
                      "Personaliza la portada, el logo, el nombre y la descripción."}
                  </p>
                  <Link
                    href="/settings/general"
                    className="mt-1 inline-flex min-h-8 items-center text-xs text-primary hover:underline"
                  >
                    Editar →
                  </Link>
                </div>
              </div>
            </div>
          </section>

          <aside className="space-y-6 xl:col-span-4">
            <OnboardingProgress steps={onboardingSteps} />

            {/* Estado de la tienda: una superficie con secciones */}
            <div className="rounded-xl border border-border bg-card">
              <div className="border-b border-border px-5 py-4">
                <h2 className="text-sm font-semibold text-foreground">
                  Enlace de tu tienda
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Compártelo con tus clientes
                </p>
              </div>
              <div className="space-y-4 px-5 py-4">
                <div className="flex items-center gap-2 rounded-lg bg-muted/60 p-2.5">
                  <Link2
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {storeUrl ? (
                    <a
                      href={storeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-w-0 flex-1 truncate text-xs text-primary hover:underline"
                    >
                      {storeUrl}
                    </a>
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                      Sin enlace público
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!storeUrl}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(storeUrl);
                        toast.success("Enlace copiado");
                      } catch (error) {
                        toast.error("No se pudo copiar el enlace", {
                          description:
                            error?.message ??
                            "Copia la dirección de la tienda manualmente.",
                        });
                      }
                    }}
                    aria-label="Copiar enlace de la tienda"
                    className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Copiar
                  </button>
                </div>

                <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    <span className="font-medium tabular-nums text-foreground">
                      {productosConStock}
                    </span>{" "}
                    con stock
                  </span>
                  {productosMulti > 0 && (
                    <span>
                      <span className="font-medium tabular-nums text-foreground">
                        {productosMulti}
                      </span>{" "}
                      con variantes
                    </span>
                  )}
                </p>

                {store.horarios?.length > 0 &&
                  (() => {
                    const estado = getEstadoAhora(store.horarios, {
                      timeZone: store?.timezone_name || "America/Havana",
                      now,
                    });
                    return (
                      <p className="text-xs text-muted-foreground">
                        Hoy:{" "}
                        <span
                          className={
                            estado.abierto
                              ? "font-medium text-primary"
                              : "font-medium text-destructive"
                          }
                        >
                          {estado.label}
                        </span>
                      </p>
                    );
                  })()}

                {store.envios?.length > 0 && (
                  <details className="border-t border-border pt-3">
                    <summary className="cursor-pointer text-xs font-medium text-foreground">
                      Zonas de envío
                    </summary>
                    <div className="mt-3 space-y-2">
                      {store.envios.map(({ lugar, precio }) => (
                        <div
                          key={lugar}
                          className="flex justify-between gap-3 text-xs"
                        >
                          <span className="min-w-0 truncate text-muted-foreground">
                            {lugar}
                          </span>
                          <span className="shrink-0 font-medium tabular-nums text-foreground">
                            {formatAmount(precio, MonedaDefault)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            </div>

            {clientesGranos.length > 0 && (
              <details className="rounded-xl border border-border bg-card">
                <summary className="cursor-pointer px-5 py-4 text-sm font-semibold text-foreground">
                  Clientes fieles
                </summary>
                <div className="border-t border-border">
                  <GranosClientesCard clientes={clientesGranos} embedded />
                </div>
              </details>
            )}

            <p className="text-xs text-muted-foreground">
              {store.email ? (
                <a
                  href={`mailto:${store.email}`}
                  className="inline-flex min-h-8 items-center text-primary hover:underline"
                >
                  Contactar soporte · {store.email}
                </a>
              ) : (
                <Link
                  href="/help/guide"
                  className="inline-flex min-h-8 items-center text-primary hover:underline"
                >
                  Abrir guía del panel
                </Link>
              )}
            </p>
          </aside>
        </div>
      </main>
    </div>
  );
}
