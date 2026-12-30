"use client";

import React, { useState, useEffect, useContext, useMemo } from "react";

import {
  Pencil,
  LoaderIcon,
  Trash2,
  EyeOff,
  Eye,
  XCircle,
  Clock3,
  CalendarClock,
  Plus,
  CalendarDays,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { fetchPlanData } from "@/lib/supabaseApi";
import { ThemeContext } from "@/context/useContext";
import Link from "next/link";
import Image from "next/image";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogCancel,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogHeader,
  AlertDialogDescription,
} from "@/components/ui/alert-dialog";
import { useRouter } from "next/navigation";
import { getStoreDateKey, resolveStoreTimeZone } from "@/lib/time";

const logoAdmin = "/icon-192x192.svg";

function createEventFormatters(timeZone) {
  return {
    date: new Intl.DateTimeFormat("es-ES", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone,
    }),
    time: new Intl.DateTimeFormat("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    }),
    month: new Intl.DateTimeFormat("es-ES", {
      month: "short",
      timeZone,
    }),
    day: new Intl.DateTimeFormat("es-ES", {
      day: "numeric",
      timeZone,
    }),
  };
}

const FILTERS = [
  { id: "all", label: "Todos" },
  { id: "upcoming", label: "Próximos" },
  { id: "past", label: "Pasados" },
  { id: "draft", label: "Borradores" },
];

function eventWindow(event) {
  const start = new Date(event.starts_at).getTime();
  const end = event.ends_at
    ? new Date(event.ends_at).getTime()
    : start + 2 * 60 * 60 * 1000;
  return { start, end };
}

