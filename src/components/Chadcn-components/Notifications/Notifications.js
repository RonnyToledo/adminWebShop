"use client";
import { useEffect, useState } from "react";
import { Bell, BellOff, Check, CheckCheck, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supa";
import { mapNotification } from "@/lib/schema-compat";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "@formkit/tempo";
import { cn } from "@/lib/utils";
import PushNotificationControl from "./PushNotificationControl";

// ─── Tabs ─────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "all", label: "Todas" },
  { id: "unread", label: "No vistas" },
  { id: "read", label: "Vistas" },
];

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function NotificationSkeleton() {
  return (
    <div
      className="flex animate-pulse items-start gap-3 px-4 py-3.5"
      aria-hidden="true"
    >
      <div className="mt-0.5 size-8 shrink-0 rounded-full bg-secondary" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-3/4 rounded bg-secondary" />
        <div className="h-3 w-1/3 rounded bg-secondary" />
      </div>
    </div>
  );
}

// ─── NotificationItem ─────────────────────────────────────────────────────────
function NotificationItem({ notif, onMarkRead }) {
  const body = (
    <>
      <p
        className={cn(
          "text-sm leading-relaxed",
          notif.visto ? "text-muted-foreground" : "font-medium text-foreground",
        )}
      >
        {notif.mensaje}
      </p>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {notif.created_at ? format(new Date(notif.created_at), "full") : "—"}
      </p>
    </>
  );

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -8 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "relative flex items-start gap-3 border-b border-border px-4 py-3.5 transition-colors last:border-0",
        notif.visto ? "hover:bg-secondary/30" : "bg-primary/5 hover:bg-primary/10",
      )}
    >
      {/* Barra de acento: indica "no vista" sin depender solo del color del icono */}
      {!notif.visto && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-0.5 bg-primary"
        />
      )}

      <div
        className={cn(
          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
          notif.visto ? "bg-secondary" : "bg-primary/15",
        )}
      >
        {notif.visto ? (
          <BellOff
            size={14}
            className="text-muted-foreground"
            aria-hidden="true"
          />
        ) : (
          <Bell size={14} className="text-primary" aria-hidden="true" />
        )}
      </div>

      {notif.link ? (
        <a
          href={notif.link}
          className="min-w-0 flex-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {body}
        </a>
      ) : (
        <div className="min-w-0 flex-1">{body}</div>
      )}

      {!notif.visto && (
        <button
          type="button"
          onClick={() => onMarkRead(notif.id)}
          title="Marcar como vista"
          aria-label="Marcar como vista"
          className="-mr-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Check size={16} aria-hidden="true" />
        </button>
      )}
    </motion.li>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function NotificationsPage({ userId, initialNotifications = [], initialError = "" }) {
  const [notifications, setNotifications] = useState(() => initialNotifications);
  const [loading] = useState(false);
  const [loadError] = useState(initialError);
  const [marking, setMarking] = useState(false);
  const [activeTab, setActiveTab] = useState("all");
  // Los datos iniciales llegan desde page.js. El cliente solo mantiene
  // la suscripción realtime para reflejar cambios posteriores.
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("notifications-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setNotifications((prev) => [mapNotification(payload.new), ...prev]);
          }
          if (payload.eventType === "UPDATE") {
            setNotifications((prev) =>
              prev.map((n) => (n.id === payload.new.id ? mapNotification(payload.new) : n)),
            );
          }
          if (payload.eventType === "DELETE") {
            setNotifications((prev) =>
              prev.filter((n) => n.id !== payload.old.id),
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // ── Marcar una como vista ────────────────────────────────────────────────
  async function markAsRead(id) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, visto: true } : n)),
    );
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  }

  // ── Marcar todas como vistas ─────────────────────────────────────────────
  async function markAllAsRead() {
    if (!userId) return;
    setMarking(true);
    const unreadIds = notifications.filter((n) => !n.visto).map((n) => n.id);
    if (unreadIds.length === 0) {
      setMarking(false);
      return;
    }

    setNotifications((prev) => prev.map((n) => ({ ...n, visto: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", unreadIds);
    setMarking(false);
  }

  // ── Filtrado por tab ─────────────────────────────────────────────────────
  const filtered = notifications.filter((n) => {
    if (activeTab === "unread") return !n.visto;
    if (activeTab === "read") return n.visto;
    return true;
  });

  const unreadCount = notifications.filter((n) => !n.visto).length;

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 p-4 sm:p-6">
      {/* Cabecera: título + acción principal de la lista */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">
            Notificaciones
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {unreadCount > 0
              ? `${unreadCount} sin leer`
              : "Estás al día"}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllAsRead}
            disabled={marking}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            {marking ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <CheckCheck size={14} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Marcar todas como vistas</span>
            <span className="sm:hidden">Leer todo</span>
          </button>
        )}
      </div>

      {/* Ajustes de push: secundario, en su propia fila */}
      <div className="rounded-xl border border-border bg-card px-4 py-3">
        <PushNotificationControl userId={userId} />
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Filtrar notificaciones"
        className="flex w-fit gap-1 rounded-xl bg-secondary/50 p-1"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-[background-color,color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              activeTab === tab.id
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.id === "unread" && unreadCount > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[11px] tabular-nums text-primary-foreground">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {loadError ? (
        <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          No se pudieron cargar las notificaciones. Actualiza la página para volver a intentarlo.
        </p>
      ) : null}

      {/* Lista */}
      <div className="overflow-hidden rounded-xl border border-border bg-background">
        {loading ? (
          <div role="status" aria-label="Cargando notificaciones">
            <NotificationSkeleton />
            <NotificationSkeleton />
            <NotificationSkeleton />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-16 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-secondary">
              <Bell
                size={20}
                className="text-muted-foreground"
                aria-hidden="true"
              />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                {activeTab === "unread" ? "Todo leído" : "Sin notificaciones"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {activeTab === "unread"
                  ? "No tienes notificaciones pendientes"
                  : "Las notificaciones aparecerán aquí"}
              </p>
            </div>
          </div>
        ) : (
          <ul>
            <AnimatePresence mode="popLayout">
              {filtered.map((notif) => (
                <NotificationItem
                  key={notif.id}
                  notif={notif}
                  onMarkRead={markAsRead}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* Resumen */}
      {!loading && notifications.length > 0 && (
        <p className="text-center text-[11px] text-muted-foreground">
          {notifications.length} notificación
          {notifications.length !== 1 ? "es" : ""} · {unreadCount} sin leer
        </p>
      )}
    </div>
  );
}
