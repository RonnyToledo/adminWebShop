"use client";

import React, { useState, useEffect } from "react";
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Plus,
  UserPlus,
  Mail,
  Check,
  X,
  Loader2,
  Store,
  LogOut,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { authService } from "@/lib/supabase";

const STATUS_CONFIG = {
  pending: {
    icon: Clock,
    bg: "bg-amber-50 border-amber-200",
    iconColor: "text-amber-600",
    label: "Solicitud pendiente",
    desc: "El administrador está revisando tu solicitud.",
  },
  approved: {
    icon: CheckCircle,
    bg: "bg-green-50 border-green-200",
    iconColor: "text-green-600",
    label: "¡Aprobado!",
    desc: "Tu tienda fue creada.",
    action: { label: "Ir al Dashboard", href: "/" },
  },
  rejected: {
    icon: AlertCircle,
    bg: "bg-red-50 border-red-200",
    iconColor: "text-red-600",
    label: "Solicitud rechazada",
    desc: "Revisa los datos y envía una nueva solicitud, o contacta con soporte.",
  },
};

const ROLE_LABELS = {
  admin: "Admin",
  editor: "Editor",
  analyst: "Analista",
  support: "Soporte",
};

const PLAN_LABELS = {
  trial: "Prueba gratuita",
  starter: "Starter",
  growth: "Growth",
  pro: "Pro",
  business: "Business",
};

