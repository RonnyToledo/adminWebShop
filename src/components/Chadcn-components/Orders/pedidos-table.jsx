"use client";
import React, { useContext, useState, useEffect, useCallback, useRef } from "react";
import apiClient from "@/lib/apiClient";
import {
  Loader2,
  Trash2,
  MoreHorizontal,
  Eye,
  Verified,
  MessageCircle,
  Printer,
  Package,
  Calendar,
  RefreshCw,
} from "lucide-react";
import "jspdf-autotable";
import { ThemeContext } from "@/context/useContext";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "sonner";
import { supabase } from "@/lib/supa";
import {
  fetchOrderDetailView,
  fetchOrderViews,
  fetchUnseenOrderViews,
} from "@/lib/orders-queries";
import { exportToPDF, sendToWhatsApp } from "./pedidos-utils";
import { motion, AnimatePresence } from "framer-motion";

const PAGE_SIZE = 20;

const STATUS_LABELS = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  preparing: "Preparando",
  ready: "Listo",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

const statusLabel = (status) => STATUS_LABELS[status] ?? status ?? "—";

// ─── Botón de acción ──────────────────────────────────────────────────────────
function ActionButton({ onClick, disabled, loading, icon: Icon, label }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      className={`flex items-center justify-center w-9 h-9 rounded-xl border border-border transition-all duration-200 ${
        disabled
          ? "opacity-40 cursor-not-allowed bg-transparent"
          : "hover:bg-secondary/60 hover:border-primary/30 cursor-pointer bg-transparent"
      }`}
    >
      {loading ? (
        <Loader2 size={14} className="animate-spin text-muted-foreground" />
      ) : (
        <Icon size={14} className="text-foreground" />
      )}
    </button>
  );
}