function getEventState(event, now = Date.now()) {
  if (event.status === "draft") {
    return {
      id: "draft",
      label: "Borrador",
      icon: EyeOff,
      className: "border-border bg-secondary text-muted-foreground",
    };
  }
  if (event.status === "cancelled") {
    return {
      id: "cancelled",
      label: "Cancelado",
      icon: XCircle,
      className: "border-destructive/25 bg-destructive/10 text-destructive",
    };
  }

  const { start, end } = eventWindow(event);
  if (now < start) {
    return {
      id: "upcoming",
      label: "Próximo",
      icon: CalendarClock,
      className: "border-primary/25 bg-primary/10 text-primary",
    };
  }
  if (now <= end) {
    return {
      id: "ongoing",
      label: "En curso",
      icon: Clock3,
      className:
        "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    };
  }
  return {
    id: "past",
    label: "Finalizado",
    icon: Eye,
    className: "border-border bg-secondary/60 text-muted-foreground",
  };
}

function formatEventDate(event, timeZone) {
  const start = new Date(event.starts_at);
  if (Number.isNaN(start.getTime())) return "Fecha pendiente";
  const formatters = createEventFormatters(timeZone);
  const startLabel = `${formatters.date.format(start)} · ${formatters.time.format(start)}`;
  if (!event.ends_at) return startLabel;

  const end = new Date(event.ends_at);
  if (Number.isNaN(end.getTime())) return startLabel;

  const sameDay = getStoreDateKey(start, timeZone) === getStoreDateKey(end, timeZone);
  return sameDay
    ? `${startLabel} – ${formatters.time.format(end)}`
    : `${startLabel} – ${formatters.date.format(end)} · ${formatters.time.format(end)}`;
}

// Determinar si mostrar el botón "Nuevo evento" según el plan
const getShowNewEventButton = (planAllowsEvents) => {
  // Si no hay datos de plan, mostrar por defecto (para no bloquear)
  if (planAllowsEvents === null) return true;
  // Si tiene plan activo (trial o paid), permitir
  return planAllowsEvents;
};

export default function EventsPage({ initialData }) {
  const { webshop } = useContext(ThemeContext);
  const router = useRouter();
  const store = initialData?.store ?? webshop?.store ?? {};
  const timeZone = resolveStoreTimeZone(store?.timezone_name).timeZone;
  const formatters = useMemo(() => createEventFormatters(timeZone), [timeZone]);
  const [events, setEvents] = useState(initialData?.store?.events ?? []);
  const [filter, setFilter] = useState("all");
  const [deletingId, setDeletingId] = useState(null);
  const [pendingEvent, setPendingEvent] = useState(null);
  const serverNowMs = Date.parse(
    initialData?.server_now ?? webshop?.server_now ?? "",
  );
  const serverOffsetMs = useMemo(
    () => (Number.isFinite(serverNowMs) ? serverNowMs - Date.now() : 0),
    [serverNowMs],
  );
  const [now, setNow] = useState(() => Date.now() + serverOffsetMs);

  useEffect(() => {
    const timer = setInterval(
      () => setNow(Date.now() + serverOffsetMs),
      30_000,
    );
    return () => clearInterval(timer);
  }, [serverOffsetMs]);
  const [planAllowsEvents, setPlanAllowsEvents] = useState(null);

  // Cargar validación de plan al montar el componente
  useEffect(() => {
    const loadPlan = async () => {
      const userId = initialData?.store?.userId ?? webshop?.user?.userId;
      if (!userId) {
        setPlanAllowsEvents(null);
        return;
      }
      const result = await fetchPlanData(userId);
      if (result.error) {
        console.error("[EventsPlan] Error fetching plan:", result.error);
        setPlanAllowsEvents(null);
        return;
      }
      // Permitimos events si hay suscripción activa (plan_id distinto de trial o null)
      const hasActiveSubscription =
        result.data?.subscription?.status === "active" ||
        result.data?.subscription?.status === "trial";
      setPlanAllowsEvents(hasActiveSubscription);
    };
    loadPlan();
  }, [initialData, webshop.user?.userId]);

  const eventsWithState = useMemo(
    () =>
      events
        .map((event) => ({ event, state: getEventState(event, now) }))
        .sort((first, second) => {
          const a = eventWindow(first.event).start;
          const b = eventWindow(second.event).start;
          return a - b;
        }),
    [events, now],
  );

  const counts = useMemo(() => {
    return eventsWithState.reduce(
      (acc, item) => {
        acc.all += 1;
        acc[item.state.id] = (acc[item.state.id] ?? 0) + 1;
        return acc;
      },
      { all: 0, upcoming: 0, ongoing: 0, past: 0, draft: 0, cancelled: 0 },
    );
  }, [eventsWithState]);

  const visibleEvents = eventsWithState.filter(({ state }) => {
    if (filter === "all") return true;
    if (filter === "upcoming")
      return state.id === "upcoming" || state.id === "ongoing";
    return state.id === filter;
  });

  async function deleteEvent(event) {
    if (!event?.id) return;
    setDeletingId(event.id);
    const url = `/api/tienda/${store?.sitioweb}/event`;
    const form = new FormData();
    form.append("id", event.id);
    form.append("ui_store", store?.UUID ?? "");

    try {
      // Antes el FormData se construía pero no se enviaba: ahora viaja en el body.
      const request = fetch(url, { method: "DELETE", body: form }).then(
        async (response) => {
          if (!response.ok) {
            const body = await response.json().catch(() => null);
            throw new Error(body?.error || "No se pudo eliminar el evento.");
          }
          return response;
        },
      );

      await toast.promise(request, {
        loading: "Eliminando evento...",
        success: () => {
          setEvents((current) =>
            current.filter((item) => item.id !== event.id),
          );
          router.refresh();
          return "Evento eliminado";
        },
        error: (error) => {
          console.error(error);
          return error?.message || "Error al eliminar el evento";
        },
      });
    } catch (error) {
      console.error(error);
    } finally {
      setDeletingId(null);
    }
  }

  // Variable booleana para el botón
  const showNewEvent = getShowNewEventButton(planAllowsEvents);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
            Contenido
          </p>
          <h1 className="text-2xl font-normal italic text-foreground">
            Eventos
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Crea y planifica actividades para tu tienda.
          </p>
        </div>

        {showNewEvent ? (
          <Link
            href="/content/events/new"
            className="inline-flex h-10 items-center gap-2 self-start rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:self-auto"
          >
            <Plus size={15} /> Nuevo evento
          </Link>
        ) : (
          <Link
            href="/billing/plans"
            className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-border px-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground sm:self-auto"
          >
            Mejorar plan para crear eventos
          </Link>
        )}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((option) => {
          const active = filter === option.id;
          const count =
            option.id === "all"
              ? counts.all
              : option.id === "upcoming"
                ? counts.upcoming + counts.ongoing
                : (counts[option.id] ?? 0);
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setFilter(option.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {option.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? "bg-white/20" : "bg-secondary"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grilla */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleEvents.map(({ event, state }, index) => {
          const StateIcon = state.icon;
          const start = new Date(event.starts_at);
          const validStart = !Number.isNaN(start.getTime());
          return (
            <motion.div
              key={event.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04 }}
              className="group flex flex-col overflow-hidden rounded-xl border border-border bg-background transition-colors hover:border-primary/30"
            >
              <div className="relative h-40 w-full overflow-hidden bg-secondary">
                <Image
                  src={event.cover_image || logoAdmin}
                  alt={event.title}
                  fill
                  sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/35 via-transparent to-transparent" />
                <span
                  className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium backdrop-blur ${state.className}`}
                >
                  <StateIcon size={12} />
                  {state.label}
                </span>
                {validStart && (
                  <div className="absolute right-3 top-3 flex w-11 flex-col items-center rounded-lg border border-border bg-background/90 py-1 backdrop-blur">
                    <span className="text-[9px] font-medium uppercase tracking-wider text-primary">
                      {formatters.month.format(start).replace(".", "")}
                    </span>
                    <span className="text-base font-medium leading-none text-foreground">
                      {formatters.day.format(start)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-3 p-4">
                <div className="flex-1 space-y-1.5">
                  <h3 className="line-clamp-2 text-sm font-medium text-foreground">
                    {event.title}
                  </h3>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarDays size={12} className="shrink-0" />
                    <span className="line-clamp-1">
                      {formatEventDate(event, timeZone)}
                    </span>
                  </p>
                  {event.location && (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin size={12} className="shrink-0" />
                      <span className="line-clamp-1">{event.location}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="line-clamp-1 text-[11px] text-muted-foreground">
                    /eventos/{event.slug}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      href={`/content/events/${event.id}/edit`}
                      aria-label={`Editar ${event.title}`}
                      title="Editar evento"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                    >
                      <Pencil size={14} />
                    </Link>
                    <button
                      type="button"
                      disabled={Boolean(deletingId)}
                      onClick={() => setPendingEvent(event)}
                      aria-label={`Eliminar ${event.title}`}
                      title="Eliminar evento"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    >
                      {deletingId === event.id ? (
                        <LoaderIcon size={14} className="animate-spin" />
                      ) : (
                        <Trash2 size={14} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Estado vacío */}
      {visibleEvents.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-4 py-20">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary">
            <CalendarDays size={22} className="text-muted-foreground" />
          </div>
          <div className="max-w-sm text-center">
            <p className="font-medium text-foreground">
              {filter === "all"
                ? "Aún no hay eventos"
                : filter === "draft"
                  ? "Sin borradores"
                  : filter === "past"
                    ? "Sin eventos pasados"
                    : "Sin eventos próximos"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {filter === "all"
                ? "Crea tu primer evento y planifica la fecha, el lugar y la portada."
                : "Cambia el filtro o crea un evento nuevo para verlo aquí."}
            </p>
            {showNewEvent && (
              <Link
                href="/content/events/new"
                className="mt-3 inline-block text-xs text-primary transition-colors hover:underline"
              >
                Crear evento →
              </Link>
            )}
          </div>
        </div>
      )}

      <AlertDialog
        open={Boolean(pendingEvent)}
        onOpenChange={(open) => !open && setPendingEvent(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Eliminar “{pendingEvent?.title}”?
            </AlertDialogTitle>
            <AlertDialogDescription>
              El evento se eliminará del panel y de la página pública de tu
              tienda. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const event = pendingEvent;
                setPendingEvent(null);
                if (event) deleteEvent(event);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Eliminar evento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
