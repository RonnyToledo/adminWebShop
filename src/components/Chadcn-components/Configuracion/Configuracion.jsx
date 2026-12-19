"use client";
import React from "react";
import Link from "next/link";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useContext, useMemo } from "react";
import ConfirmationOut from "@/components/globalFunction/confirmationOut";
import { InputStore, SwitchStore } from "./Input-Store";
import {
  Phone,
  Mail,
  Loader2,
  BadgeCheck,
  Sparkles,
  Trash2,
  Store,
  Clock,
  Coins,
  Settings2,
  Truck,
  CalendarDays,
  Share2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DirtyStatus,
  WorkbenchHeader,
  WorkbenchMetrics,
} from "../shared/workbench";
import { ChangesControl, diffFields } from "../shared/changes";
import {
  CARD_CLASS,
  CardHeading,
  SectionHeading,
  SectionNav,
  SettingRow,
} from "./section-primitives";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Card, CardContent } from "@/components/ui/card";
import { FromData } from "@/components/globalFunction/fromData";
import ProfileHeader from "./profile-header";
import WeeklySchedule from "./WeeklySchedule";
import { Textarea } from "@/components/ui/textarea";
import ConfiguracionState from "./configuracionState";
import TransferOwnership from "./TransferOwnership";
import { toast } from "sonner";
import axios from "axios";
import { buildImprovementPrompt } from "./TextIAModel";
import { usePlan } from "@/hooks/usePlan";
import { VscSymbolProperty } from "react-icons/vsc";
import { IoIosCheckmarkCircle, IoIosWarning } from "react-icons/io";
import { MdContacts } from "react-icons/md";
import { serializeForComparison } from "@/utils/hasChanges";
import { STORE_SECTION_FIELDS } from "@/lib/store-section-contract";

