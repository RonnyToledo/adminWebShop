"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Ban,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Inbox,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Star,
  Store,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadReviewsPage } from "@/lib/reviews/actions";
import {
  REVIEW_KINDS,
  REVIEW_STATUSES,
  formatReviewDate,
  kindOf,
  statusClass,
  statusLabel,
} from "@/lib/reviews/constants";
import ReviewDetailDialog from "./ReviewDetailDialog";

const EMPTY_PAGE = {
  rows: [],
  total: 0,
  page: 1,
  pageSize: 10,
  totalPages: 1,
};

const STATUS_ICONS = {
  approved: BadgeCheck,
  rejected: Ban,
  pending: Clock,
};

/** Ventana de hasta `size` páginas centrada en la actual. */
function pageWindow(page, totalPages, size = 5) {
  const half = Math.floor(size / 2);
  let start = Math.max(1, page - half);
  const end = Math.min(totalPages, start + size - 1);
  start = Math.max(1, end - size + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function Stars({ rating }) {
  if (!rating) return null;

  return (
    <span
      className="inline-flex items-center gap-0.5 text-amber-600"
      role="img"
      aria-label={`${rating} de 5 estrellas`}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          aria-hidden="true"
          className={`size-4 ${
            value <= rating ? "fill-current" : "text-muted-foreground/40"
          }`}
        />
      ))}
    </span>
  );
}

