"use client";

import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, Loader2, Plus, RefreshCw, ScanLine, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import PlanGuard from "@/components/Chadcn-components/Planes/PlanGuard";
import { ThemeContext } from "@/context/useContext";

const formatNumber = (value) => Number(value ?? 0).toLocaleString("es-CU", { maximumFractionDigits: 0 });
const formatDate = (value) => value ? new Date(value).toLocaleString("es-CU", { dateStyle: "medium", timeStyle: "short" }) : "—";

export default function InventoryAudit({ initialData, initialError = "" }) {
  const { webshop } = useContext(ThemeContext);
  const slug = webshop?.store?.sitioweb ?? webshop?.store?.slug;
  const [audits, setAudits] = useState(() => initialData?.audits ?? []);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(() => !initialData && !initialError);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState(initialError);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const activeAudit = useMemo(() => audits.find((audit) => audit.status === "in_progress") ?? null, [audits]);
  const latestAudit = audits[0] ?? null;
  const items = activeAudit?.items ?? [];
  const counted = items.filter((item) => item.counted_stock !== null && item.counted_stock !== undefined).length;
  const filteredItems = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    if (!term) return items;
    return items.filter((item) =>
      `${item.product_title} ${item.variant_label}`.toLocaleLowerCase("es").includes(term),
    );
  }, [items, search]);
  const pageSize = 40;
  const pageCount = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const visibleItems = filteredItems.slice((page - 1) * pageSize, page * pageSize);

  const loadAudits = useCallback(async ({ preserveCounts = false } = {}) => {
    if (!slug) {
      setLoading(false);
      setError("No se pudo identificar la tienda activa.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/tienda/${encodeURIComponent(slug)}/inventory-audit`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || "No se pudo cargar el historial.");
      setAudits(payload.audits ?? []);
      if (!preserveCounts) setCounts({});
    } catch (err) {
      setError(err?.message ?? "No se pudo cargar la auditoría.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (initialData) {
      setAudits(initialData.audits ?? []);
      setLoading(false);
      setError(initialError);
      return;
    }
    if (initialError) {
      setLoading(false);
      setError(initialError);
      return;
    }
    loadAudits();
  }, [initialData, initialError, loadAudits]);

  async function request(method, body) {
    if (!slug) throw new Error("No se pudo identificar la tienda.");
    const response = await fetch(`/api/tienda/${encodeURIComponent(slug)}/inventory-audit`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || "La operación no pudo completarse.");
    return payload;
  }

  async function startAudit() {
    setWorking(true);
    try {
      await request("POST");
      toast.success("Auditoría iniciada", { description: "Se guardó una fotografía inicial del inventario." });
      await loadAudits();
    } catch (err) {
      toast.error("No se pudo iniciar", { description: err?.message });
    } finally {
      setWorking(false);
    }
  }

  async function saveCount(item) {
    const raw = counts[item.id] ?? item.counted_stock ?? "";
    const value = Number(raw);
    if (raw === "" || !Number.isInteger(value) || value < 0) {
      toast.error("Conteo no válido", { description: "Introduce una cantidad entera igual o mayor que cero." });
      return;
    }
    setWorking(true);
    try {
      await request("PATCH", { action: "count", audit_id: activeAudit.id, item_id: item.id, counted_stock: value });
      toast.success("Conteo guardado");
      await loadAudits({ preserveCounts: true });
    } catch (err) {
      toast.error("No se pudo guardar el conteo", { description: err?.message });
    } finally {
      setWorking(false);
    }
  }

  async function completeAudit() {
    if (!activeAudit || counted !== items.length) return;
    const accepted = window.confirm("¿Finalizar la auditoría y conciliar las diferencias? Los ajustes se aplicarán al inventario actual sin detener las ventas.");
    if (!accepted) return;
    setWorking(true);
    try {
      const result = await request("PATCH", { action: "complete", audit_id: activeAudit.id });
      toast.success("Auditoría conciliada", {
        description: `${result.summary?.adjusted_variants ?? 0} variantes ajustadas · ${result.summary?.removed_variants ?? 0} eliminadas sin ajuste.`,
      });
      await loadAudits();
    } catch (err) {
      toast.error("No se pudo conciliar", { description: err?.message });
    } finally {
      setWorking(false);
    }
  }

  return (
    <PlanGuard feature="inventory_audit">
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.17em] text-primary">Inventario</p>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Auditoría de existencias</h2>
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground">Compara el conteo físico con las cantidades del sistema. Las ventas continúan activas y sus movimientos se concilian al cerrar el conteo.</p>
          </div>
          <Button onClick={() => loadAudits({ preserveCounts: true })} variant="outline" disabled={loading || working} className="gap-2 self-start sm:self-auto">
            <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} /> Actualizar
          </Button>
        </header>

        {error ? (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0 flex-1"><p className="font-medium">No se pudo cargar el inventario</p><p className="mt-1 opacity-80">{error}</p><Button variant="outline" size="sm" className="mt-3" onClick={() => loadAudits({ preserveCounts: true })}>Reintentar</Button></div>
          </div>
        ) : null}

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((key) => <div key={key} className="h-24 animate-pulse rounded-2xl border border-border bg-muted/50" />)}
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Metric label="Variantes en conteo" value={activeAudit ? items.length : "—"} icon={ScanLine} />
              <Metric label="Conteos registrados" value={activeAudit ? `${counted}/${items.length}` : "—"} icon={ClipboardCheck} />
              <Metric label="Última auditoría" value={latestAudit ? (latestAudit.status === "completed" ? "Conciliada" : "En curso") : "Sin registros"} icon={Clock3} />
            </div>

            {activeAudit ? (
              <Card className="overflow-hidden rounded-2xl border-border shadow-none">
                <CardContent className="space-y-4 p-4 sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-amber-500" /><h3 className="font-semibold text-foreground">Auditoría en curso</h3></div>
                      <p className="mt-1 text-xs text-muted-foreground">Iniciada {formatDate(activeAudit.started_at)} · {items.length} variantes</p>
                    </div>
                    <Button onClick={completeAudit} disabled={working || items.length === 0 || counted !== items.length} className="gap-2">
                      {working ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                      Finalizar y conciliar
                    </Button>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${items.length ? counted / items.length * 100 : 0}%` }} /></div>
                  <p className="text-xs text-muted-foreground">{counted === items.length ? "Todos los artículos tienen un conteo. Ya puedes conciliar." : `Faltan ${items.length - counted} conteos para completar la auditoría.`}</p>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label className="relative block w-full sm:max-w-sm">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Buscar producto o variante" className="h-10 pl-9" />
                    </label>
                    <p className="text-xs text-muted-foreground">{filteredItems.length ? `Mostrando ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filteredItems.length)} de ${filteredItems.length}` : "Sin resultados"}</p>
                  </div>

                  <div className="space-y-2">
                    {visibleItems.map((item) => (
                      <div key={item.id} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_110px_110px_auto] sm:items-center">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">{item.product_title}</p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.variant_label} · Sistema al inicio: {formatNumber(item.initial_stock)}</p>
                        </div>
                        <div className="sm:col-span-1">
                          <label htmlFor={`count-${item.id}`} className="mb-1 block text-[11px] font-medium text-muted-foreground">Conteo físico</label>
                          <Input id={`count-${item.id}`} type="number" min="0" step="1" inputMode="numeric" value={counts[item.id] ?? (item.counted_stock ?? "")} onChange={(event) => setCounts((previous) => ({ ...previous, [item.id]: event.target.value }))} placeholder="Cantidad" className="h-9 tabular-nums" />
                        </div>
                        <div className="text-xs text-muted-foreground sm:text-right">
                          {item.counted_at ? <span>Guardado<br />{formatDate(item.counted_at)}</span> : "Pendiente"}
                        </div>
                        <Button size="sm" variant="outline" disabled={working || (counts[item.id] ?? item.counted_stock ?? "") === ""} onClick={() => saveCount(item)} className="gap-1.5">
                          {working ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Guardar
                        </Button>
                      </div>
                    ))}
                    {filteredItems.length === 0 && <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">No hay productos que coincidan con la búsqueda.</p>}
                  </div>
                  {pageCount > 1 && (
                    <div className="flex items-center justify-between border-t border-border pt-3">
                      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="gap-1"><ChevronLeft className="size-4" /> Anterior</Button>
                      <span className="text-xs tabular-nums text-muted-foreground">Página {page} de {pageCount}</span>
                      <Button variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="gap-1">Siguiente <ChevronRight className="size-4" /></Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              <Card className="rounded-2xl border-dashed border-border bg-card shadow-none">
                <CardContent className="flex flex-col items-center px-5 py-12 text-center">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><ClipboardCheck className="size-5" /></span>
                  <h3 className="mt-4 font-semibold text-foreground">{audits.length ? "No hay auditorías abiertas" : "Todavía no has realizado una auditoría"}</h3>
                  <p className="mt-1 max-w-md text-sm leading-6 text-muted-foreground">Inicia un conteo para guardar una fotografía de las existencias actuales y registrar las cantidades físicas por variante.</p>
                  <Button onClick={startAudit} disabled={working} className="mt-5 gap-2"><Plus className="size-4" /> Iniciar auditoría</Button>
                </CardContent>
              </Card>
            )}

            {audits.some((audit) => audit.status === "completed") && (
              <section className="space-y-3">
                <div><h3 className="text-sm font-semibold text-foreground">Historial de auditorías</h3><p className="mt-1 text-xs text-muted-foreground">Registros conciliados anteriormente.</p></div>
                <div className="space-y-2">
                  {audits.filter((audit) => audit.status === "completed").map((audit) => {
                    const differences = audit.items.filter((item) => Number(item.difference_at_count ?? 0) !== 0).length;
                    const removedVariants = audit.items.filter((item) => item.variant_missing).length;
                    return (
                      <div key={audit.id} className="space-y-3 rounded-xl border border-border bg-card px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-foreground">Auditoría · {formatDate(audit.created_at)}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{audit.items.length} variantes revisadas · {differences} con diferencias{removedVariants ? ` · ${removedVariants} eliminadas` : ""}</p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><Check className="size-3" /> Conciliada</span>
                        </div>
                        <details className="group border-t border-border pt-3">
                          <summary className="cursor-pointer list-none text-xs font-medium text-primary marker:hidden">
                            Ver detalle de existencias y ajustes
                          </summary>
                          <div className="mt-3 space-y-2">
                            {audit.items.map((item) => {
                              const difference = Number(item.difference_at_count ?? 0);
                              const applied = Number(item.applied_delta ?? 0);
                              return (
                                <div key={item.id} className="grid gap-2 rounded-lg bg-muted/40 p-3 text-xs sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(80px,auto))] sm:items-center">
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-foreground">{item.product_title}</p>
                                    <p className="truncate text-muted-foreground">{item.variant_label}</p>
                                  </div>
                                  {item.variant_missing ? (
                                    <div className="sm:col-span-3"><p className="font-medium text-muted-foreground">Variante eliminada durante la auditoría</p><p className="mt-0.5 text-muted-foreground">Se conservó el registro histórico y no se aplicó ningún ajuste.</p></div>
                                  ) : (
                                    <>
                                      <div><p className="text-muted-foreground">Esperado al contar</p><p className="mt-0.5 font-medium tabular-nums text-foreground">{formatNumber(item.expected_stock_at_count)}</p></div>
                                      <div><p className="text-muted-foreground">Conteo físico</p><p className="mt-0.5 font-medium tabular-nums text-foreground">{formatNumber(item.counted_stock)}</p></div>
                                      <div><p className="text-muted-foreground">Diferencia / ajuste aplicado</p><p className={difference === 0 ? "mt-0.5 font-medium tabular-nums text-foreground" : "mt-0.5 font-semibold tabular-nums text-amber-700"}>{difference > 0 ? "+" : ""}{formatNumber(difference)} / {applied > 0 ? "+" : ""}{formatNumber(applied)}</p></div>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <p className="mt-2 text-[11px] leading-5 text-muted-foreground">La diferencia se calcula al momento del conteo. El ajuste aplicado puede variar para conservar las ventas y otros movimientos registrados después de ese conteo.</p>
                        </details>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </PlanGuard>
  );
}

function Metric({ label, value, icon: Icon }) {
  return (
    <Card className="rounded-2xl border-border shadow-none">
      <CardContent className="flex items-center justify-between gap-3 p-4">
        <div><p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{value}</p></div>
        <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Icon className="size-4" /></span>
      </CardContent>
    </Card>
  );
}
