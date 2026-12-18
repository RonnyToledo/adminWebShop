"use client";
import React, { useContext, useEffect, useId, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  Eye,
  Grid3X3,
  LayoutGrid,
  Palette,
  PanelTop,
  Rows,
  Sparkles,
  Square,
  SquareStack,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FromData } from "@/components/globalFunction/fromData";
import { cn } from "@/lib/utils";
import PlanGuard from "../Planes/PlanGuard";
import { DirtyStatus, WorkbenchHeader } from "../shared/workbench";
import { ChangesControl, diffFields } from "../shared/changes";
import {
  CARD_CLASS,
  CardHeading,
  SettingRow,
} from "../Configuracion/section-primitives";
import { STORE_SECTION_FIELDS } from "@/lib/store-section-contract";

/* ─── Defaults ──────────────────────────────────────────────── */

const DEFAULT_COLOR = "oklch(27.8% 0.033 256.848)"; // Grafito

const colors = [
  { value: DEFAULT_COLOR, label: "Grafito" },
  { value: "oklch(45.5% 0.188 13.697)", label: "Rojo" },
  { value: "oklch(45.2% 0.211 324.591)", label: "Rosa" },
  { value: "oklch(43.8% 0.218 303.724)", label: "Violeta" },
  { value: "oklch(39.8% 0.195 277.366)", label: "Morado" },
  { value: "oklch(42.4% 0.199 265.638)", label: "Azul oscuro" },
  { value: "oklch(45% 0.085 224.283)", label: "Celeste" },
  { value: "oklch(43.2% 0.095 166.913)", label: "Verde" },
  { value: "oklch(47.6% 0.114 61.907)", label: "Ámbar" },
  { value: "oklch(44.4% 0.177 26.899)", label: "Naranja" },
];

const DEFAULT_STORE = {
  grid: true,
  square: false,
  horizontal: false,
  minimalista: false,
  color_automatic: false,
  color: DEFAULT_COLOR,
  catalog_layout: "classic",
  view_news: true,
};

const colorLabel = (value) =>
  colors.find((c) => c.value === (value || DEFAULT_COLOR))?.label ?? "—";

/* Campos que se comparan para "Revisar cambios". */
const CHANGE_FIELDS = [
  { key: "color_automatic", label: "Color automático" },
  { key: "color", label: "Color principal", format: colorLabel },
  {
    key: "catalog_layout",
    label: "Diseño de catálogo",
    format: (v) => (v === "masonry" ? "Mosaico" : "Clásico"),
  },
  {
    key: "minimalista",
    label: "Estilo de tarjeta",
    format: (v) => (v ? "Minimalista" : "Detallado"),
  },
  {
    key: "view_news",
    label: "Novedades",
    format: (v) => (v ? "Visible" : "Oculta"),
  },
  {
    key: "category_hidden",
    label: "Barra de categorías",
    format: (v) => (v ? "Al desplazar" : "Siempre visible"),
  },
];

/* La API devuelve snake_case; el componente trabaja con estas claves.
   El servidor es la fuente de verdad: se prefiere snake_case. */
function normalizeStore(raw = {}) {
  const pick = (camel, snake) => raw[snake] ?? raw[camel];
  const mapped = {
    catalog_layout: pick("catalog_layout", "catalog_layout"),
    minimalista: pick("minimalista", "minimalist"),
    view_news: pick("view_news", "show_news"),
    category_hidden: pick("category_hidden", "hide_category_bar"),
    color_automatic: pick("color_automatic", "color_automatic"),
  };
  const clean = Object.fromEntries(
    Object.entries(mapped).filter(([, v]) => v !== undefined && v !== null),
  );
  return { ...DEFAULT_STORE, ...raw, ...clean };
}

/* ─── OptionCards: selección única con RadioGroup de shadcn ─────
   Teclado (flechas), foco y lector de pantalla vienen de Radix.
   El estado visual sale de `value`, no de variantes CSS. */