export default function Configuracion({
  ThemeContext,
  country,
  initialData,
  // Ruta de la página "Redes y contacto" (si se indica, se muestra el enlace).
  redesHref,
  view = "all",
}) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const [newAgregados] = useState({ moneda: "", valor: 0 });
  const [store, setStore] = useState({
    comentario: [],
    categoria: [],
    monedas: [],
    horarios: [],
    envios: [],
    accept_orders_when_closed: true,
    ...(initialData?.store ?? {}),
  });
  const baselineStore = useMemo(
    () => ({
      comentario: [],
      categoria: [],
      monedas: [],
      horarios: [],
      envios: [],
      accept_orders_when_closed: true,
      ...(initialData?.store ?? {}),
    }),
    [initialData?.store],
  );
  const { config } = usePlan();
  const viewConfig = {
    general: {
      section: "general",
      title: "Identidad de la tienda",
      description: "Nombre, presentación y recursos visuales de tu negocio.",
    },
    business: {
      section: "business",
      title: "Datos del negocio",
      description: "Ubicación, contacto y modalidades de atención.",
    },
    schedule: {
      section: "schedule",
      title: "Horarios de atención",
      description: "Define los días y turnos en los que recibes pedidos.",
    },
    payments: {
      section: "payments",
      title: "Pagos y monedas",
      description: "Administra las monedas y sus tasas de conversión.",
    },
  };
  const activeView = viewConfig[view] ? view : "all";
  const sectionKey = viewConfig[activeView]?.section ?? "configuration";
  const sectionFields =
    STORE_SECTION_FIELDS[sectionKey] ?? STORE_SECTION_FIELDS.configuration;

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  useEffect(() => {
    if (!webshop?.store) return;
    setStore((previous) => {
      // La revalidación de contexto nunca pisa una edición local pendiente.
      if (hasPendingChanges(baselineStore, previous, sectionFields))
        return previous;
      return {
        ...previous,
        ...webshop.store,
        monedas: Array.isArray(webshop.store.monedas)
          ? webshop.store.monedas
          : [],
      };
    });
  }, [webshop?.store, baselineStore, sectionFields]);

  const selectedIdStr = useMemo(
    () =>
      String(
        store?.monedas?.find((m) => m.defecto)?.id ??
          store?.monedas?.[0]?.id ??
          "",
      ),
    [store?.monedas],
  );

  const [localNew, setLocalNew] = useState({
    nombre: newAgregados?.moneda ?? "",
    valor: String(newAgregados?.valor ?? ""),
  });

  function setDefaultById(id) {
    const updated = (store?.monedas || []).map((m) => ({
      ...m,
      defecto: m.id === id,
    }));
    console.log("setDefaultById");
    setStore({ ...(store ?? {}), monedas: updated });
  }

  function updateValor(id, raw) {
    const valor = Number(raw) || 0;
    const updated = (store?.monedas || []).map((m) =>
      m.id === id ? { ...m, valor } : m,
    );
    setStore({ ...(store ?? {}), monedas: updated });
    console.log("updateValor");
  }

  function deleteMoneda(id) {
    const filtered = (store?.monedas || []).filter((m) => m.id !== id);
    if ((store?.monedas || []).find((m) => m.id == id)?.defecto) {
      toast.error("Error al eliminar moneda", {
        description: "No puedes eliminar la moneda por defecto",
      });
      return;
    }
    if (filtered.length === 0) {
      toast.error("Error al eliminar moneda", {
        description: "No te puedes quedar sin monedas",
      });
      return;
    }
    if (
      webshop?.products.filter((prod) => prod.default_moneda == id).length > 0
    ) {
      toast.error("Error al eliminar moneda", {
        description: "Estás vendiendo productos en esta moneda",
      });
      return;
    }
    const hadDefectoRemoved = store?.monedas.some(
      (m) => m.id === id && m.defecto,
    );
    let normalized = filtered;
    if (
      hadDefectoRemoved &&
      normalized.length > 0 &&
      !normalized.some((m) => m.defecto)
    ) {
      normalized = normalized.map((m, i) => ({ ...m, defecto: i === 0 }));
    }
    setStore({ ...(store ?? {}), monedas: normalized });
    console.log("deleteMoneda");
  }

  function handleAddLocal() {
    const nombre = (localNew.nombre || "").trim();
    const valor = Number(localNew.valor || 0);
    if (!nombre || !isFinite(valor) || valor <= 0) {
      toast.error("Error al agregar moneda", {
        description: "Faltan datos o valor inválido",
      });
      return;
    }
    if (store?.monedas.some((obj) => obj.nombre == nombre)) {
      toast.error("Error al agregar moneda", {
        description: "Ya existe dicha moneda",
      });
      return;
    }
    const newId = getFirstAvailableId(store?.monedas ?? []);
    const newMon = {
      id: newId,
      nombre,
      valor,
      ui_store: store?.UUID ?? undefined,
      defecto: store?.monedas.length === 0,
    };
    const updated = [...(store?.monedas || []), newMon];
    const normalized = updated.map((m, i) => ({
      ...m,
      defecto: m.defecto ? true : i === 0 && !updated.some((x) => x.defecto),
    }));
    setStore({ ...(store ?? {}), monedas: normalized });
    console.log("handleAddLocal");

    setLocalNew({ nombre: "", valor: "" });
  }

  const hasPending = hasPendingChanges(baselineStore, store, sectionFields);
  const changes = useMemo(
    () => reviewChanges(baselineStore, store, sectionFields),
    [baselineStore, store, sectionFields],
  );

  const defaultMonedaName =
    store?.monedas?.find((m) => m.defecto)?.nombre ?? "CUP";

  // Resumen de ESTA pantalla. El conteo de productos y categorías ya vive en
  // Inicio y en el catálogo, no se repite aquí.
  const resumen =
    activeView === "general"
      ? [
          {
            label: "Elementos del perfil",
            value: [
              store?.name,
              store?.parrrafo,
              store?.history,
              store?.banner,
              store?.urlPoster,
            ].filter(Boolean).length,
            icon: Store,
          },
        ]
      : activeView === "business"
        ? [
            {
              label: "Modalidades activas",
              value: [store?.carrito, store?.domicilio, store?.local].filter(
                Boolean,
              ).length,
              icon: Settings2,
            },
          ]
        : activeView === "schedule"
          ? [
              {
                label: "Días abiertos",
                value: `${openDays(store?.horarios)}/7`,
                icon: CalendarDays,
              },
            ]
          : activeView === "payments"
            ? [
                {
                  label: "Monedas configuradas",
                  value: store?.monedas?.length ?? 0,
                  icon: Coins,
                },
              ]
            : [
                {
                  label: "Monedas",
                  value: store?.monedas?.length ?? 0,
                  icon: Coins,
                },
                {
                  label: "Zonas de envío",
                  value: store?.envios?.length ?? 0,
                  icon: Truck,
                },
                {
                  label: "Días abiertos",
                  value: `${openDays(store?.horarios)}/7`,
                  icon: CalendarDays,
                },
                {
                  label: "Redes y contacto",
                  value:
                    (store?.redes?.length ?? 0) +
                    (store?.contacto?.length ?? 0),
                  icon: Share2,
                },
              ];

  const operaciones = [
    {
      key: "carrito",
      label: "Carrito de compras",
      desc: "Permitir carrito en el catálogo",
    },
    config.stocks && {
      key: "stocks",
      label: "Control de stock",
      desc: "Manejar disponibilidad de productos desde la plataforma",
    },
    {
      key: "local",
      label: "Recogida en local",
      desc: "Activar el local como punto de recogida",
    },
  ].filter(Boolean);

  return (
    <main className="container mx-auto my-8 p-0">
      <FromData
        section={sectionKey}
        fields={sectionFields}
        store={store}
        baseline={baselineStore}
        setStore={setStore}
        ThemeContext={ThemeContext}
      >
        <div className="min-w-0 space-y-8 px-4 sm:px-6 lg:px-8">
          {/* ── Encabezado + resumen ─────────────────────────────────────── */}
          <WorkbenchHeader
            eyebrow="Tienda"
            title={
              viewConfig[activeView]?.title ?? "Configuración de la tienda"
            }
            description={
              viewConfig[activeView]?.description ?? store?.name ?? "Mi tienda"
            }
            status={
              <span
                className={cn(
                  "inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium",
                  store?.active
                    ? "bg-primary/10 text-primary"
                    : "bg-destructive/10 text-destructive",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    store?.active ? "bg-primary" : "bg-destructive",
                  )}
                />
                {store?.active ? "Activa" : "Inactiva"}
              </span>
            }
            actions={
              changes.length > 0 ? (
                <ChangesControl
                  changes={changes}
                  onDiscard={() => setStore(baselineStore)}
                />
              ) : (
                <DirtyStatus dirty={hasPending} />
              )
            }
            meta={
              <WorkbenchMetrics label="Resumen de la tienda" items={resumen} />
            }
          />

          {activeView === "all" && <SectionNav sections={SECTIONS} />}
          <div>
            {/* ── 1. Operación: lo que se toca con más frecuencia ──────────── */}
            {(activeView === "all" ||
              ["business", "schedule", "payments"].includes(activeView)) && (
              <section id="operacion" className="scroll-mt-20 space-y-4">
                <SectionHeading
                  title="Operación"
                  description="Cómo recibes pedidos, cobras y atiendes cada día"
                  icon={VscSymbolProperty}
                />
                <div className="grid gap-4 lg:grid-cols-2">
                  {/* Operaciones */}
                  {(activeView === "all" || activeView === "business") && (
                    <Card className={cn(CARD_CLASS, "min-w-0")}>
                      <CardHeading
                        icon={Settings2}
                        title="Operaciones del negocio"
                        description="Carrito, stock, local y delivery"
                      />
                      <CardContent className="space-y-3">
                        {operaciones.map(({ key, label, desc }) => (
                          <SettingRow
                            key={key}
                            htmlFor={`switch-${key}`}
                            label={label}
                            description={desc}
                            control={
                              <SwitchStore
                                name={store?.[key]}
                                object={store}
                                title={key}
                                funcion={setStore}
                              />
                            }
                          />
                        ))}

                        <SettingRow
                          htmlFor="switch-accept_orders_when_closed"
                          label="Aceptar pedidos fuera del horario"
                          description="Permite confirmar pedidos cuando la tienda aparece como cerrada"
                          control={
                            <SwitchStore
                              name={store?.accept_orders_when_closed ?? true}
                              object={store}
                              title="accept_orders_when_closed"
                              funcion={setStore}
                            />
                          }
                        />

                        {config.domicilio && (
                          <SettingRow
                            htmlFor="switch-domicilio"
                            label="Servicio de delivery"
                            description={
                              <>
                                Activar entregas a domicilio
                                {store?.envios?.length > 0 && (
                                  <span className="ml-1 font-medium text-foreground">
                                    · {store.envios.length} zona
                                    {store.envios.length !== 1 ? "s" : ""}
                                  </span>
                                )}
                              </>
                            }
                            control={
                              <SwitchStore
                                name={store?.domicilio}
                                object={store}
                                title="domicilio"
                                funcion={setStore}
                              />
                            }
                            footer={
                              store?.domicilio && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  asChild
                                >
                                  <Link href="/settings/delivery">
                                    Gestionar zonas de envío →
                                  </Link>
                                </Button>
                              )
                            }
                          />
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* Horario */}
                  {(activeView === "all" || activeView === "schedule") && (
                    <Card className={cn(CARD_CLASS, "min-w-0")}>
                      <CardHeading
                        icon={Clock}
                        title="Horario semanal"
                        description="Turnos de atención por día; un día sin turnos figura como cerrado"
                      />
                      <CardContent>
                        <WeeklySchedule
                          horarios={store?.horarios || []}
                          onHorarioChange={(horarios) =>
                            setStore((prev) => ({ ...prev, horarios }))
                          }
                        />
                      </CardContent>
                    </Card>
                  )}

                  {/* Monedas */}
                  {(activeView === "all" || activeView === "payments") && (
                    <Card className={cn(CARD_CLASS, "min-w-0 lg:col-span-2")}>
                      <CardHeading
                        icon={Coins}
                        title="Monedas"
                        description={`Moneda por defecto y tasas de cambio respecto a ${defaultMonedaName}`}
                      />
                      <CardContent className="space-y-5">
                        <RadioGroup
                          value={selectedIdStr}
                          onValueChange={(val) => {
                            const id = Number(val);
                            if (!isNaN(id)) setDefaultById(id);
                          }}
                          className="grid gap-1.5 md:grid-cols-2"
                        >
                          {store?.monedas?.length === 0 ? (
                            <p className="text-sm text-muted-foreground">
                              No hay monedas configuradas
                            </p>
                          ) : (
                            store?.monedas?.map((m) => (
                              <div
                                key={m.id}
                                className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5 transition-colors hover:bg-muted/50"
                              >
                                <div className="flex items-center gap-3">
                                  <RadioGroupItem
                                    value={String(m.id)}
                                    id={`mon-${m.id}`}
                                  />
                                  <div className="flex flex-col">
                                    <Label
                                      htmlFor={`mon-${m.id}`}
                                      className="text-sm font-medium"
                                    >
                                      {m.nombre}
                                    </Label>
                                    {m.defecto && (
                                      <span className="text-xs text-muted-foreground">
                                        Por defecto
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="relative">
                                    <Input
                                      type="number"
                                      value={m.valor}
                                      onChange={(e) =>
                                        updateValor(m.id, e.target.value)
                                      }
                                      aria-label={`Tasa de ${m.nombre}`}
                                      className="w-32 text-right"
                                    />
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="text-muted-foreground hover:text-destructive"
                                    onClick={() => deleteMoneda(m.id)}
                                    aria-label={`Eliminar moneda ${m.nombre}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            ))
                          )}
                        </RadioGroup>

                        <div className="space-y-3 border-t border-border pt-4">
                          <Label>Agregar moneda</Label>
                          <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto] md:max-w-xl">
                            <div>
                              <Label
                                htmlFor="new-moneda-codigo"
                                className="mb-1 block text-xs text-muted-foreground"
                              >
                                Código
                              </Label>
                              <Input
                                id="new-moneda-codigo"
                                value={localNew.nombre}
                                maxLength={4}
                                minLength={2}
                                onChange={(e) =>
                                  setLocalNew((s) => ({
                                    ...s,
                                    nombre: e.target.value.toLocaleUpperCase(),
                                  }))
                                }
                                placeholder="USD"
                              />
                            </div>
                            <div>
                              <Label
                                htmlFor="new-moneda-tasa"
                                className="mb-1 block text-xs text-muted-foreground"
                              >
                                Tasa ({defaultMonedaName})
                              </Label>
                              <Input
                                id="new-moneda-tasa"
                                type="number"
                                value={localNew.valor}
                                onChange={(e) =>
                                  setLocalNew((s) => ({
                                    ...s,
                                    valor: e.target.value,
                                  }))
                                }
                                placeholder="470"
                              />
                            </div>
                            <Button
                              type="button"
                              onClick={handleAddLocal}
                              className="col-span-2 sm:col-span-1"
                            >
                              Agregar
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </section>
            )}

            {/* ── 2. Identidad: se configura una vez y se retoca poco ──────── */}
            {(activeView === "all" || activeView === "general") && (
              <section id="identidad" className="scroll-mt-20 space-y-4">
                <SectionHeading
                  title="Identidad"
                  description="Lo primero que ven tus clientes en el catálogo"
                  icon={IoIosCheckmarkCircle}
                />
                <Card className={CARD_CLASS}>
                  <CardHeading
                    icon={Store}
                    title="Perfil de la tienda"
                    description="Logo, portada, nombre y textos públicos"
                  />
                  <CardContent className="space-y-5">
                    <ProfileHeader store={store} setStore={setStore} />

                    <div className="space-y-2">
                      <Label htmlFor="storeName">Nombre de la tienda</Label>
                      <InputStore
                        name="storeName"
                        object={store}
                        value="name"
                        action={setStore}
                        type="text"
                      />
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                      <TextAreaInput
                        label="Mensaje de bienvenida"
                        value={store?.parrrafo || ""}
                        onChange={(value) =>
                          setStore((prev) => ({ ...prev, parrrafo: value }))
                        }
                        keyWords="parrrafo"
                      />
                      <TextAreaInput
                        label="Historia del negocio"
                        value={store?.history || ""}
                        onChange={(value) =>
                          setStore((prev) => ({ ...prev, history: value }))
                        }
                        keyWords="history"
                      />
                    </div>
                  </CardContent>
                </Card>
              </section>
            )}

            {/* ── 3. Contacto y ubicación ──────────────────────────────────── */}
            {(activeView === "all" || activeView === "business") && (
              <section id="contacto" className="scroll-mt-20 space-y-4">
                <SectionHeading
                  title="Ubicación"
                  description="Cómo te encuentran y te escriben"
                  icon={MdContacts}
                />
                <div className="space-y-4">
                  <ConfiguracionState
                    store={store}
                    setStore={setStore}
                    country={country}
                  />
                </div>
              </section>
            )}

            {/* ── 4. Zona crítica: irreversible, siempre al final ──────────── */}
            {activeView === "all" && (
              <section id="avanzado" className="scroll-mt-20 space-y-4">
                <SectionHeading
                  title="Zona crítica"
                  description="Acciones que no se pueden deshacer"
                  icon={IoIosWarning}
                />
                <TransferOwnership store={store} />
              </section>
            )}
          </div>
        </div>
      </FromData>
      <ConfirmationOut action={hasPending} />
    </main>
  );
}

const SECTIONS = [
  { id: "operacion", label: "Operación", icon: VscSymbolProperty },
  { id: "identidad", label: "Identidad", icon: IoIosCheckmarkCircle },
  { id: "contacto", label: "Contacto y ubicación", icon: MdContacts },
  { id: "avanzado", label: "Zona crítica", icon: IoIosWarning },
];

// ─── Helpers internos ─────────────────────────────────────────────────────────

const onOff = (value) => (value ? "Activado" : "Desactivado");

const openDays = (rows) =>
  new Set(
    (Array.isArray(rows) ? rows : [])
      .filter((row) => row.open !== false)
      .map((row) => row.dia),
  ).size;

// Campos que se muestran en "Revisar cambios" (antes → después).
const CHANGE_FIELDS = [
  { key: "carrito", label: "Carrito de compras", format: onOff },
  { key: "stocks", label: "Control de stock", format: onOff },
  { key: "local", label: "Recogida en local", format: onOff },
  {
    key: "accept_orders_when_closed",
    label: "Pedidos fuera de horario",
    format: onOff,
  },
  { key: "domicilio", label: "Servicio de delivery", format: onOff },
  {
    key: "horarios",
    label: "Horario semanal",
    format: (rows) => `${openDays(rows)}/7 días abiertos`,
  },
  {
    key: "monedas",
    label: "Monedas",
    format: (list) =>
      Array.isArray(list) && list.length
        ? list.map((m) => `${m.nombre} ${m.valor}`).join(" · ")
        : "—",
  },
  { key: "name", label: "Nombre de la tienda" },
  { key: "parrrafo", label: "Mensaje de bienvenida", format: textState },
  { key: "history", label: "Historia del negocio", format: textState },
  { key: "cell", label: "Teléfono" },
  { key: "email", label: "Correo" },
  { key: "region", label: "Provincia" },
  { key: "municipality", label: "Municipio" },
  { key: "direccion", label: "Dirección", format: textState },
  {
    key: "ubicacion",
    label: "Ubicación en el mapa",
    format: () => "Actualizada",
  },
];

function textState(value) {
  return value ? "Editado" : "Vacío";
}

const REVIEW_KEYS = new Set(CHANGE_FIELDS.map((field) => field.key));

// Cambios conocidos + un renglón genérico para lo demás (logo, portada, etc.).
const reviewChanges = (
  baseline,
  store,
  allowedKeys = Object.keys(baseline ?? {}),
) => {
  const known = diffFields(
    baseline,
    store,
    CHANGE_FIELDS.filter((field) => allowedKeys.includes(field.key)),
  );
  const others = allowedKeys.filter(
    (key) =>
      !REVIEW_KEYS.has(key) &&
      serializeForComparison(baseline?.[key]) !==
        serializeForComparison(store?.[key]),
  );
  if (!others.length) return known;
  return [
    ...known,
    {
      key: "_otros",
      label: "Imagen y otros datos",
      from: "Sin cambios",
      to: `${others.length} ${others.length === 1 ? "campo" : "campos"}`,
    },
  ];
};

const hasPendingChanges = (data, store, fields = Object.keys(data ?? {})) => {
  // Cada vista compara únicamente los campos que puede guardar.
  if (!data || !store) return false;
  return fields.some(
    (key) =>
      serializeForComparison(data[key]) !== serializeForComparison(store[key]),
  );
};

function getFirstAvailableId(monedas) {
  const used = new Set((monedas || []).map((m) => Number(m.id)));
  let candidate = 1;
  while (used.has(candidate)) candidate++;
  return candidate;
}

// ─── TextAreaInput con IA ─────────────────────────────────────────────────────

const TextAreaInput = ({ label, value, onChange, keyWords }) => {
  const [status, setStatus] = useState("run");

  useEffect(() => {
    if (status === "time") {
      const t = setTimeout(() => setStatus("run"), 1000 * 60);
      return () => clearTimeout(t);
    }
  }, [status]);

  async function GeminiUpdated(val) {
    setStatus("loading");
    try {
      const formData = new FormData();
      const text = buildImprovementPrompt({
        exists: !!val,
        textType: keyWords,
        paragraph: val,
      });
      formData.append("text", text);
      const postPromise = axios.post(`/api/gemini`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.promise(postPromise, {
        loading: "Optimizando texto con IA...",
        success: (response) => {
          onChange(response.data.result);
          return {
            message: "Texto actualizado",
            description: "El contenido fue mejorado con IA",
          };
        },
        error: (err) => {
          console.error(err);
          return {
            message: "Error al optimizar",
            description: "No se pudo optimizar el contenido.",
          };
        },
      });
      // toast.promise no devuelve una promesa: esperamos la petición real
      await postPromise.catch(() => {});
    } catch (error) {
      console.error(error);
    } finally {
      setStatus("time");
      toast.info("Servicio de IA", {
        description: "Podrás volver a usar la IA en 1 minuto",
      });
    }
  }

  return (
    <div className="relative space-y-2">
      <Label>{label}</Label>
      <Textarea
        value={value}
        rows={5}
        onChange={(e) => onChange(e.target.value)}
        className="pr-12"
      />
      <Button
        type="button"
        variant="ghost"
        className="absolute bottom-1.5 right-1.5 p-2 h-auto"
        size="sm"
        disabled={status !== "run"}
        onClick={() => GeminiUpdated(value)}
        title={
          status === "time"
            ? "Espera 1 minuto para volver a usar la IA"
            : "Mejorar con IA"
        }
      >
        {status === "loading" ? (
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        ) : (
          <Sparkles className="w-4 h-4 text-muted-foreground" />
        )}
      </Button>
    </div>
  );
};