function ReviewRow({ review, active, onOpen }) {
  const authorName = review.authorName || "";
  const initials =
    authorName
      .split(" ")
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?";
  const StatusIcon = STATUS_ICONS[review.status] ?? Clock;
  const edited =
    review.updatedAt &&
    review.createdAt &&
    review.updatedAt !== review.createdAt;

  return (
    <li>
      <article
        className={`flex h-full flex-col gap-3 rounded-xl border bg-card p-4 transition-colors sm:p-5 ${
          active
            ? "border-primary ring-1 ring-primary"
            : "border-border hover:bg-muted"
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
            {review.kind === "product" ? (
              <Package aria-hidden="true" className="size-3.5 shrink-0" />
            ) : (
              <Store aria-hidden="true" className="size-3.5 shrink-0" />
            )}
            <span className="truncate">
              {review.kind === "product" && review.productTitle
                ? review.productTitle
                : "Opinión de tienda"}
            </span>
          </p>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${statusClass(
              review.status,
            )}`}
          >
            <StatusIcon aria-hidden="true" className="size-3.5" />
            {statusLabel(review.status)}
          </span>
        </div>

        {review.rating > 0 && (
          <div className="flex items-center gap-2">
            <Stars rating={review.rating} />
            <span className="text-xs tabular-nums text-muted-foreground">
              {review.rating}/5
            </span>
          </div>
        )}

        {review.comment ? (
          <p className="line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-foreground/80">
            {review.comment}
          </p>
        ) : (
          <p className="text-sm italic text-muted-foreground">
            Sin comentario escrito.
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground"
            >
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-foreground">
                {authorName || "Usuario"}
              </p>
              <p className="text-[11px] tabular-nums text-muted-foreground">
                {formatReviewDate(review.createdAt)}
                {edited && <span> · editada</span>}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            className="min-h-9 rounded-full px-4"
            onClick={() => onOpen(review)}
          >
            <ClipboardCheck aria-hidden="true" />
            Revisar
          </Button>
        </div>
      </article>
    </li>
  );
}

export default function ReviewsManager({ initialPage, canEdit, planId }) {
  const [kind, setKind] = useState("store");
  const [status, setStatus] = useState("pending");
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [result, setResult] = useState(initialPage ?? EMPTY_PAGE);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState(null);

  const requestIdRef = useRef(0);
  const skipInitialFetch = useRef(true);

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }

    let cancelled = false;
    const requestId = ++requestIdRef.current;

    setLoading(true);
    setError(null);

    loadReviewsPage({ kind, status, page, search })
      .then((response) => {
        if (cancelled || requestId !== requestIdRef.current) return;

        if (!response.ok) {
          setError(response.error);
          setResult(EMPTY_PAGE);
          return;
        }

        setResult(response.data);
        if (response.data.page !== page) {
          setPage(response.data.page);
        }
      })
      .catch((loadError) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        console.error("[reviews] Falló la carga de la página:", loadError);
        setError(
          "No se pudieron cargar las opiniones. Actualiza la página para volver a intentarlo.",
        );
        setResult(EMPTY_PAGE);
      })
      .finally(() => {
        if (!cancelled && requestId === requestIdRef.current) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [kind, status, page, search, reloadKey]);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  const changeKind = useCallback((value) => {
    setKind(value);
    setPage(1);
  }, []);

  const changeStatus = useCallback((value) => {
    setStatus(value);
    setPage(1);
  }, []);

  const submitSearch = useCallback(
    (event) => {
      event.preventDefault();
      setSearch(searchInput.trim());
      setPage(1);
    },
    [searchInput],
  );

  const clearSearch = useCallback(() => {
    setSearchInput("");
    setSearch("");
    setPage(1);
  }, []);

  const openDetail = useCallback((review) => {
    setSelection({ kind: review.kind, id: review.id });
  }, []);

  const closeDetail = useCallback((open) => {
    if (!open) setSelection(null);
  }, []);

  const totalPages = Math.max(1, result.totalPages ?? 1);
  const rows = result.rows ?? [];
  const showEmpty = !loading && !error && rows.length === 0;

  const pageSize = result.pageSize ?? 10;
  const rangeStart = result.total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, result.total);

  return (
    <div className="space-y-5">
      {/* Tipo de opinión + actualizar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Tipo de opinión"
          className="inline-flex rounded-xl bg-muted p-1"
        >
          {Object.values(REVIEW_KINDS).map((item) => {
            const active = kind === item.value;
            const Icon = item.value === "store" ? Store : Package;

            return (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => changeKind(item.value)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-card text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon aria-hidden="true" className="size-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-9 rounded-full"
          onClick={refresh}
          disabled={loading}
        >
          {loading ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <RefreshCw aria-hidden="true" />
          )}
          Actualizar
        </Button>
      </div>

      {/* Estados con contador */}
      <div
        role="tablist"
        aria-label="Estado de moderación"
        className="flex items-center gap-5 overflow-x-auto border-b border-border"
      >
        {REVIEW_STATUSES.map((item) => {
          const active = status === item.value;

          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => changeStatus(item.value)}
              className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 pb-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
              {active && !loading && !error && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-foreground">
                  {result.total}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Búsqueda */}
      <form onSubmit={submitSearch} className="flex flex-wrap gap-2">
        <label htmlFor="reviews-search" className="sr-only">
          Buscar opiniones por comentario
        </label>
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="reviews-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Buscar en el comentario…"
            maxLength={80}
            className="h-11 rounded-full border-border bg-card pl-10 pr-10"
          />
          {(searchInput || search) && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
        <Button
          type="submit"
          variant="outline"
          className="min-h-11 rounded-full px-5"
        >
          Buscar
        </Button>
      </form>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-destructive/10 px-4 py-3 text-sm leading-6 text-destructive"
        >
          {error}
        </p>
      )}

      {/* Cola */}
      {loading && rows.length === 0 ? (
        <div className="flex min-h-40 items-center justify-center rounded-xl border border-border bg-card">
          <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            Cargando opiniones…
          </p>
        </div>
      ) : showEmpty ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <Inbox aria-hidden="true" className="size-8 text-muted-foreground" />
          <p className="text-base font-semibold text-foreground">
            No hay {kindOf(kind).plural} en este estado.
          </p>
          <p className="text-sm text-muted-foreground">
            {search
              ? "Prueba con otra búsqueda o cambia el filtro de estado."
              : "Las opiniones aparecerán aquí en cuanto los clientes las envíen."}
          </p>
        </div>
      ) : (
        <ul
          aria-busy={loading}
          className={`grid items-stretch gap-3 transition-opacity lg:grid-cols-2 ${
            loading ? "opacity-60" : ""
          }`}
        >
          {rows.map((review) => (
            <ReviewRow
              key={`${review.kind}-${review.id}`}
              review={review}
              active={
                selection?.kind === review.kind && selection?.id === review.id
              }
              onOpen={openDetail}
            />
          ))}
        </ul>
      )}

      {/* Paginación */}
      <nav
        aria-label="Paginación de opiniones"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3"
      >
        <p className="text-xs tabular-nums text-muted-foreground">
          {result.total === 0
            ? "Sin resultados"
            : `${rangeStart}–${rangeEnd} de ${result.total} ${
                result.total === 1 ? "opinión" : "opiniones"
              }${search ? " encontradas" : ""}`}
        </p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Página anterior"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="flex size-9 items-center justify-center rounded-lg border border-border text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>

          <span className="px-2 text-xs tabular-nums text-muted-foreground sm:hidden">
            {page} / {totalPages}
          </span>

          <div className="hidden items-center gap-1.5 sm:flex">
            {pageWindow(page, totalPages).map((value) => {
              const active = value === page;

              return (
                <button
                  key={value}
                  type="button"
                  aria-label={`Ir a la página ${value}`}
                  aria-current={active ? "page" : undefined}
                  disabled={loading}
                  onClick={() => setPage(value)}
                  className={`size-9 rounded-lg text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-border text-foreground hover:bg-muted"
                  }`}
                >
                  {value}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="Página siguiente"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            className="flex size-9 items-center justify-center rounded-lg border border-border text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </nav>

      <ReviewDetailDialog
        open={Boolean(selection)}
        onOpenChange={closeDetail}
        selection={selection}
        canEdit={canEdit}
        onChanged={refresh}
      />
    </div>
  );
}
