"use client";
import React, { useEffect, useState, useContext, useRef, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import "@github/relative-time-element";
import apiClient from "@/lib/apiClient";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/lib/supa";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Search,
  Calendar,
  Percent,
  GroupIcon,
  Trash2,
  Mail,
  Send,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import PlanGuard from "../Planes/PlanGuard";
import { useRouter } from "next/navigation";
import { useHeaderActions } from "@/context/useContext";

export function Marketing({ ThemeContext, initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const router = useRouter();
  const [discounts, setDiscounts] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading] = useState(false);
  const addDiscountLock = useRef(false);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [focused, setFocused] = useState(null);
  const [newDiscount, setNewDiscount] = useState({
    code: "",
    discount: 0,
    expiresAt: "",
  });
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [buyerSubscriberCount, setBuyerSubscriberCount] = useState(0);
  const [subscriberLoading, setSubscriberLoading] = useState(false);
  const [subscriberError, setSubscriberError] = useState("");
  const [buyerAudienceError, setBuyerAudienceError] = useState("");
  const [campaignAudience, setCampaignAudience] = useState("subscribers");
  const [campaignSubject, setCampaignSubject] = useState("");
  const [campaignMessage, setCampaignMessage] = useState("");
  const [campaignInstructions, setCampaignInstructions] = useState("");
  const [sendingCampaign, setSendingCampaign] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [improvingCampaign, setImprovingCampaign] = useState(false);

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  useEffect(() => {
    setDiscounts(webshop?.code || []);
  }, [webshop]);
  useEffect(() => {
    setFiltered(
      searchTerm !== ""
        ? discounts.filter((c) =>
            c.code.toLowerCase().includes(searchTerm.toLowerCase()),
          )
        : discounts,
    );
  }, [discounts, searchTerm]);

  useEffect(() => {
    const storeId = webshop?.store?.UUID;
    if (!storeId || !webshop?.store?.marketing) {
      setSubscriberCount(0);
      setBuyerSubscriberCount(0);
      setSubscriberError("");
      setBuyerAudienceError("");
      setSubscriberLoading(false);
      return;
    }

    const controller = new AbortController();
    setSubscriberLoading(true);
    setSubscriberError("");
    fetch(`/api/marketing?store_id=${encodeURIComponent(storeId)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.message || "No se pudo consultar la lista.");
        }
        return data;
      })
      .then((data) => {
        setSubscriberCount(data.confirmedSubscribers ?? 0);
        setBuyerSubscriberCount(data.confirmedBuyerSubscribers ?? null);
        setBuyerAudienceError(data.buyerAudienceError || "");
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setSubscriberError(error.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSubscriberLoading(false);
      });

    return () => controller.abort();
  }, [webshop?.store?.UUID, webshop?.store?.marketing]);

  const expiryOf = (code) => code?.expiresAt ?? code?.expires_at ?? null;
  const isExpired = (date, diff = 0) => {
    const time = date ? new Date(date).getTime() : NaN;
    if (Number.isNaN(time)) return false; // sin fecha válida no se marca expirado
    return time < new Date().setDate(new Date().getDate() + diff);
  };
  const formatExpiry = (date) => {
    const parsed = date ? new Date(date) : null;
    return parsed && !Number.isNaN(parsed.getTime())
      ? parsed.toLocaleDateString("es-ES")
      : "Sin fecha";
  };

  const handleAddDiscount = async () => {
    if (addDiscountLock.current) return;
    if (!newDiscount.code || !newDiscount.expiresAt) {
      toast.error("Faltan campos", {
        description: "Código y fecha de expiración son requeridos",
      });
      return;
    }
    addDiscountLock.current = true;
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("code", newDiscount.code);
      formData.append("discount", newDiscount.discount || 0);
      formData.append("expiresAt", newDiscount.expiresAt);
      formData.append("uid", webshop?.store?.UUID);
      const response = await apiClient.post(
        `/api/tienda/${webshop?.store?.sitioweb}/discountCode`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      setDiscounts((prev) => [...prev, ...(response.data ?? [])]);
      setNewDiscount({ code: "", discount: 0, expiresAt: "" });
      setIsAddDialogOpen(false);
      router.refresh();
      toast.success("Código creado");
    } catch (error) {
      console.error("Error al crear código de descuento:", error);
      toast.error("No se pudo guardar el código", {
        description:
          error?.response?.data?.message ??
          error?.message ??
          "Inténtalo de nuevo.",
      });
    } finally {
      addDiscountLock.current = false;
      setLoading(false);
    }
  };

  const handleRemoveDiscount = async (id) => {
    const deletePromise = apiClient.delete(
      `/api/tienda/${webshop?.store?.sitioweb}/discountCode?id=${id}`,
    );
    toast.promise(deletePromise, {
      loading: "Eliminando...",
      success: () => {
        setDiscounts((prev) => prev.filter((d) => d.id !== id));
        router.refresh();
        return "Código eliminado";
      },
      error: (err) => ("Error", { description: err?.message }),
    });
  };

  const handleSwitch = async (value) => {
    const supaPromise = new Promise(async (resolve, reject) => {
      try {
        const { data, error } = await supabase
          .from("stores")
          .update({ marketing: value })
          .eq("id_uuid", webshop?.store?.UUID);
        if (error) reject(error);
        else resolve(data);
      } catch (err) {
        reject(err);
      }
    });
    toast.promise(supaPromise, {
      loading: value ? "Activando marketing..." : "Desactivando...",
      success: () => {
        setWebshop((prev) => ({
          ...prev,
          store: { ...prev.store, marketing: value },
        }));
        router.refresh();
        return "Actualizado";
      },
      error: (err) => ("Error", { description: err?.message }),
    });
  };

  const activeCount = (discounts || []).filter(
    (c) => !isExpired(expiryOf(c), 0),
  ).length;
  const expiringCount = (discounts || []).filter((c) =>
    isExpired(expiryOf(c), 7),
  ).length;
  const canSendCampaign = ["owner", "admin"].includes(webshop?.store_role);
  const canWrite = ["owner", "admin", "write"].includes(webshop?.store_role);
  const audienceCount =
    campaignAudience === "buyers"
      ? (buyerSubscriberCount ?? 0)
      : subscriberCount;
  const pageActions = useMemo(
    () => [
      {
        id: "add-discount",
        label: "Agregar código",
        icon: Plus,
        disabled: !webshop?.store?.marketing,
        onSelect: () => setIsAddDialogOpen(true),
      },
      {
        id: "premium-customers",
        label: "Clientes premium",
        icon: GroupIcon,
        disabled: canWrite,
        href: "/marketing/premium-customers",
      },
      {
        id: "create-email-campaign",
        label: "Correo a clientes",
        icon: Mail,
        disabled: !canSendCampaign,
        onSelect: () =>
          document
            .getElementById("email-campaign")
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      },
    ],
    [canSendCampaign, canWrite, webshop?.store?.marketing],
  );
  useHeaderActions(pageActions);

  const handleSendCampaign = async (event) => {
    event.preventDefault();
    if (
      sendingCampaign ||
      !canSendCampaign ||
      audienceCount === 0 ||
      (campaignAudience === "buyers" &&
        (buyerSubscriberCount === null || buyerAudienceError))
    ) {
      return;
    }

    setSendingCampaign(true);
    try {
      const response = await fetch("/api/marketing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: webshop?.store?.UUID,
          audience: campaignAudience,
          subject: campaignSubject,
          message: campaignMessage,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "No se pudo enviar la campaña.");
      }

      if (data.failed > 0) {
        toast.error(data.message, {
          description: data.error || "Revisa la configuración de Resend.",
        });
      } else {
        toast.success(data.message);
      }
    } catch (error) {
      toast.error("No se pudo enviar la campaña", {
        description: error.message,
      });
    } finally {
      setSendingCampaign(false);
    }
  };

  const handleImproveCampaign = async () => {
    if (improvingCampaign || !canSendCampaign) return;

    setImprovingCampaign(true);
    try {
      const response = await fetch("/api/marketing/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: webshop?.store?.UUID,
          goal: campaignInstructions,
          subject: campaignSubject,
          message: campaignMessage,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || "RouAI no pudo mejorar el borrador.");
      }

      setCampaignSubject(data.subject);
      setCampaignMessage(data.message);
      toast.success("Borrador de RouAI listo", {
        description: "Revísalo y ajusta los datos antes de enviarlo.",
      });
    } catch (error) {
      toast.error("No se pudo mejorar el correo", {
        description: error.message,
      });
    } finally {
      setImprovingCampaign(false);
    }
  };

  const handleSendTest = async () => {
    if (sendingTest || !canSendCampaign) return;

    setSendingTest(true);
    try {
      const response = await fetch("/api/marketing/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: webshop?.store?.UUID,
          subject: campaignSubject,
          message: campaignMessage,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.message || "No se pudo enviar el correo de prueba.",
        );
      }

      toast.success(data.message, {
        description: data.sentTo,
      });
    } catch (error) {
      toast.error("No se pudo enviar la prueba", {
        description: error.message,
      });
    } finally {
      setSendingTest(false);
    }
  };

  const baseInput =
    "w-full bg-secondary/50 rounded-xl px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none border transition-all duration-200";
  const focusClass = (id) =>
    focused === id
      ? "border-primary ring-2 ring-primary/10"
      : "border-border hover:border-border/60";

  return (
    <PlanGuard feature={"marketing"}>
      <div className="p-6 space-y-6 max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] text-primary uppercase tracking-[0.18em] font-medium mb-1">
              Marketing
            </p>
            <h1 className="text-2xl font-normal text-foreground italic">
              Marketing y descuentos
            </h1>
          </div>

          <div className="flex items-center gap-4">
            {/* Toggle marketing */}
            <div className="flex items-center gap-2.5">
              <Label className="text-xs text-muted-foreground">Sistema</Label>
              <Switch
                checked={!!webshop?.store?.marketing}
                onCheckedChange={handleSwitch}
              />
              <span
                className={`text-xs font-medium ${webshop?.store?.marketing ? "text-primary" : "text-destructive"}`}
              >
                {webshop?.store?.marketing ? "Activo" : "Inactivo"}
              </span>
            </div>

            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Nuevo código de descuento</DialogTitle>
                  <DialogDescription>
                    Configura un código para tus clientes.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      className={`block text-[11px] uppercase tracking-[0.12em] font-medium transition-colors ${focused === "code" ? "text-primary" : "text-muted-foreground"}`}
                    >
                      Código
                    </label>
                    <input
                      placeholder="WELCOME20"
                      value={newDiscount.code}
                      onFocus={() => setFocused("code")}
                      onBlur={() => setFocused(null)}
                      onChange={(e) =>
                        setNewDiscount({
                          ...newDiscount,
                          code: e.target.value.toUpperCase(),
                        })
                      }
                      className={`${baseInput} ${focusClass("code")} font-mono tracking-widest`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-muted-foreground uppercase tracking-[0.12em] font-medium">
                        Descuento (%)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          placeholder="20"
                          value={newDiscount.discount}
                          onChange={(e) =>
                            setNewDiscount({
                              ...newDiscount,
                              discount: e.target.value,
                            })
                          }
                          className={`${baseInput} ${focusClass("disc")} pr-8`}
                          onFocus={() => setFocused("disc")}
                          onBlur={() => setFocused(null)}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          %
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-muted-foreground uppercase tracking-[0.12em] font-medium">
                        Expira
                      </label>
                      <input
                        type="date"
                        value={newDiscount.expiresAt}
                        onChange={(e) =>
                          setNewDiscount({
                            ...newDiscount,
                            expiresAt: e.target.value,
                          })
                        }
                        className={`${baseInput} ${focusClass("exp")}`}
                        onFocus={() => setFocused("exp")}
                        onBlur={() => setFocused(null)}
                      />
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <button
                    onClick={() => setIsAddDialogOpen(false)}
                    className="text-sm px-4 py-2 rounded-xl border border-border text-foreground hover:bg-secondary/60 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    disabled={loading}
                    onClick={handleAddDiscount}
                    className="text-sm px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-colors font-medium disabled:opacity-50"
                  >
                    {loading ? "Creando..." : "Crear código"}
                  </button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            {
              label: "Códigos activos",
              value: activeCount,
              icon: Percent,
              sub: `de ${discounts.length} total`,
            },
            {
              label: "Próximos a expirar",
              value: expiringCount,
              icon: Calendar,
              sub: "en 7 días",
            },
            {
              label: "Usos totales",
              value: discounts.reduce((s, c) => s + (c.visitas || 0), 0),
              icon: Percent,
              sub: "histórico",
            },
          ].map(({ label, value, icon: Icon, sub }) => (
            <div
              key={label}
              className="bg-secondary/40 border border-border rounded-xl px-4 py-3"
            >
              <div className="flex items-center justify-between mb-1">
                <p className="text-[11px] text-muted-foreground uppercase tracking-[0.08em]">
                  {label}
                </p>
                <Icon size={13} className="text-muted-foreground/60" />
              </div>
              <p className="text-xl font-medium text-foreground tabular-nums">
                {value}
              </p>
              <p className="text-xs text-muted-foreground">{sub}</p>
            </div>
          ))}
        </div>

        <PlanGuard feature="transactional_email">
          <Card id="email-campaign" className="scroll-mt-20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Mail size={17} />
                Correo a clientes
              </CardTitle>
              <CardDescription>
                {subscriberLoading
                  ? "Consultando destinatarios con consentimiento confirmado…"
                  : !webshop?.store?.marketing
                    ? "Activa el sistema de marketing para enviar campañas."
                    : subscriberError
                      ? subscriberError
                      : `${subscriberCount} suscriptores confirmados · ${
                          buyerSubscriberCount ?? "—"
                        } compradores con pedido`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSendCampaign} className="space-y-4">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Destinatarios</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      aria-pressed={campaignAudience === "subscribers"}
                      onClick={() => setCampaignAudience("subscribers")}
                      disabled={subscriberLoading}
                      className={`flex min-h-11 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                        campaignAudience === "subscribers"
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border hover:bg-accent"
                      }`}
                    >
                      <span>Suscriptores confirmados</span>
                      <span className="tabular-nums">{subscriberCount}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={campaignAudience === "buyers"}
                      onClick={() => setCampaignAudience("buyers")}
                      disabled={
                        subscriberLoading ||
                        buyerSubscriberCount === null ||
                        !!buyerAudienceError
                      }
                      className={`flex min-h-11 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                        campaignAudience === "buyers"
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border hover:bg-accent"
                      }`}
                    >
                      <span>Compradores con consentimiento</span>
                      <span className="tabular-nums">
                        {buyerSubscriberCount ?? "—"}
                      </span>
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Los compradores deben tener un pedido no cancelado, una
                    cuenta con email y la suscripción promocional confirmada. La
                    dirección bloqueada por el propietario nunca se incluye.
                  </p>
                  {buyerAudienceError && (
                    <p role="alert" className="text-sm text-destructive">
                      {buyerAudienceError}
                    </p>
                  )}
                </fieldset>
                <div className="space-y-2">
                  <Label htmlFor="campaign-instructions">
                    Instrucciones para RouAI
                  </Label>
                  <Textarea
                    id="campaign-instructions"
                    value={campaignInstructions}
                    onChange={(event) =>
                      setCampaignInstructions(event.target.value)
                    }
                    maxLength={1000}
                    rows={2}
                    placeholder="Objetivo, tono y datos verificados de la oferta"
                  />
                  <p className="text-xs text-muted-foreground">
                    No se comparte con RouAI la lista de clientes. Sus
                    sugerencias no se envían hasta que las revises y confirmes.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="campaign-subject">Asunto</Label>
                  <Input
                    id="campaign-subject"
                    value={campaignSubject}
                    onChange={(event) => setCampaignSubject(event.target.value)}
                    maxLength={120}
                    required
                    placeholder="Una oferta para esta semana"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="campaign-message">Mensaje</Label>
                  <Textarea
                    id="campaign-message"
                    value={campaignMessage}
                    onChange={(event) => setCampaignMessage(event.target.value)}
                    maxLength={10000}
                    required
                    rows={5}
                    placeholder="Escribe una oferta o novedad para tus clientes…"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleImproveCampaign}
                    disabled={
                      improvingCampaign ||
                      sendingCampaign ||
                      sendingTest ||
                      !canSendCampaign ||
                      (!campaignInstructions.trim() &&
                        !campaignSubject.trim() &&
                        !campaignMessage.trim())
                    }
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    {improvingCampaign
                      ? "RouAI está escribiendo…"
                      : "Mejorar con RouAI"}
                  </button>
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={
                      sendingTest ||
                      sendingCampaign ||
                      improvingCampaign ||
                      !canSendCampaign ||
                      !campaignSubject.trim() ||
                      !campaignMessage.trim()
                    }
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Mail size={15} aria-hidden="true" />
                    {sendingTest
                      ? "Probando conexión…"
                      : "Probar conexión con Resend"}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  La prueba usa el simulador fijo de Resend
                  (delivered@resend.dev) en todos los entornos. No se envía a
                  clientes ni a una bandeja personal.
                </p>
                <p className="text-xs text-muted-foreground">
                  El correo promocional solo se envía a personas que confirmaron
                  su suscripción. Cada mensaje incluye un enlace para cancelar.
                </p>
                {!canSendCampaign && (
                  <p role="alert" className="text-sm text-destructive">
                    Solo owner y admin pueden enviar campañas.
                  </p>
                )}
                <button
                  type="submit"
                  disabled={
                    sendingCampaign ||
                    subscriberLoading ||
                    audienceCount === 0 ||
                    !webshop?.store?.marketing ||
                    !canSendCampaign ||
                    (campaignAudience === "buyers" &&
                      (buyerSubscriberCount === null || !!buyerAudienceError))
                  }
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={15} />
                  {sendingCampaign ? "Enviando…" : "Enviar correo promocional"}
                </button>
              </form>
            </CardContent>
          </Card>
        </PlanGuard>

        {/* Buscador */}
        <div className="relative max-w-xs">
          <Search
            size={13}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            placeholder="Buscar códigos..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-secondary/50 border border-border rounded-xl pl-9 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all"
          />
        </div>

        {/* Tabla */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">
              Lista de códigos
            </CardTitle>
            <CardDescription>
              {(filtered || []).length} código
              {filtered?.length !== 1 ? "s" : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="border-border">
                  {["Código", "Descuento", "Expira", "Estado", "Usos", ""].map(
                    (h) => (
                      <TableHead
                        key={h}
                        className="text-[11px] text-muted-foreground uppercase tracking-[0.08em]"
                      >
                        {h}
                      </TableHead>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(filtered || []).map((code) => (
                  <TableRow
                    key={code.id}
                    className="border-border/50 hover:bg-secondary/20 transition-colors"
                  >
                    <TableCell>
                      <span className="font-mono text-sm font-medium text-foreground bg-secondary px-2 py-0.5 rounded">
                        {code.code}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm">{code.discount}%</TableCell>
                    <TableCell>
                      <span
                        className={`text-sm ${isExpired(expiryOf(code), 0) ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {formatExpiry(expiryOf(code))}
                      </span>
                    </TableCell>
                    <TableCell>
                      {isExpired(expiryOf(code), 0) ? (
                        <Badge variant="destructive">Expirado</Badge>
                      ) : (
                        <Badge className="bg-primary/15 text-primary border-0">
                          Activo
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground tabular-nums">
                      {code.visitas}
                    </TableCell>
                    <TableCell>
                      <button
                        disabled={!webshop?.store?.marketing}
                        onClick={() => handleRemoveDiscount(code.id)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 size={13} />
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </PlanGuard>
  );
}
