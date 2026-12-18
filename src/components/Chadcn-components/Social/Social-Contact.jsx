"use client";
import { useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ThemeContext } from "@/context/useContext";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Trash2,
  Plus,
  Phone,
  Mail,
  MessageCircle,
  Share2,
  BookUser,
  Info,
} from "lucide-react";
import {
  FaInstagram as Instagram,
  FaFacebookF as Facebook,
  FaXTwitter as Twitter,
  FaLinkedinIn as Linkedin,
} from "react-icons/fa6";
import { FromData } from "@/components/globalFunction/fromData";
import { toast } from "sonner";
import PlanGuard from "../Planes/PlanGuard";
import { DirtyStatus, WorkbenchHeader } from "../shared/workbench";
import { ChangesControl, diffFields } from "../shared/changes";
import { CARD_CLASS, CardHeading } from "../Configuracion/section-primitives";
import { STORE_SECTION_FIELDS } from "@/lib/store-section-contract";

// ─── Mapas de iconos / etiquetas ─────────────────────────────────────────────

const RED_META = {
  insta: {
    icon: Instagram,
    label: "Instagram",
    placeholder: "@usuario",
    baseUrl: "https://instagram.com/",
  },
  face: {
    icon: Facebook,
    label: "Facebook",
    placeholder: "@usuario",
    baseUrl: "https://facebook.com/",
  },
  twitter: {
    icon: Twitter,
    label: "Twitter / X",
    placeholder: "@usuario",
    baseUrl: "https://x.com/",
  },
  linkenid: {
    icon: Linkedin,
    label: "LinkedIn",
    placeholder: "@usuario",
    baseUrl: "https://linkedin.com/in/",
  },
};

const CONTACT_META = {
  wa: { icon: MessageCircle, label: "WhatsApp", placeholder: "Ej: 5355xxxxxx" },
  cell: { icon: Phone, label: "Teléfono", placeholder: "Ej: +53 5xxxxxxx" },
  mail: { icon: Mail, label: "Email", placeholder: "correo@ejemplo.com" },
};

const MAX_ITEMS = 3;

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const phoneDigits = (value) => String(value ?? "").replace(/\D/g, "");

/** Cambios que se muestran en "Revisar". */
const labelsOf = (meta) => (list) =>
  Array.isArray(list) && list.length
    ? list.map((item) => meta[item.tipo]?.label ?? item.tipo).join(", ")
    : "Ninguno";

const CHANGE_FIELDS = [
  { key: "redes", label: "Redes sociales", format: labelsOf(RED_META) },
  {
    key: "contacto",
    label: "Contacto adicional",
    format: labelsOf(CONTACT_META),
  },
];

/**
 * La URL se deriva del usuario (instagram.com/usuario). Solo hay que escribirla
 * a mano si el perfil no tiene un formato predecible (p. ej. un nombre de
 * página de Facebook con espacios).
 */
function resolveRedUrl(tipo, user, customUrl) {
  const custom = String(customUrl ?? "").trim();
  if (custom) return custom;
  const handle = String(user ?? "")
    .trim()
    .replace(/^@/, "");
  if (!handle || /\s/.test(handle)) return "";
  return `${RED_META[tipo]?.baseUrl ?? ""}${handle}`;
}

// ─── Item de lista ────────────────────────────────────────────────────────────

