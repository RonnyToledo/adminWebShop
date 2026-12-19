"use client";

import React, { useContext, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  Eye,
  EyeOff,
  ImageIcon,
  LinkIcon,
  MapPin,
  Save,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { ThemeContext } from "@/context/useContext";
import {
  DEFAULT_STORE_TIME_ZONE,
  formatStoreDate,
  getStoreParts,
  parseStoreWallDateTime,
} from "@/lib/time";
import ImageUploadDrag from "@/components/component/ImageDND";
import { HTMLEditor } from "@/components/Chadcn-components/blog-admin/html-editor";
import {
  DockButton,
  SaveStatusText,
  StickyActionBar,
} from "@/components/Chadcn-components/shared/workbench";

const STATUS_OPTIONS = [
  {
    value: "draft",
    label: "Borrador",
    description: "Solo visible en el panel.",
    icon: EyeOff,
  },
  {
    value: "published",
    label: "Publicado",
    description: "Visible en la tienda pública.",
    icon: Eye,
  },
  {
    value: "cancelled",
    label: "Cancelado",
    description: "Se conserva, pero no se muestra.",
    icon: XCircle,
  },
];

function toStoreInput(value, timeZone) {
  return formatStoreDate(value, timeZone, {
    format: "YYYY-MM-DDTHH:mm",
    locale: "en-US",
    fallback: "",
  });
}

function slugify(value) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function addCalendarDays(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return [
    next.getUTCFullYear(),
    String(next.getUTCMonth() + 1).padStart(2, "0"),
    String(next.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function defaultDates(defaultStart, defaultEnd, timeZone, serverNow) {
  const serverInstant = serverNow ? new Date(serverNow) : new Date();
  let start = defaultStart ? new Date(defaultStart) : null;

  if (!start || Number.isNaN(start.getTime())) {
    const storeParts = getStoreParts(serverInstant, timeZone);
    const nextDate = storeParts ? addCalendarDays(storeParts.dateKey, 1) : null;
    start = nextDate
      ? parseStoreWallDateTime(`${nextDate}T18:00`, timeZone)
      : null;
  }
  if (!start || Number.isNaN(start.getTime())) {
    start = new Date(serverInstant.getTime() + 24 * 60 * 60 * 1000);
  }

  let end = defaultEnd ? new Date(defaultEnd) : null;
  if (!end || Number.isNaN(end.getTime())) {
    end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  }

  return {
    start: toStoreInput(start, timeZone),
    end: toStoreInput(end, timeZone),
  };
}

function Section({ title, hint, children }) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <header>
        <h2 className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
          {title}
        </h2>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

export function EventForm({ initialEvent = null, defaultStart, defaultEnd }) {
  const router = useRouter();
  const { webshop } = useContext(ThemeContext);
  const timeZone = webshop?.store?.timezone_name || DEFAULT_STORE_TIME_ZONE;
  const serverNow = webshop?.server_now ?? null;
  const dates = useMemo(
    () => defaultDates(defaultStart, defaultEnd, timeZone, serverNow),
    [defaultStart, defaultEnd, timeZone, serverNow],
  );

  const [formData, setFormData] = useState({
    title: initialEvent?.title ?? "",
    slug: initialEvent?.slug ?? "",
    description: initialEvent?.description ?? "",
    location: initialEvent?.location ?? "",
    eventUrl: initialEvent?.event_url ?? "",
    startsAt: initialEvent?.starts_at
      ? toStoreInput(initialEvent.starts_at, timeZone)
      : dates.start,
    endsAt: initialEvent?.ends_at
      ? toStoreInput(initialEvent.ends_at, timeZone)
      : dates.end,
    status: initialEvent?.status ?? "draft",
  });
  const [newImage, setNewImage] = useState(null);
  const [newImagePreviewUrl, setNewImagePreviewUrl] = useState(null);
  const [removeCurrentImage, setRemoveCurrentImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(null);
  const [slugEdited, setSlugEdited] = useState(Boolean(initialEvent));

  useEffect(() => {
    if (!newImage) {
      setNewImagePreviewUrl(null);
      return;
    }
    const previewUrl = URL.createObjectURL(newImage);
    setNewImagePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [newImage]);

  const handleTitleChange = (title) => {
    setFormData((previous) => ({
      ...previous,
      title,
      slug: slugEdited ? previous.slug : slugify(title),
    }));
  };

  const imagePreviewSrc =
    newImagePreviewUrl ||
    (!removeCurrentImage && typeof initialEvent?.cover_image === "string"
      ? initialEvent.cover_image
      : null);

  const missingFields = [
    !formData.title?.trim() && "título",
    !formData.slug?.trim() && "slug",
    !formData.startsAt && "fecha de inicio",
  ].filter(Boolean);

  const baseInput =
    "w-full rounded-xl border bg-secondary/50 px-4 py-3 text-sm text-foreground outline-none transition-all duration-200 placeholder:text-muted-foreground/40";
  const focusClass = (id) =>
    focused === id
      ? "border-primary ring-2 ring-primary/10"
      : "border-border hover:border-border/60";
  const labelClass =
    "flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground";

  const validate = () => {
    if (!formData.title.trim()) {
      toast.error("Falta el título del evento");
      return false;
    }
    if (!formData.slug.trim()) {
      toast.error("Falta el slug del evento");
      return false;
    }
    if (!formData.startsAt) {
      toast.error("Indica la fecha y hora de inicio");
      return false;
    }
    const start = parseStoreWallDateTime(formData.startsAt, timeZone);
    if (!start) {
      toast.error("La fecha de inicio no es válida");
      return false;
    }
    if (formData.endsAt) {
      const end = parseStoreWallDateTime(formData.endsAt, timeZone);
      if (!end) {
        toast.error("La fecha de fin no es válida");
        return false;
      }
      if (end <= start) {
        toast.error("La fecha de fin debe ser posterior al inicio");
        return false;
      }
    }
    if (formData.eventUrl.trim()) {
      try {
        const url = new URL(formData.eventUrl.trim());
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch {
        toast.error("El enlace debe ser una URL http(s) válida");
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    const store = webshop?.store;
    if (!store?.UUID || !store?.sitioweb) {
      toast.error("No se pudo identificar la tienda activa.");
      return;
    }

    setSaving(true);
    try {
      const form = new FormData();
      form.append("ui_store", store.UUID);
      form.append("title", formData.title.trim());
      form.append("slug", formData.slug.trim());
      form.append("description", formData.description ?? "");
      form.append("location", formData.location.trim());
      form.append("event_url", formData.eventUrl.trim());
      const startsAtUtc = parseStoreWallDateTime(formData.startsAt, timeZone);
      const endsAtUtc = formData.endsAt
        ? parseStoreWallDateTime(formData.endsAt, timeZone)
        : null;
      if (!startsAtUtc || (formData.endsAt && !endsAtUtc)) {
        toast.error("La fecha u hora seleccionada no existe en la zona de la tienda.");
        return;
      }
      form.append("starts_at", startsAtUtc.toISOString());
      form.append(
        "ends_at",
        endsAtUtc ? endsAtUtc.toISOString() : "",
      );
      form.append("status", formData.status);
      form.append("remove_image", String(removeCurrentImage));
      if (newImage) form.append("image", newImage);
      if (initialEvent) form.append("id", initialEvent.id);

      const endpoint = `/api/tienda/${store.sitioweb}/event`;
      const request = fetch(endpoint, {
        method: initialEvent ? "PATCH" : "POST",
        body: form,
      }).then(async (response) => {
        const result = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(result?.error || "No se pudo guardar el evento.");
        }
        return result;
      });

      await toast.promise(request, {
        loading: initialEvent ? "Guardando cambios..." : "Creando evento...",
        success: initialEvent
          ? "Evento actualizado correctamente"
          : "Evento creado correctamente",
        error: (error) => {
          console.error(error);
          return error?.message || "No se pudo guardar el evento";
        },
      });

      router.push("/content/events");
      router.refresh();
    } catch (error) {
      console.error("Error saving event:", error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-5 p-4 sm:p-6">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
              {initialEvent ? "Editar evento" : "Nuevo evento"}
            </p>
            <h1 className="text-2xl font-normal italic text-foreground">
              Información del evento
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Define cuándo ocurre, dónde es y cómo se verá en tu tienda.
            </p>
          </div>
          <Link
            href="/content/events"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft size={13} /> Volver
          </Link>
        </div>

        {/* Información */}
        <Section title="Información" hint="Cómo se presenta el evento.">
          <div className="space-y-1.5">
            <label
              htmlFor="event-title"
              className={`block text-[11px] font-medium uppercase tracking-[0.12em] transition-colors ${focused === "title" ? "text-primary" : "text-muted-foreground"}`}
            >
              Título del evento *
            </label>
            <input
              id="event-title"
              value={formData.title}
              placeholder="Ej: Noche de degustación"
              onChange={(event) => handleTitleChange(event.target.value)}
              onFocus={() => setFocused("title")}
              onBlur={() => setFocused(null)}
              className={`${baseInput} ${focusClass("title")}`}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="event-slug"
              className={`block text-[11px] font-medium uppercase tracking-[0.12em] transition-colors ${focused === "slug" ? "text-primary" : "text-muted-foreground"}`}
            >
              Slug (URL) *
            </label>
            <div className="flex items-center">
              <span className="flex h-11.5 shrink-0 items-center rounded-l-xl border border-r-0 border-border bg-secondary px-3 text-xs text-muted-foreground">
                /eventos/
              </span>
              <input
                id="event-slug"
                value={formData.slug}
                placeholder="noche-de-degustacion"
                onChange={(event) => {
                  setSlugEdited(true);
                  setFormData((previous) => ({
                    ...previous,
                    slug: event.target.value,
                  }));
                }}
                onFocus={() => setFocused("slug")}
                onBlur={() => setFocused(null)}
                className={`${baseInput} ${focusClass("slug")} flex-1 rounded-l-none`}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Descripción
              </p>
              <span className="text-[11px] text-muted-foreground">
                HTML básico permitido
              </span>
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-background">
              <HTMLEditor
                value={formData.description}
                onChange={(description) =>
                  setFormData((previous) => ({ ...previous, description }))
                }
                rows={9}
                placeholder="<p>Cuenta de qué trata el evento...</p>"
              />
            </div>
          </div>
        </Section>

        {/* Fecha y lugar */}
        <Section
          title="Fecha y lugar"
          hint="Cuándo ocurre y dónde pueden encontrarlo."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="event-starts-at" className={labelClass}>
                <CalendarDays size={11} /> Inicio *
              </label>
              <input
                id="event-starts-at"
                type="datetime-local"
                value={formData.startsAt}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    startsAt: event.target.value,
                  }))
                }
                onFocus={() => setFocused("start")}
                onBlur={() => setFocused(null)}
                className={`${baseInput} ${focusClass("start")}`}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="event-ends-at" className={labelClass}>
                <CalendarClock size={11} /> Fin
              </label>
              <input
                id="event-ends-at"
                type="datetime-local"
                value={formData.endsAt}
                min={formData.startsAt || undefined}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    endsAt: event.target.value,
                  }))
                }
                onFocus={() => setFocused("end")}
                onBlur={() => setFocused(null)}
                className={`${baseInput} ${focusClass("end")}`}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="event-location" className={labelClass}>
                <MapPin size={11} /> Lugar
              </label>
              <input
                id="event-location"
                value={formData.location}
                placeholder="Ej: Salón principal, Calle 23 #456"
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    location: event.target.value,
                  }))
                }
                onFocus={() => setFocused("location")}
                onBlur={() => setFocused(null)}
                className={`${baseInput} ${focusClass("location")}`}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="event-url" className={labelClass}>
                <LinkIcon size={11} /> Enlace de inscripción
              </label>
              <input
                id="event-url"
                type="url"
                value={formData.eventUrl}
                placeholder="https://..."
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    eventUrl: event.target.value,
                  }))
                }
                onFocus={() => setFocused("url")}
                onBlur={() => setFocused(null)}
                className={`${baseInput} ${focusClass("url")}`}
              />
            </div>
          </div>
        </Section>

        {/* Portada */}
        <Section
          title="Portada"
          hint="Se mostrará como cabecera del evento en la tienda."
        >
          {imagePreviewSrc ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border">
              <Image
                src={imagePreviewSrc}
                alt="Portada del evento"
                fill
                sizes="(min-width:768px) 768px, 100vw"
                className="object-cover"
              />
              <div className="absolute right-2 top-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    // Quita la imagen actual para mostrar de nuevo el selector.
                    setNewImage(null);
                    setRemoveCurrentImage(true);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background/90 px-2.5 text-xs font-medium text-foreground backdrop-blur transition-colors hover:bg-background"
                >
                  <ImageIcon size={12} /> Cambiar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (newImage) {
                      setNewImage(null);
                      setRemoveCurrentImage(false);
                    } else {
                      setRemoveCurrentImage(true);
                    }
                  }}
                  aria-label="Quitar portada"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/90 text-white transition-colors hover:bg-destructive"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ) : (
            <ImageUploadDrag
              setImageNew={(image) => {
                setNewImage(image);
                setRemoveCurrentImage(false);
              }}
            />
          )}
        </Section>

        {/* Publicación */}
        <Section
          title="Publicación"
          hint="Decide si el evento ya es visible para tus clientes."
        >
          <div
            role="radiogroup"
            aria-label="Estado del evento"
            className="grid gap-2 sm:grid-cols-3"
          >
            {STATUS_OPTIONS.map(({ value, label, description, icon: Icon }) => {
              const active = formData.status === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    setFormData((previous) => ({ ...previous, status: value }))
                  }
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                      : "border-border hover:border-primary/40"
                  }`}
                >
                  <span
                    className={`flex items-center gap-1.5 text-sm font-medium ${
                      active ? "text-primary" : "text-foreground"
                    }`}
                  >
                    <Icon size={14} /> {label}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {description}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>
      </div>

      <StickyActionBar
        status={
          <SaveStatusText
            saving={saving}
            missingFields={missingFields}
            savedLabel={
              initialEvent ? "Listo para guardar cambios" : "Listo para crear"
            }
          />
        }
        actions={
          <>
            <DockButton
              variant="outline"
              compact
              icon={ArrowLeft}
              label="Cancelar"
              onClick={() => router.push("/content/events")}
            />
            <DockButton
              icon={Save}
              label={initialEvent ? "Guardar cambios" : "Crear evento"}
              mobileLabel="Guardar"
              loading={saving}
              onClick={handleSubmit}
              disabled={saving}
            />
          </>
        }
      />
    </div>
  );
}