function OptionCards({ legend, value, onChange, options }) {
  const groupId = useId();
  return (
    <RadioGroup
      value={value}
      onValueChange={onChange}
      aria-label={legend}
      className="grid gap-2 sm:grid-cols-2"
    >
      {options.map(({ value: optionValue, label, sublabel, icon: Icon }) => {
        const selected = value === optionValue;
        return (
          <Label
            key={optionValue}
            htmlFor={`${groupId}-${optionValue}`}
            className={cn(
              "relative flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 font-normal transition-colors",
              selected
                ? "border-primary bg-primary/5 ring-1 ring-primary"
                : "border-border hover:bg-secondary/50",
              "has-focus-visible:ring-2 has-focus-visible:ring-ring",
            )}
          >
            <RadioGroupItem
              id={`${groupId}-${optionValue}`}
              value={optionValue}
              className="sr-only"
            />
            {Icon && (
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                  selected
                    ? "bg-primary/15 text-primary"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-sm font-medium leading-none">
                {label}
              </span>
              {sublabel && (
                <span className="mt-1 block text-xs leading-snug text-muted-foreground">
                  {sublabel}
                </span>
              )}
            </span>
            {selected && (
              <Check
                className="ml-auto size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
            )}
          </Label>
        );
      })}
    </RadioGroup>
  );
}

/* ─── Componente principal ─────────────────────────────────── */

export default function Theme({ ThemeContext, initialData }) {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("Theme must be used within ThemeProvider");
  const { webshop, setWebshop } = context;

  const [store, setStore] = useState(() => normalizeStore(webshop.store));
  const [previewOpen, setPreviewOpen] = useState(false);

  // Mete en el contexto la tienda completa que llega del servidor.
  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  // Re-sincroniza el estado local cuando cambia la tienda guardada.
  useEffect(() => {
    setStore(normalizeStore(webshop.store));
  }, [webshop.store]);

  // Estado guardado: sirve para contar, revisar y descartar cambios.
  const baseline = useMemo(
    () => normalizeStore(webshop.store),
    [webshop.store],
  );
  const changes = useMemo(
    () => diffFields(baseline, store, CHANGE_FIELDS),
    [baseline, store],
  );

  const update = (patch) => setStore((prev) => ({ ...prev, ...patch }));

  const auto = !!store?.color_automatic;
  const effectiveColor = store?.color || DEFAULT_COLOR;
  const layout = store?.catalog_layout === "masonry" ? "masonry" : "classic";
  const cardStyle = store?.minimalista ? "minimal" : "detailed";
  // category_hidden = la barra NO está fija: aparece al desplazar.
  const categoryBar = store?.category_hidden ? "onScroll" : "always";
  const config_mode = store?.order_config?.mode ? "quick" : "detailed";

  return (
    <PlanGuard feature="theme">
      <main className="container mx-auto my-6 space-y-6 px-4 sm:px-6 lg:px-8">
        <FromData
          section="theme"
          fields={STORE_SECTION_FIELDS.theme}
          store={store}
          baseline={baseline}
          setStore={setStore}
          ThemeContext={ThemeContext}
        >
          <WorkbenchHeader
            eyebrow="Tienda"
            title="Apariencia"
            description="Personaliza cómo ve tu tienda un cliente."
            actions={
              changes.length > 0 ? (
                <ChangesControl
                  changes={changes}
                  onDiscard={() => setStore(baseline)}
                />
              ) : (
                <DirtyStatus dirty={false} />
              )
            }
          />

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Vista previa en móvil: plegable, arriba de los controles. */}
            <div className="lg:hidden">
              <Button
                type="button"
                variant="outline"
                aria-expanded={previewOpen}
                aria-controls="theme-preview-mobile"
                onClick={() => setPreviewOpen((open) => !open)}
                className="h-11 w-full justify-between rounded-xl px-4 font-medium"
              >
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-3 rounded-full transition-colors duration-300 motion-reduce:transition-none"
                    style={{ backgroundColor: effectiveColor }}
                  />
                  Vista previa
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
                    previewOpen && "rotate-180",
                  )}
                />
              </Button>
              <div
                id="theme-preview-mobile"
                hidden={!previewOpen}
                className="mt-3"
              >
                <ThemePreview
                  color={effectiveColor}
                  layout={layout}
                  minimalista={!!store?.minimalista}
                  viewNews={!!store?.view_news}
                  categoryHidden={!!store?.category_hidden}
                />
              </div>
            </div>

            {/* Controles */}
            <div className="min-w-0 space-y-4 lg:col-span-2">
              <Card className={CARD_CLASS}>
                <CardHeading
                  icon={Palette}
                  title="Color principal"
                  description="Botones, badges y acentos de tu tienda"
                />
                <CardContent className="space-y-4">
                  <SettingRow
                    htmlFor="switch-color_automatic"
                    label="Detectar automáticamente"
                    description="Usamos el color dominante de las fotos de tus productos."
                    control={
                      <Switch
                        id="switch-color_automatic"
                        checked={auto}
                        onCheckedChange={(v) => update({ color_automatic: v })}
                      />
                    }
                  />
                  <RadioGroup
                    value={effectiveColor}
                    onValueChange={(v) => update({ color: v })}
                    disabled={auto}
                    aria-label="Color principal"
                    className={cn(
                      "grid grid-cols-5 gap-x-2 gap-y-4 transition-opacity duration-200 sm:grid-cols-10",
                      auto && "opacity-40",
                    )}
                  >
                    {colors.map((c) => (
                      <Label
                        key={c.value}
                        htmlFor={`color-${c.label}`}
                        className={cn(
                          "flex flex-col items-center gap-1.5 font-normal",
                          auto ? "cursor-not-allowed" : "cursor-pointer",
                        )}
                      >
                        <RadioGroupItem
                          id={`color-${c.label}`}
                          value={c.value}
                          aria-label={c.label}
                          style={{ backgroundColor: c.value }}
                          className="size-9 rounded-full border-0 shadow-none ring-offset-2 ring-offset-card transition duration-200 hover:scale-105 data-[state=checked]:scale-105 data-[state=checked]:ring-2 data-[state=checked]:ring-foreground motion-reduce:transition-none [&_svg]:hidden"
                        />
                        <span className="text-center text-[11px] leading-tight text-muted-foreground">
                          {c.label}
                        </span>
                      </Label>
                    ))}
                  </RadioGroup>
                </CardContent>
              </Card>

              <Card className={CARD_CLASS}>
                <CardHeading
                  icon={LayoutGrid}
                  title="Catálogo"
                  description="Cómo se organizan y se ven los productos"
                />
                <CardContent className="space-y-5">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Diseño
                    </p>
                    <OptionCards
                      legend="Diseño de catálogo"
                      value={layout}
                      onChange={(v) => update({ catalog_layout: v })}
                      options={[
                        {
                          value: "classic",
                          label: "Clásico",
                          sublabel: "Agrupado por categoría",
                          icon: Rows,
                        },
                        {
                          value: "masonry",
                          label: "Mosaico",
                          sublabel: "Grid continuo, sin cortes",
                          icon: Grid3X3,
                        },
                      ]}
                    />
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Tarjeta de producto
                    </p>
                    <OptionCards
                      legend="Estilo de tarjeta"
                      value={cardStyle}
                      onChange={(v) => update({ minimalista: v === "minimal" })}
                      options={[
                        {
                          value: "detailed",
                          label: "Detallado",
                          sublabel: "Precio, botón y descripción",
                          icon: SquareStack,
                        },
                        {
                          value: "minimal",
                          label: "Minimalista",
                          sublabel: "Solo nombre y precio",
                          icon: Square,
                        },
                      ]}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className={CARD_CLASS}>
                <CardHeading
                  icon={Eye}
                  title="Secciones"
                  description="Qué bloques aparecen en el inicio de tu tienda"
                />
                <CardContent className="space-y-4">
                  <SettingRow
                    htmlFor="switch-view_news"
                    label="Novedades"
                    description="Carrusel de marcas o categorías destacadas, debajo del banner de bienvenida."
                    control={
                      <Switch
                        id="switch-view_news"
                        checked={!!store?.view_news}
                        onCheckedChange={(v) => update({ view_news: v })}
                      />
                    }
                  />
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Barra de categorías
                    </p>
                    <OptionCards
                      legend="Barra de categorías"
                      value={categoryBar}
                      onChange={(v) =>
                        update({ category_hidden: v === "onScroll" })
                      }
                      options={[
                        {
                          value: "always",
                          label: "Siempre visible",
                          sublabel: "La barra no se oculta",
                          icon: PanelTop,
                        },
                        {
                          value: "onScroll",
                          label: "Al desplazar",
                          sublabel:
                            "Aparece al hacer scroll sobre los productos",
                          icon: Sparkles,
                        },
                      ]}
                    />
                  </div>
                </CardContent>
              </Card>
              <Card className={CARD_CLASS}>
                <CardHeading
                  icon={Eye}
                  title="Carrito"
                  description="Configuracion extra del carrito"
                />
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Interaccion del carrito
                    </p>
                    <OptionCards
                      legend="Barra de categorías"
                      value={config_mode}
                      onChange={(v) =>
                        update({ order_config: { ...order_config, mode: v } })
                      }
                      options={[
                        {
                          value: "quick",
                          label: "Compra rapida",
                          sublabel:
                            "EL usuario solo tiene q verificar el estado del pedido antes de enviar",
                          icon: PanelTop,
                        },
                        {
                          value: "detailed",
                          label: "Detallado",
                          sublabel:
                            "Se le pide al cliente informacion acerca del pedido y delivery",
                          icon: Sparkles,
                        },
                      ]}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Vista previa en escritorio: columna fija. */}
            <aside
              className="hidden lg:col-span-1 lg:block"
              aria-label="Vista previa de la tienda"
            >
              <div className="lg:sticky lg:top-8">
                <ThemePreview
                  color={effectiveColor}
                  layout={layout}
                  minimalista={!!store?.minimalista}
                  viewNews={!!store?.view_news}
                  categoryHidden={!!store?.category_hidden}
                />
              </div>
            </aside>
          </div>
        </FromData>
      </main>
    </PlanGuard>
  );
}