function OwnerOnboardingProgress({ step, status }) {
  const stages = [
    "Cuenta creada",
    "Solicitud enviada",
    status === "rejected" ? "Actualizar solicitud" : "Revisión del equipo",
  ];

  return (
    <div className="space-y-2.5 py-1" aria-label="Progreso para crear tu tienda">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>Tu camino como propietario</span>
        <span>{step} de {stages.length} avances</span>
      </div>
      <div
        role="progressbar"
        aria-label="Progreso para crear tu tienda"
        aria-valuemin={0}
        aria-valuemax={stages.length}
        aria-valuenow={step}
        className="h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${(step / stages.length) * 100}%` }}
        />
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {stages.map((label, index) => {
          const done = index < step;
          const current = index === step;
          return (
            <li
              key={label}
              aria-current={current ? "step" : undefined}
              className={`flex items-center gap-1.5 text-[10px] leading-tight ${
                done
                  ? "text-slate-200"
                  : current
                    ? "font-medium text-white"
                    : "text-slate-500"
              }`}
            >
              <span
                className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${
                  done
                    ? "bg-primary/25 text-primary"
                    : current
                      ? "border border-primary/70 text-primary"
                      : "border border-white/15 text-slate-500"
                }`}
              >
                {done ? <Check size={10} /> : index + 1}
              </span>
              <span>{label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function WelcomeComponent({
  user,
  requestedPlan,
  requestedBillingPeriod,
  planSaveError = false,
}) {
  const [ownerRequest, setOwnerRequest] = useState(null); // última solicitud de tienda propia
  const [pendingInvites, setPendingInvites] = useState([]); // invitaciones recibidas
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showOwnerRequestForm, setShowOwnerRequestForm] = useState(false);
  const [actioningInvite, setActioningInvite] = useState(null); // id del invite en acción
  const [error, setError] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [trialAvailable, setTrialAvailable] = useState(null);
  const [trialStatusError, setTrialStatusError] = useState(null);
  const [trialRequested, setTrialRequested] = useState(
    requestedPlan === "trial",
  );

  // ─── carga inicial ────────────────────────────────────────────────────────
  useEffect(() => {
    async function load() {
      try {
        const [reqRes, invRes] = await Promise.all([
          fetch("/api/user/request-owner"),
          fetch("/api/user/invites"), // nuevo endpoint (ver abajo)
        ]);

        const [reqData, invData] = await Promise.all([
          reqRes.json(),
          invRes.json(),
        ]);
        if (!reqRes.ok) {
          throw new Error(
            reqData?.message || "No se pudo consultar la solicitud de tienda.",
          );
        }
        if (!invRes.ok) {
          throw new Error(
            invData?.message || "No se pudieron consultar las invitaciones.",
          );
        }

        if (reqData.requests?.length > 0) {
          // Ordenar por fecha y tomar la más reciente
          const sorted = [...reqData.requests].sort(
            (a, b) => new Date(b.created_at) - new Date(a.created_at),
          );
          setOwnerRequest(sorted[0]);
        }
        setTrialAvailable(reqData.trial_available);
        setTrialStatusError(reqData.trial_status_error ?? null);

        if (invData.invites) {
          setPendingInvites(invData.invites);
        }
      } catch (e) {
        console.error(e);
        setError(e.message || "No se pudo cargar el estado de tu cuenta.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // ─── solicitar tienda ─────────────────────────────────────────────────────
  async function handleRequestStore(event) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const formData = new FormData(event.currentTarget);

    try {
      const res = await fetch("/api/user/request-owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_name: formData.get("store_name"),
          store_type: formData.get("store_type"),
          country: formData.get("country"),
          provincia: formData.get("provincia"),
          phone: formData.get("phone"),
          requested_plan: requestedPlan,
          requested_billing_period: requestedBillingPeriod,
          trial_requested: trialRequested,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || "No se pudo enviar la solicitud.");
      }

      setOwnerRequest({
        id: data.request_id,
        status: "pending",
        created_at: new Date().toISOString(),
        requested_plan: requestedPlan,
        requested_billing_period: requestedBillingPeriod,
        trial_requested: trialRequested,
      });
      setShowOwnerRequestForm(false);
      toast.success("Solicitud enviada", {
        description:
          data.message || "El equipo revisará los datos de tu negocio.",
      });
    } catch (requestError) {
      setError(requestError.message || "No se pudo enviar la solicitud.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await authService.signOut();
      window.location.replace("/login");
    } catch (e) {
      setLoggingOut(false);
      toast.error("No se pudo cerrar sesión", {
        description: e.message || "Intenta nuevamente.",
      });
    }
  }

  // ─── responder invitación recibida ────────────────────────────────────
  async function handleRespondInvite(inviteId, accept) {
    setError(null);
    setActioningInvite(inviteId);
    try {
      const res = await fetch("/api/user/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: inviteId,
          action: accept ? "accept" : "decline",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || "No se pudo procesar la invitación");
      }

      setPendingInvites((prev) => prev.filter((inv) => inv.id !== inviteId));

      if (accept) {
        toast.success("Invitación aceptada", {
          description: "Ya eres parte del equipo. Redirigiendo…",
        });
        // Recarga completa: el layout vuelve a resolver el store con la
        // membresía recién creada (compatibilidad con cualquier gating).
        window.location.assign("/");
      } else {
        toast.success("Invitación rechazada");
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setActioningInvite(null);
    }
  }

  // ─── cancelar solicitud de tienda ─────────────────────────────────────────
  async function handleCancelRequest() {
    if (!ownerRequest?.id) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/user/request-owner?id=${ownerRequest.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "No se pudo cancelar");
      setOwnerRequest(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  // ─── helpers UI ──────────────────────────────────────────────────────────
  const statusInfo = ownerRequest?.status
    ? STATUS_CONFIG[ownerRequest.status]
    : null;

  const hasPendingRequest = ownerRequest?.status === "pending";
  const hasRejectedRequest = ownerRequest?.status === "rejected";
  const showRequestForm = !ownerRequest || hasRejectedRequest;
  const ownerProgressStep =
    ownerRequest?.status === "approved"
      ? 3
      : ownerRequest
        ? 2
        : 1;

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 p-4"
        role="status"
        aria-live="polite"
        aria-label="Cargando tu invitaciones y datos de tienda"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 size={28} className="animate-spin text-slate-400" aria-hidden />
          <p className="text-sm text-slate-400">Preparando tu experiencia de tienda...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="text-center flex-1 space-y-1">
            <h1 className="text-3xl font-bold text-white">
              Bienvenido{user?.name ? `, ${user.name}` : ""}
            </h1>
            <p className="text-slate-400 text-sm">
              {pendingInvites.length > 0
                ? "Tenés invitaciones pendientes para unirte a un equipo"
                : "Elegí cómo querés comenzar"}
            </p>
          </div>
        </div>

        {requestedPlan && (
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
            Plan seleccionado:{" "}
            <span className="font-semibold text-white">
              {PLAN_LABELS[requestedPlan] ?? requestedPlan}
            </span>
            {requestedBillingPeriod === "yearly"
              ? " · anual, pago único"
              : requestedBillingPeriod === "trial"
                ? " · prueba de 7 días"
                : " · mensual"}
            . La selección se envía al administrador como preferencia; no se
            procesa un cobro online.
          </div>
        )}
        {planSaveError && (
          <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            No se pudo guardar el plan seleccionado en tu cuenta. Vuelve a elegirlo antes de continuar o contacta al administrador.
          </div>
        )}

        {/* Error global */}
        {error && (
          <div className="flex items-start gap-2 p-3 bg-red-900/40 border border-red-700/50 rounded-xl text-red-300 text-sm">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-auto shrink-0">
              <X size={14} />
            </button>
          </div>
        )}

        {/* ── Invitaciones recibidas ── */}
        {pendingInvites.length > 0 && (
          <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2">
              <Mail size={15} className="text-slate-300" />
              <h2 className="text-sm font-medium text-white">
                Invitaciones recibidas
              </h2>
              <span className="ml-auto text-xs bg-primary/20 text-primary px-2 py-0.5 rounded-full font-medium">
                {pendingInvites.length}
              </span>
            </div>

            {pendingInvites.map((inv) => {
              const isActioning = actioningInvite === inv.id;
              return (
                <div
                  key={inv.id}
                  className="flex items-center gap-4 px-5 py-4 border-b border-white/5 last:border-0"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                    <Store size={16} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      {inv.store_name ?? "Tienda"}
                    </p>
                    <p className="text-xs text-slate-400">
                      Rol:{" "}
                      <span className="text-slate-300 font-medium">
                        {ROLE_LABELS[inv.role] ?? inv.role}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      disabled={isActioning}
                      type="button"
                      onClick={() => handleRespondInvite(inv.id, false)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-900/30 transition-colors disabled:opacity-40"
                      title="Rechazar"
                      aria-label="Rechazar invitación"
                    >
                      {isActioning ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <X size={14} />
                      )}
                    </button>
                    <button
                      disabled={isActioning}
                      type="button"
                      onClick={() => handleRespondInvite(inv.id, true)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors disabled:opacity-40"
                      title="Aceptar"
                      aria-label="Aceptar invitación"
                    >
                      {isActioning ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <>
                          <Check size={12} /> Aceptar
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Estado de solicitud de tienda propia ── */}
        {statusInfo && ownerRequest && (
          <div
            className={`flex items-start gap-3 p-4 border-2 rounded-2xl ${statusInfo.bg}`}
          >
            <statusInfo.icon
              size={18}
              className={`shrink-0 mt-0.5 ${statusInfo.iconColor}`}
            />
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-semibold ${statusInfo.iconColor}`}>
                {statusInfo.label}
              </p>
              <p className="text-sm text-slate-600 mt-0.5">{statusInfo.desc}</p>
              <OwnerOnboardingProgress
                step={ownerProgressStep}
                status={ownerRequest.status}
              />
              {ownerRequest.trial_requested && (
                <p className="mt-2 text-xs text-slate-600">
                  También solicitaste la prueba gratuita de 7 días.
                </p>
              )}
              {statusInfo.action && (
                <Link href={statusInfo.action.href}>
                  <button className="mt-2 px-4 py-1.5 bg-green-600 text-white text-xs font-medium rounded-lg hover:bg-green-700 transition-colors">
                    {statusInfo.action.label}
                  </button>
                </Link>
              )}
            </div>
            {/* Cancelar solicitud pendiente */}
            {hasPendingRequest && (
              <button
                onClick={handleCancelRequest}
                disabled={submitting}
                className="shrink-0 text-xs text-slate-400 hover:text-red-500 transition-colors disabled:opacity-40"
                title="Cancelar solicitud"
              >
                {submitting ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <X size={14} />
                )}
              </button>
            )}
          </div>
        )}

        {/* ── Opciones para nuevos usuarios ── */}
        {showRequestForm && (
          <div className="grid sm:grid-cols-2 gap-4">
            {/* Crear tienda */}
            <div className="bg-white/5 border border-white/10 hover:border-primary/50 rounded-2xl p-5 space-y-4 transition-colors">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-blue-500/20 flex items-center justify-center">
                  <Plus size={16} className="text-blue-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Crear mi tienda
                  </p>
                  <p className="text-xs text-slate-400">Solicitud a un admin</p>
                </div>
              </div>
              <OwnerOnboardingProgress step={ownerProgressStep} />
              <p className="text-xs text-slate-400">
                Tu cuenta ya está lista. Ese es tu primer avance; completa los
                datos del negocio para solicitar la revisión.
              </p>
              <ul className="text-xs text-slate-400 space-y-1.5">
                <li className="flex items-center gap-1.5">
                  <Check size={11} className="text-primary" /> Sé dueño (owner)
                </li>
                <li className="flex items-center gap-1.5">
                  <Check size={11} className="text-primary" /> Control total de
                  productos
                </li>
                <li className="flex items-center gap-1.5">
                  <Check size={11} className="text-primary" /> Gestioná tu
                  equipo
                </li>
              </ul>
              {showOwnerRequestForm ? (
                <form
                  id="owner-request-form"
                  aria-label="Solicitud para crear una tienda"
                  onSubmit={handleRequestStore}
                  className="space-y-3"
                >
                  <label className="block space-y-1.5 text-xs text-slate-300">
                    <span>Nombre del negocio</span>
                    <input
                      name="store_name"
                      required
                      maxLength={120}
                      placeholder="Ej.: Café Central"
                      className="w-full rounded-lg border border-white/15 bg-slate-950/30 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                  </label>
                  <label className="block space-y-1.5 text-xs text-slate-300">
                    <span>Tipo de negocio</span>
                    <input
                      name="store_type"
                      required
                      maxLength={80}
                      placeholder="Cafetería, tienda, restaurante…"
                      className="w-full rounded-lg border border-white/15 bg-slate-950/30 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1.5 text-xs text-slate-300">
                      <span>País</span>
                      <input
                        name="country"
                        required
                        maxLength={80}
                        placeholder="Cuba"
                        className="w-full rounded-lg border border-white/15 bg-slate-950/30 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      />
                    </label>
                    <label className="block space-y-1.5 text-xs text-slate-300">
                      <span>Provincia o región</span>
                      <input
                        name="provincia"
                        required
                        maxLength={100}
                        placeholder="La Habana"
                        className="w-full rounded-lg border border-white/15 bg-slate-950/30 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1.5 text-xs text-slate-300">
                    <span>Teléfono de contacto (opcional)</span>
                    <input
                      name="phone"
                      type="tel"
                      maxLength={32}
                      placeholder="Número de contacto"
                      className="w-full rounded-lg border border-white/15 bg-slate-950/30 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                  </label>
                  {trialAvailable === true && (
                    <label className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs text-slate-200">
                      <input
                        type="checkbox"
                        checked={trialRequested}
                        onChange={(event) =>
                          setTrialRequested(event.target.checked)
                        }
                        className="mt-0.5 h-4 w-4 accent-primary"
                      />
                      <span>
                        <span className="block font-medium text-white">
                          Solicitar prueba gratuita de 7 días
                        </span>
                        <span className="mt-1 block text-slate-300">
                          Se activa cuando se apruebe y cree tu tienda. Solo
                          puedes solicitarla una vez por cuenta.
                        </span>
                      </span>
                    </label>
                  )}
                  {trialAvailable === false && (
                    <p className="text-xs text-slate-400">
                      Esta cuenta ya solicitó su prueba gratuita.
                    </p>
                  )}
                  {trialStatusError && (
                    <p role="alert" className="text-xs text-amber-300">
                      {trialStatusError} Puedes enviar la solicitud sin prueba
                      y contactar al administrador para continuar.
                    </p>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowOwnerRequestForm(false)}
                      disabled={submitting}
                      className="flex-1 rounded-xl border border-white/15 px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-white/5 disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Plus size={14} />
                      )}
                      Enviar solicitud
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setTrialRequested(requestedPlan === "trial");
                    setShowOwnerRequestForm(true);
                  }}
                  aria-expanded={showOwnerRequestForm}
                  aria-controls="owner-request-form"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  <Plus size={13} />
                  {hasRejectedRequest
                    ? "Enviar una nueva solicitud"
                    : "Solicitar tienda"}
                </button>
              )}
            </div>

            {/* Unirse a equipo */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-green-500/20 flex items-center justify-center">
                  <UserPlus size={16} className="text-green-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Unirme a un equipo
                  </p>
                  <p className="text-xs text-slate-400">Esperando invitación</p>
                </div>
              </div>
              <ul className="text-xs text-slate-400 space-y-1.5">
                <li className="flex items-center gap-1.5">
                  <Check size={11} className="text-green-400" /> Roles
                  específicos
                </li>
                <li className="flex items-center gap-1.5">
                  <Check size={11} className="text-green-400" /> Sin admin
                  overhead
                </li>
                <li className="flex items-center gap-1.5">
                  <Check size={11} className="text-green-400" /> Empezá a
                  colaborar
                </li>
              </ul>
              <div className="py-2 px-3 bg-white/5 rounded-xl text-xs text-slate-400 flex items-center gap-2">
                <Mail size={12} className="shrink-0" />
                Pedile a un owner que te haga colaborador
              </div>
            </div>
          </div>
        )}

        {/* Soporte */}
        <p className="text-center text-xs text-slate-500">
          ¿Necesitás ayuda?{" "}
          <Link
            href="/contact"
            className="text-slate-400 hover:text-white transition-colors underline underline-offset-2"
          >
            Contactar soporte
          </Link>
        </p>
        <div className="flex items-center justify-center mt-6">
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="shrink-0 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loggingOut ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <LogOut size={14} />
            )}
            <span className="hidden sm:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </div>
  );
}