// ─── Hook: carga paginada desde orders ────────────────────────────────────────
// La tabla trabaja con la proyección legacy generada por `orders-adapter`.
// El detalle completo se carga aparte desde las tablas hijas.
function usePedidos(storeUID, initialOrders, initialError = "") {
  const initialLoaded = useRef(false);
  const [pedidos, setPedidos] = useState(() => initialOrders ?? []);
  const [loading, setLoading] = useState(() => !Array.isArray(initialOrders) && !initialError);
  const [error, setError] = useState(initialError || null);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => {
    setPedidos([]);
    setPage(0);
    setHasMore(true);
    setError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  // Carga paginada desde `orders` + tablas hijas.
  useEffect(() => {
    if (!storeUID) {
      setError("No se pudo identificar la tienda.");
      setLoading(false);
      return;
    }

    if (!initialLoaded.current && initialError && !Array.isArray(initialOrders)) {
      initialLoaded.current = true;
      setError(initialError);
      setLoading(false);
      return;
    }

    // La primera página ya fue consultada en el servidor. No repetirla al montar.
    if (!initialLoaded.current && Array.isArray(initialOrders)) {
      initialLoaded.current = true;
      setPedidos(initialOrders);
      setHasMore(initialOrders.length === PAGE_SIZE);
      setError(initialError || null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      const from = page * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      try {
        const data = await fetchOrderViews(supabase, storeUID, { from, to });
        if (!cancelled) {
          setPedidos((prev) => (page === 0 ? data : [...prev, ...data]));
          setHasMore(data.length === PAGE_SIZE);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "No se pudieron cargar los pedidos.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [storeUID, page, refreshKey, initialOrders, initialError]);

  // Real-time sobre `orders`: el RPC crea pedidos y el admin cambia estado/visto.
  useEffect(() => {
    if (!storeUID) return;

    const channel = supabase
      .channel(`orders-${storeUID}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "orders",
          filter: `store_id=eq.${storeUID}`,
        },
        async (payload) => {
          // Un INSERT llega sin las tablas hijas; las consultamos antes de mostrarlo.
          try {
            const nuevo = await fetchOrderDetailView(
              supabase,
              storeUID,
              payload.new.id,
            );
            if (!nuevo) return;
            setPedidos((prev) =>
              prev.some((p) => p.order_id === nuevo.order_id)
                ? prev
                : [nuevo, ...prev],
            );
          } catch (realtimeError) {
            console.error("Error al cargar pedido en tiempo real:", realtimeError);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `store_id=eq.${storeUID}`,
        },
        (payload) => {
          setPedidos((prev) =>
            prev.map((p) =>
              p.order_id === payload.new.id
                ? {
                    ...p,
                    visto: payload.new.is_seen,
                    status: payload.new.status,
                    total: payload.new.total ?? p.total,
                    num_productos: payload.new.item_count ?? p.num_productos,
                    moneda: payload.new.currency ?? p.moneda,
                    nombre: payload.new.customer_name ?? p.nombre,
                    updated_at: payload.new.updated_at,
                  }
                : p,
            ),
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "orders",
          filter: `store_id=eq.${storeUID}`,
        },
        (payload) => {
          setPedidos((prev) =>
            prev.filter((p) => p.order_id !== payload.old.id),
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [storeUID]);

  return {
    pedidos,
    setPedidos,
    loading,
    error,
    hasMore,
    loadMore: () => setPage((p) => p + 1),
    refresh,
  };
}

// ─── Tabla de pedidos ─────────────────────────────────────────────────────────
function TablesPedidosBody({
  pedidos,
  storeName,
  verified = false,
  onConfirm,
  onDelete,
  onStatusChange,
  downloading,
}) {
  const router = useRouter();
  const [orderToDelete, setOrderToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function confirmDelete() {
    if (!orderToDelete) return;
    setDeleting(true);
    try {
      const deleted = await onDelete(orderToDelete.UID_Venta);
      if (deleted) setOrderToDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  if (pedidos.length === 0) return null;
  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <div
              className={`w-2 h-2 rounded-full shrink-0 ${verified ? "bg-green-400" : "bg-emerald-500"}`}
            />
            {verified ? "Pendientes de confirmar" : "Pedidos confirmados"}
            <span className="ml-auto text-xs font-normal text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
              {pedidos.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "Cliente",
                    "ID pedido",
                    "Estado",
                    "Fecha",
                    "Total",
                    "Productos",
                    "",
                  ].map((h) => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 text-[11px] text-muted-foreground uppercase tracking-[0.08em] font-medium"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {pedidos.map((order, index) => (
                  <motion.tr
                    key={order.UID_Venta}
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.2 }}
                    className="border-b border-border/50 hover:bg-secondary/30 transition-colors last:border-0"
                  >
                    {/* Cliente */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="w-7 h-7 shrink-0">
                          <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium">
                            {(order.nombre || "?").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="text-sm font-medium text-foreground leading-tight">
                            {order.nombre}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            #{index + 1}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* ID */}
                    <td className="px-4 py-3">
                      <code className="text-xs bg-secondary px-2 py-1 rounded font-mono text-muted-foreground">
                        {order.UID_Venta?.substring(0, 8)}…
                      </code>
                    </td>

                    {/* Estado */}
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          order.status === "cancelled"
                            ? "bg-destructive/10 text-destructive"
                            : order.status === "delivered"
                              ? "bg-green-500/10 text-green-600"
                              : "bg-primary/10 text-primary"
                        }`}
                      >
                        {statusLabel(order.status)}
                      </span>
                    </td>

                    {/* Fecha */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Calendar
                          size={12}
                          className="text-primary/60 shrink-0"
                        />
                        {new Date(order.created_at).toLocaleDateString("es-ES")}
                      </div>
                    </td>

                    {/* Total — datos ya extraídos en la vista */}
                    <td className="px-4 py-3">
                      <span className="text-sm font-medium text-foreground tabular-nums">
                        {(order.total || 0).toLocaleString()}
                      </span>
                      <span className="text-[11px] text-muted-foreground ml-1">
                        {order.moneda}
                      </span>
                    </td>

                    {/* Productos */}
                    <td className="px-4 py-3">
                      <span className="text-sm font-medium text-foreground">
                        {order.num_productos}
                      </span>
                      <span className="text-xs text-muted-foreground ml-1">
                        producto{order.num_productos !== 1 ? "s" : ""}
                      </span>
                    </td>

                    {/* Acciones */}
                    <td className="px-4 py-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors">
                            {downloading ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <MoreHorizontal size={14} />
                            )}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {!order.visto && (
                            <DropdownMenuItem
                              className="gap-2 text-sm"
                              onClick={() => onConfirm([order.UID_Venta])}
                            >
                              <Verified size={14} /> Confirmar
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            className="gap-2 text-sm"
                            onClick={() =>
                              router.push(`/sales/orders/${order.UID_Venta}`)
                            }
                          >
                            <Eye size={14} /> Ver detalle
                          </DropdownMenuItem>
                          {onStatusChange && order.status === "pending" && (
                            <DropdownMenuItem
                              className="gap-2 text-sm"
                              onClick={() => onStatusChange(order, "confirmed")}
                            >
                              <Verified size={14} /> Marcar confirmado
                            </DropdownMenuItem>
                          )}
                          {onStatusChange &&
                            ["pending", "confirmed", "preparing"].includes(
                              order.status,
                            ) && (
                              <DropdownMenuItem
                                className="gap-2 text-sm"
                                onClick={() => onStatusChange(order, "delivered")}
                              >
                                <Package size={14} /> Marcar entregado
                              </DropdownMenuItem>
                            )}
                          <DropdownMenuItem
                            className="gap-2 text-sm"
                            onClick={() => {
                              if (
                                order.phonenumber &&
                                order.phonenumber !== 0
                              ) {
                                window.open(
                                  `https://wa.me/${order.phonenumber}?text=${encodeURIComponent(`Hola, soy de ${storeName}`)}`,
                                  "_blank",
                                );
                              } else {
                                toast.error("Sin teléfono", {
                                  description:
                                    "El cliente no proporcionó número",
                                });
                              }
                            }}
                          >
                            <MessageCircle size={14} /> Contactar
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="gap-2 text-sm text-destructive focus:text-destructive"
                            onClick={() => setOrderToDelete(order)}
                          >
                            <Trash2 size={14} /> Eliminar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
      <AlertDialog
        open={Boolean(orderToDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setOrderToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cancelar este pedido?</AlertDialogTitle>
            <AlertDialogDescription>
              El pedido pasará al estado cancelado y conservará su historial. Si
              corresponde, se restaurará el stock. Esta acción no se puede
              deshacer desde esta pantalla.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
              className="bg-destructive hover:bg-destructive/90"
            >
              {deleting ? "Cancelando..." : "Cancelar pedido"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────
export function PedidosTable({ initialData, initialError = "" }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const storeUID = webshop?.store?.UUID;
  const sitioweb = webshop?.store?.sitioweb;
  const storeName = webshop?.store?.name;

  const [WhatsApp, setWhatsApp] = useState(false);
  const [loadVerified, setLoadVerified] = useState(false);
  const [PDF, setPDF] = useState(false);

  useEffect(() => {
    if (!initialData) return;
    setWebshop((previous) => ({
      ...previous,
      ...initialData,
      store: { ...previous.store, ...(initialData.store ?? {}) },
    }));
  }, [initialData, setWebshop]);

  // Hook con paginación + real-time
  const { pedidos, setPedidos, loading, error, hasMore, loadMore, refresh } =
    usePedidos(storeUID, initialData?.orders, initialError);

  const noVistos = pedidos.filter((o) => !o.visto);
  const vistos = pedidos.filter((o) => o.visto);
  const busy = loading || WhatsApp || PDF || loadVerified;

  // ── Confirmar pedidos ───────────────────────────────────────────────────
  const confirmarPedidos = useCallback(
    async (uids) => {
      setLoadVerified(true);
      try {
        await apiClient.post(
          `/api/tienda/${sitioweb}/checkOrders`,
          { uids },
          { headers: { "Content-Type": "application/json" } },
        );
        // Actualizar local — el real-time también lo hará, pero así es instantáneo
        setPedidos((prev) =>
          prev.map((p) =>
            uids.includes(p.UID_Venta) ? { ...p, visto: true } : p,
          ),
        );
        return true;
      } catch (err) {
        toast.error("Error al confirmar", {
          description:
            err?.response?.data?.error ??
            err?.response?.data?.message ??
            err?.message,
        });
        return false;
      } finally {
        setLoadVerified(false);
      }
    },
    [sitioweb, setPedidos],
  );

  // ── Cancelar (antes: eliminar physically de Events) ────────────────────
  const eliminarPedido = useCallback(
    async (uid) => {
      try {
        const response = await apiClient.delete(
          `/api/tienda/${sitioweb}/checkOrders`,
          {
            data: { uid },
            headers: { "Content-Type": "application/json" },
          },
        );
        setPedidos((prev) =>
          prev.map((p) =>
            p.UID_Venta === uid
              ? { ...p, status: "cancelled", visto: true }
              : p,
          ),
        );
        toast.success(response.data?.message ?? "Pedido cancelado");
        return true;
      } catch (err) {
        toast.error("Error al cancelar", {
          description:
            err?.response?.data?.error ??
            err?.response?.data?.message ??
            err?.message,
        });
        return false;
      }
    },
    [sitioweb, setPedidos],
  );

  // ── Cambiar estado (orders.status + order_status_history) ──────────────
  const cambiarEstado = useCallback(
    async (order, status) => {
      try {
        await apiClient.patch(
          `/api/tienda/${sitioweb}/checkOrders`,
          { uid: order.UID_Venta, status },
          { headers: { "Content-Type": "application/json" } },
        );
        setPedidos((prev) =>
          prev.map((p) =>
            p.order_id === order.order_id ? { ...p, status } : p,
          ),
        );
        toast.success(`Pedido marcado como ${statusLabel(status)}`);
      } catch (err) {
        toast.error("Error al cambiar el estado", {
          description:
            err?.response?.data?.error ??
            err?.response?.data?.message ??
            err?.message,
        });
      }
    },
    [sitioweb, setPedidos],
  );

  // ── Exportar PDF — necesita cargar los desc completos ──────────────────
  const handleExportToPDF = useCallback(async () => {
    setPDF(true);
    try {
      // Cargamos solo los no vistos con sus líneas desde `orders`.
      const data = await fetchUnseenOrderViews(supabase, storeUID);

      if (data?.length) {
        const confirmed = await confirmarPedidos(
          data.map((d) => d.UID_Venta),
        );
        if (!confirmed) return;
        await exportToPDF(data);
      } else {
        toast.info("No hay pedidos pendientes para exportar.");
      }
    } catch (err) {
      toast.error("Error al generar PDF", {
        description: err?.message,
      });
    } finally {
      setPDF(false);
    }
  }, [storeUID, confirmarPedidos]);

  // ── WhatsApp — igual, necesita desc completo ───────────────────────────
  const handleWhatsApp = useCallback(async () => {
    setWhatsApp(true);
    try {
      const data = await fetchUnseenOrderViews(supabase, storeUID);

      if (data?.length) {
        const confirmed = await confirmarPedidos(
          data.map((d) => d.UID_Venta),
        );
        if (!confirmed) return;
        await sendToWhatsApp(data, webshop?.store, () => {}, setWhatsApp);
      } else {
        toast.info("No hay pedidos pendientes para enviar.");
      }
    } catch (err) {
      toast.error("Error WhatsApp", {
        description: err?.message,
      });
    } finally {
      setWhatsApp(false);
    }
  }, [storeUID, confirmarPedidos, webshop?.store]);

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] text-primary uppercase tracking-[0.18em] font-medium mb-1">
            Gestión
          </p>
          <h1 className="text-2xl font-normal text-foreground italic">
            Pedidos
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {/* Refrescar */}
          <ActionButton
            onClick={refresh}
            disabled={loading}
            loading={loading}
            icon={RefreshCw}
            label="Refrescar"
          />

          {noVistos.length > 0 && (
            <>
              <span className="text-xs text-muted-foreground">
                {noVistos.length} sin confirmar
              </span>
              <ActionButton
                onClick={() =>
                  confirmarPedidos(noVistos.map((o) => o.UID_Venta))
                }
                disabled={busy}
                loading={loadVerified}
                icon={Verified}
                label="Confirmar todos"
              />
              <ActionButton
                onClick={handleWhatsApp}
                disabled={busy}
                loading={WhatsApp}
                icon={MessageCircle}
                label="Enviar a WhatsApp"
              />
              <ActionButton
                onClick={handleExportToPDF}
                disabled={busy}
                loading={PDF}
                icon={Printer}
                label="Exportar PDF"
              />
            </>
          )}
        </div>
      </div>

      {/* Tablas */}
      <TablesPedidosBody
        pedidos={noVistos}
        storeName={storeName}
        verified
        onConfirm={confirmarPedidos}
        onDelete={eliminarPedido}
        onStatusChange={cambiarEstado}
        downloading={loadVerified}
      />
      <TablesPedidosBody
        pedidos={vistos}
        storeName={storeName}
        onConfirm={confirmarPedidos}
        onDelete={eliminarPedido}
        onStatusChange={cambiarEstado}
        downloading={false}
      />

      {/* Empty state */}
      {error && (
        <Card role="alert">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="font-medium text-destructive">
              No se pudieron cargar los pedidos
            </p>
            <p className="text-sm text-muted-foreground">{error}</p>
            <button
              onClick={refresh}
              className="text-sm text-primary hover:underline"
            >
              Reintentar
            </button>
          </CardContent>
        </Card>
      )}

      {!loading && !error && pedidos.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center">
              <Package size={24} className="text-muted-foreground" />
            </div>
            <div className="text-center">
              <p className="font-medium text-foreground">Sin pedidos</p>
              <p className="text-sm text-muted-foreground mt-1">
                Los nuevos pedidos aparecerán aquí en tiempo real.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Cargar más */}
      {hasMore && !loading && pedidos.length > 0 && (
        <div className="flex justify-center pt-2">
          <button
            onClick={loadMore}
            className="text-sm text-primary hover:underline transition-colors"
          >
            Cargar más pedidos →
          </button>
        </div>
      )}

      {/* Spinner carga inicial */}
      {loading && pedidos.length === 0 && (
        <div className="flex justify-center py-12">
          <Loader2 size={24} className="animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