/* ─── Vista previa ──────────────────────────────────────────── */

function ThemePreview({
  color,
  layout,
  minimalista,
  viewNews,
  categoryHidden,
}) {
  return (
    <Card className={CARD_CLASS}>
      <CardHeading
        icon={Eye}
        title="Vista previa"
        description="Así verán tu tienda los clientes"
      />
      <CardContent className="space-y-4" aria-hidden="true">
        <div
          className="h-14 w-full rounded-lg opacity-20 transition-colors duration-300 motion-reduce:transition-none"
          style={{ backgroundColor: color }}
        />
        {viewNews && (
          <div className="animate-in fade-in space-y-1.5 duration-300">
            <div className="flex items-center gap-1.5">
              <Sparkles className="size-3" style={{ color }} />
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Novedades
              </span>
            </div>
            <div className="flex gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="size-9 shrink-0 rounded-full" />
              ))}
            </div>
          </div>
        )}
        {categoryHidden && (
          <div className="animate-in fade-in space-y-1.5 border-b p-1 duration-300">
            <div className="flex gap-2 overflow-hidden">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-16 shrink-0 rounded-lg" />
              ))}
            </div>
          </div>
        )}
        {layout === "masonry" ? (
          <MasonryPreview color={color} minimalista={minimalista} />
        ) : (
          <ClassicPreview color={color} minimalista={minimalista} />
        )}
      </CardContent>
    </Card>
  );
}