function ItemRow({
  meta,
  primaryText,
  secondaryText,
  onRemove,
  isDefault = false,
}) {
  const Icon = meta?.icon ?? Phone;
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5 transition-colors hover:bg-muted/40">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <Icon className="size-4 text-primary" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {primaryText}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {secondaryText}
          </p>
        </div>
      </div>
      {isDefault ? (
        <Badge variant="secondary" className="shrink-0 font-normal">
          Por defecto
        </Badge>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onRemove}
          aria-label={`Eliminar ${primaryText}`}
          className="size-10 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive md:size-9"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

// ─── Formulario de agregar (se oculta al llegar al límite) ───────────────────

function AddForm({
  title,
  idPrefix,
  selectOptions,
  fields,
  formData,
  setFormData,
  onAdd,
  limit,
  currentCount,
  limitNote,
}) {
  if (currentCount >= limit) {
    return (
      <Alert>
        <Info className="size-4" aria-hidden="true" />
        <AlertDescription>
          {limitNote ?? `Llegaste al límite de ${limit}.`} Elimina uno para
          agregar otro.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
      <p className="text-sm font-medium text-foreground">{title}</p>

      <div className="space-y-1.5">
        <Label
          htmlFor={`${idPrefix}-tipo`}
          className="text-xs text-muted-foreground"
        >
          Tipo
        </Label>
        <Select
          value={formData.tipo || ""}
          onValueChange={(v) => setFormData({ ...formData, tipo: v })}
        >
          <SelectTrigger id={`${idPrefix}-tipo`} className="w-full">
            <SelectValue placeholder="Selecciona tipo" />
          </SelectTrigger>
          <SelectContent>
            {selectOptions.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {fields.map(({ key, label, placeholder, hint, inputMode }) => (
        <div key={key} className="space-y-1.5">
          <Label
            htmlFor={`${idPrefix}-${key}`}
            className="text-xs text-muted-foreground"
          >
            {label}
          </Label>
          <Input
            id={`${idPrefix}-${key}`}
            placeholder={placeholder}
            inputMode={inputMode}
            value={formData[key] || ""}
            onChange={(e) =>
              setFormData({ ...formData, [key]: e.target.value })
            }
          />
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      ))}

      <Button type="button" onClick={onAdd} className="h-11 w-full gap-2 md:h-10">
        <Plus className="size-4" aria-hidden="true" />
        Agregar
      </Button>
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────

export default function SocialContactPage({ initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const [redes, setRedes] = useState([]);
  const [contacto, setContacto] = useState([]);
  const [newRed, setNewRed] = useState({});
  const [newContact, setNewContact] = useState({});
  const [savedBaseline, setSavedBaseline] = useState({});

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  useEffect(() => {
    setRedes(webshop?.store?.redes || []);
    setContacto(webshop?.store?.contacto || []);
    setSavedBaseline({
      redes: webshop?.store?.redes || [],
      contacto: webshop?.store?.contacto || [],
    });
  }, [webshop?.store?.redes, webshop?.store?.contacto]);

  // Contactos del perfil: se editan en Configuración, aquí solo se muestran.
  const defaultContacts = useMemo(
    () =>
      [
        webshop?.store?.email && { tipo: "mail", url: webshop.store.email },
        webshop?.store?.cell && { tipo: "wa", url: String(webshop.store.cell) },
      ].filter(Boolean),
    [webshop?.store?.email, webshop?.store?.cell],
  );

  // Estado guardado, para contar / revisar / descartar cambios.
  const baseline = useMemo(
    () => ({
      redes: webshop?.store?.redes || [],
      contacto: webshop?.store?.contacto || [],
    }),
    [webshop?.store?.redes, webshop?.store?.contacto],
  );
  const changes = useMemo(
    () => diffFields(baseline, { redes, contacto }, CHANGE_FIELDS),
    [baseline, redes, contacto],
  );
  const discard = () => {
    setRedes(baseline.redes);
    setContacto(baseline.contacto);
    setNewRed({});
    setNewContact({});
  };

  // Tipos de red ya usados: Configuración identifica cada red por su tipo,
  // así que no se permite repetirlos.
  const usedRedTypes = new Set(redes.map((red) => red.tipo));
  const redOptions = Object.entries(RED_META)
    .filter(([key]) => !usedRedTypes.has(key))
    .map(([value, meta]) => ({ value, label: meta.label }));

  function addRed() {
    const tipo = newRed.tipo;
    const user = String(newRed.user ?? "").trim();
    if (!tipo || !user) {
      toast.error("Faltan datos", {
        description: "Elige la red e indica el usuario.",
      });
      return;
    }
    if (redes.length >= MAX_ITEMS) {
      toast.error("Límite alcanzado", {
        description: `Máximo ${MAX_ITEMS} redes sociales`,
      });
      return;
    }
    if (usedRedTypes.has(tipo)) {
      toast.error("Esa red ya está agregada");
      return;
    }
    const url = resolveRedUrl(tipo, user, newRed.url);
    if (!url) {
      toast.error("Falta la URL", {
        description:
          "Este perfil tiene espacios o un formato especial: pega la URL completa.",
      });
      return;
    }
    setRedes([...redes, { tipo, user, url }]);
    setNewRed({});
  }

  function addContact() {
    const tipo = newContact.tipo;
    const url = String(newContact.url ?? "").trim();
    if (!tipo || !url) {
      toast.error("Faltan datos", {
        description: "Elige el tipo e indica el valor.",
      });
      return;
    }
    if (contacto.length >= MAX_ITEMS) {
      toast.error("Límite alcanzado", {
        description: `Máximo ${MAX_ITEMS} contactos`,
      });
      return;
    }
    if (tipo === "mail" && !EMAIL_RE.test(url)) {
      toast.error("Correo no válido", {
        description: "Revisa que tenga el formato correo@ejemplo.com",
      });
      return;
    }
    if (tipo !== "mail" && !/^\+?[\d\s()-]{8,16}$/.test(url)) {
      toast.error("Número no válido", {
        description: "Escribe solo números, con código de país si aplica.",
      });
      return;
    }
    const normalize = (value) =>
      tipo === "mail" ? value.toLowerCase() : phoneDigits(value);
    const exists = [...contacto, ...defaultContacts].some(
      (item) =>
        (item.tipo === "mail") === (tipo === "mail") &&
        normalize(String(item.url)) === normalize(url),
    );
    if (exists) {
      toast.error("Ese contacto ya existe", {
        description: "Ya aparece en tu perfil o en la lista.",
      });
      return;
    }
    setContacto([...contacto, { tipo, url }]);
    setNewContact({});
  }

  const removeRed = (i) => setRedes(redes.filter((_, idx) => idx !== i));
  const removeContact = (i) =>
    setContacto(contacto.filter((_, idx) => idx !== i));

  return (
    <PlanGuard feature="social_links">
      <main className="container mx-auto my-8 space-y-6 px-4 sm:px-6 lg:px-8">
        <FromData
          section="social"
          fields={STORE_SECTION_FIELDS.social}
          store={{
            ...webshop?.store,
            redes,
            contacto,
          }}
          baseline={savedBaseline}
          ThemeContext={ThemeContext}
          onSaved={({ store: persistedStore }) => {
            const nextBaseline = {
              redes:
                persistedStore.redes ?? persistedStore.social_links ?? redes,
              contacto:
                persistedStore.contacto ?? persistedStore.contacts ?? contacto,
            };

            setRedes(nextBaseline.redes);
            setContacto(nextBaseline.contacto);
            setSavedBaseline(nextBaseline);
          }}
        >
          <WorkbenchHeader
            eyebrow="Tienda"
            title="Redes y contacto"
            description={`Hasta ${MAX_ITEMS} redes sociales y ${MAX_ITEMS} métodos de contacto adicionales.`}
            actions={
              changes.length > 0 ? (
                <ChangesControl changes={changes} onDiscard={discard} />
              ) : (
                <DirtyStatus dirty={false} />
              )
            }
          />

          <div className="grid gap-6 lg:grid-cols-2">
            {/* ── Redes sociales ─────────────────────────────────────────── */}
            <Card className={CARD_CLASS}>
              <CardHeading
                icon={Share2}
                title="Redes sociales"
                description="Perfiles que se mostrarán en tu tienda"
                action={
                  <Badge
                    variant="secondary"
                    className="font-normal tabular-nums"
                  >
                    {redes.length}/{MAX_ITEMS}
                  </Badge>
                }
              />
              <CardContent className="space-y-4">
                {redes.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    Aún no agregaste redes sociales.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {redes.map((red, i) => (
                      <ItemRow
                        key={red.tipo ?? i}
                        meta={RED_META[red.tipo]}
                        primaryText={RED_META[red.tipo]?.label ?? red.tipo}
                        secondaryText={red.user}
                        onRemove={() => removeRed(i)}
                      />
                    ))}
                  </div>
                )}

                <AddForm
                  title="Agregar red social"
                  idPrefix="red"
                  selectOptions={redOptions}
                  fields={[
                    {
                      key: "user",
                      label: "Usuario",
                      placeholder:
                        RED_META[newRed.tipo]?.placeholder ?? "@usuario",
                    },
                    {
                      key: "url",
                      label: "URL (opcional)",
                      placeholder: "https://...",
                      hint: "Si la dejas vacía, la generamos a partir del usuario.",
                    },
                  ]}
                  formData={newRed}
                  setFormData={setNewRed}
                  onAdd={addRed}
                  limit={MAX_ITEMS}
                  currentCount={redes.length}
                  limitNote={`Llegaste al límite de ${MAX_ITEMS} redes.`}
                />
              </CardContent>
            </Card>

            {/* ── Contacto ───────────────────────────────────────────────── */}
            <Card className={CARD_CLASS}>
              <CardHeading
                icon={BookUser}
                title="Contacto"
                description="Métodos de contacto adicionales visibles en tu tienda"
                action={
                  <Badge
                    variant="secondary"
                    className="font-normal tabular-nums"
                  >
                    {contacto.length}/{MAX_ITEMS}
                  </Badge>
                }
              />
              <CardContent className="space-y-4">
                {defaultContacts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Del perfil
                      </p>
                      <Link
                        href="/configuracion#contacto"
                        className="text-xs font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Editar en Configuración
                      </Link>
                    </div>
                    {defaultContacts.map((c) => (
                      <ItemRow
                        key={c.tipo}
                        meta={CONTACT_META[c.tipo]}
                        primaryText={CONTACT_META[c.tipo]?.label ?? c.tipo}
                        secondaryText={c.url}
                        isDefault
                      />
                    ))}
                  </div>
                )}

                {contacto.length > 0 && (
                  <div className="space-y-2">
                    {defaultContacts.length > 0 && (
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Adicionales
                      </p>
                    )}
                    {contacto.map((c, i) => (
                      <ItemRow
                        key={`${c.tipo}-${c.url}`}
                        meta={CONTACT_META[c.tipo]}
                        primaryText={CONTACT_META[c.tipo]?.label ?? c.tipo}
                        secondaryText={c.url}
                        onRemove={() => removeContact(i)}
                      />
                    ))}
                  </div>
                )}

                {contacto.length === 0 && defaultContacts.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    Aún no agregaste métodos de contacto.
                  </p>
                )}

                <AddForm
                  title="Agregar contacto"
                  idPrefix="contacto"
                  selectOptions={Object.entries(CONTACT_META).map(
                    ([value, meta]) => ({ value, label: meta.label }),
                  )}
                  fields={[
                    {
                      key: "url",
                      label: "Número o correo",
                      placeholder:
                        CONTACT_META[newContact.tipo]?.placeholder ??
                        "Valor de contacto",
                      inputMode: newContact.tipo === "mail" ? "email" : "tel",
                    },
                  ]}
                  formData={newContact}
                  setFormData={setNewContact}
                  onAdd={addContact}
                  limit={MAX_ITEMS}
                  currentCount={contacto.length}
                  limitNote={`Llegaste al límite de ${MAX_ITEMS} contactos.`}
                />
              </CardContent>
            </Card>
          </div>
        </FromData>
      </main>
    </PlanGuard>
  );
}