function ClassicPreview({ color, minimalista }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="grid grid-cols-1 gap-2 rounded-lg border bg-background p-2"
        >
          <Skeleton className="aspect-4/3 w-full rounded-md" />
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-2.5 w-2/3 rounded" />
            {!minimalista && (
              <>
                <Skeleton className="h-2.5 w-1/2 rounded" />
                <div className="flex items-center justify-between pt-1">
                  <Skeleton className="h-3 w-1/3 rounded" />
                  <div
                    className="h-4 w-6 rounded"
                    style={{ backgroundColor: color, opacity: 0.7 }}
                  />
                </div>
              </>
            )}
            {minimalista && (
              <div
                className="mt-1 h-3 w-1/3 rounded"
                style={{ backgroundColor: color, opacity: 0.5 }}
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function MasonryPreview({ color, minimalista }) {
  // Alturas variadas para simular el desbalance natural del masonry.
  const heights = [
    "aspect-[3/4]",
    "aspect-square",
    "aspect-[4/5]",
    "aspect-[3/4]",
  ];
  return (
    <div className="flex gap-2">
      {[0, 1].map((col) => (
        <div key={col} className="flex flex-1 flex-col gap-2">
          {[col, col + 2].map((i) => (
            <div
              key={i}
              className="relative overflow-hidden rounded-lg border bg-background"
            >
              <Skeleton className={cn("w-full", heights[i])} />
              <div className="absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-black/60 to-transparent" />
              <span className="absolute bottom-1 right-1 rounded-full bg-black/40 px-1.5 py-0.5 text-[8px] text-white/90">
                Categoría
              </span>
              {!minimalista && (
                <div className="space-y-1 p-1.5">
                  <Skeleton className="h-2 w-full rounded" />
                  <div
                    className="h-2 w-1/3 rounded"
                    style={{ backgroundColor: color, opacity: 0.5 }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
