"use client";

import React, {
  useState,
  useContext,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDroppable,
  DragOverlay,
  defaultDropAnimationSideEffects,
} from "@dnd-kit/core";
import { restrictToWindowEdges } from "@dnd-kit/modifiers";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  MoreHorizontal,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  X,
  Loader2,
  AlertTriangle,
  CalendarClock,
  GripVertical,
  Plus,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Search,
  ListChecks,
  Undo2,
  ArrowLeft,
  ArrowRight,
  Check,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import {
  DockButton,
  SaveStatusText,
  StickyActionBar,
} from "../shared/workbench";
import { ThemeContext } from "@/context/useContext";
import { logoAdmin } from "@/utils/image";
import AppImage from "@/components/ui/AppImage";
import apiClient from "@/lib/apiClient";
import { toast } from "sonner";
import Link from "next/link";
import ConfirmationOut from "@/components/globalFunction/confirmationOut";
import {
  getDisplayPrice,
  getMaxPrice,
  getTotalStock,
  isMultiVariant,
  getVariantSummary,
} from "@/utils/variants";
import { SavingBar, useSaveProgress } from "../shared/saving-bar";

const UNCATEGORIZED_ID = "uncategorized";
const CONTAINER_PREFIX = "container-"; // namespace para ids droppable de categoría

// ─── Config del swipe ─────────────────────────────────────────────────────────
const ACTION_W = 128; // ancho de los 2 botones revelados al deslizar a la izquierda
const COMMIT_RATIO = 0.55; // % del ancho de la fila a partir del cual se "confirma" eliminar
const RIGHT_COMMIT = 88; // px hacia la derecha para confirmar cambio de visibilidad
const MAX_RIGHT = 140; // tope visual del deslizamiento a la derecha
const UNDO_MS = 5000; // tiempo para deshacer una eliminación
const SWIPE_EASE = "260ms cubic-bezier(0.22, 1, 0.36, 1)";
const HINT_KEY = "roumenu:swipe-hint-views"; // cuántas veces se mostró la pista
const HINT_MAX_VIEWS = 3; // la pista se muestra máx. N veces (por navegador)

// ─── Parámetros de la animación de pista (swipe ← y →) ────────────────────────
const HINT_LEFT_DISTANCE = 64; // px que asoman las opciones / eliminar
const HINT_RIGHT_DISTANCE = 72; // por debajo de RIGHT_COMMIT: no cambia visibilidad
const HINT_DELAY = 600; // ms de espera antes de empezar
const HINT_OUT_MS = 520; // IDA: duración
const HINT_OUT_EASE = "cubic-bezier(0.16, 1, 0.3, 1)"; // IDA: sale rápido y frena al llegar
const HINT_PAUSE_MS = 360; // pausa arriba, antes de volver
const HINT_BACK_MS = 680; // REGRESO: duración
const HINT_BACK_EASE = "cubic-bezier(0.45, 0, 0.25, 1)"; // REGRESO: arranque suave y llegada suave
const HINT_GAP_MS = 260; // espera entre gestos
const HINT_SWIPES = [-HINT_LEFT_DISTANCE, HINT_RIGHT_DISTANCE];
const HINT_TOTAL_MS =
  HINT_DELAY +
  HINT_SWIPES.length *
    (HINT_OUT_MS + HINT_PAUSE_MS + HINT_BACK_MS + HINT_GAP_MS);

const ROUTES = {
  categories: "/category",
  newProduct: "/newProduct",
};

// ─── Helpers de presentación ──────────────────────────────────────────────────
function formatPrice(product, webshop) {
  const moneda =
    webshop?.store?.monedas?.find((c) => c.id === product?.default_moneda) ??
    webshop?.store?.monedas?.find((c) => c.defecto);
  const monedaNombre = moneda?.nombre ?? "";
  const min = getDisplayPrice(product);
  const max = getMaxPrice(product);
  if (min === 0 && max === 0) return null;
  const multi = isMultiVariant(product) && min !== max;
  return `${multi ? "desde " : ""}$${min.toFixed(2)}${
    multi && max > 0 ? ` – $${max.toFixed(2)}` : ""
  }${monedaNombre ? ` ${monedaNombre}` : ""}`;
}

function getStockText(product, webshop) {
  const summary = getVariantSummary(product);
  if (summary) return summary;
  const total = getTotalStock(product);
  if (total > 0)
    return webshop?.store?.stocks ? `${total} unidades` : "En stock";
  return "Agotado";
}

function getStoreClock(webshop) {
  const timeZone = webshop?.store?.timezone_name || "America/Havana";
  const serverNowMs = Date.parse(webshop?.server_now ?? "");
  const now = Number.isFinite(serverNowMs) ? new Date(serverNowMs) : null;
  return { timeZone, now };
}

function formatStoreDate(value, timeZone) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    timeZone,
  }).format(date);
}

function getPublicationInfo(product, now) {
  const scheduledAt = product.publish_at ? new Date(product.publish_at) : null;
  const isScheduled =
    product.visible &&
    scheduledAt &&
    !Number.isNaN(scheduledAt.getTime()) &&
    now &&
    scheduledAt > now;
  if (isScheduled) return { type: "scheduled", scheduledAt };
  if (!product.visible) return { type: "hidden", scheduledAt: null };
  return { type: "published", scheduledAt: null };
}

// ─── Price display helper ─────────────────────────────────────────────────────
function ProductPriceLabel({ product, webshop }) {
  const text = formatPrice(product, webshop);
  if (!text)
    return (
      <p className="text-sm text-muted-foreground">Sin precio configurado</p>
    );
  return <p className="text-sm text-primary">{text}</p>;
}

function PublicationBadge({ product, timeZone, now }) {
  const info = getPublicationInfo(product, now);

  if (info.type === "scheduled") {
    return (
      <Badge
        variant="outline"
        className="text-xs border-amber-300 text-amber-700"
      >
        <CalendarClock className="w-3 h-3 mr-1" />
        Programado {formatStoreDate(info.scheduledAt, timeZone)}
      </Badge>
    );
  }

  if (info.type === "hidden") {
    return (
      <Badge variant="default" className="text-xs">
        <EyeOff className="w-3 h-3 mr-1" /> No publicado
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="text-xs">
      <Eye className="w-3 h-3 mr-1" /> Publicado
    </Badge>
  );
}

// Estado en la fila: punto de color (el texto solo aparece en pantallas grandes)
const STATE_DOT = {
  scheduled: "bg-amber-500 animate-pulse",
  hidden: "bg-slate-400",
  published: "bg-emerald-500",
};

function PublicationState({ product, timeZone, now }) {
  const info = getPublicationInfo(product, now);
  const label =
    info.type === "scheduled"
      ? `Programado ${info.scheduledAt.toLocaleDateString("es-ES")}`
      : info.type === "hidden"
        ? "No publicado"
        : "Publicado";
  return (
    <div
      className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
      title={label}
    >
      <span className={cn("size-2 rounded-full", STATE_DOT[info.type])} />
      <span className="hidden whitespace-nowrap lg:inline">{label}</span>
    </div>
  );
}

// ─── Stock badge ──────────────────────────────────────────────────────────────
function StockBadge({ product, webshop }) {
  const total = getTotalStock(product);
  const summary = getVariantSummary(product);
  if (summary)
    return (
      <Badge variant="outline" className="text-xs font-normal">
        {summary}
      </Badge>
    );
  if (total > 0)
    return webshop?.store?.stocks ? (
      <Badge variant="outline" className="text-xs">
        {total} unidades
      </Badge>
    ) : (
      <Badge variant="outline" className="text-xs">
        En stock
      </Badge>
    );
  return (
    <Badge variant="destructive" className="text-xs">
      Agotado
    </Badge>
  );
}

// ─── Overlay liviano — solo imagen + título, sin portals pesados ──────────────
function DragOverlayCard({ product }) {
  const totalStock = getTotalStock(product);
  return (
    <div className="bg-background border border-primary shadow-2xl rounded-xl p-2.5 flex items-center gap-3 rotate-2 scale-105 opacity-100 pointer-events-none">
      <GripVertical className="w-5 h-5 text-primary shrink-0 animate-pulse" />
      <AppImage
        key={`${product.productId}-${product.product_variants?.find((v) => v.image)?.image || ""}`}
        width={48}
        height={48}
        src={[product.product_variants?.find((v) => v.image)?.image, logoAdmin]}
        alt={product.title || "Producto"}
        className="size-11 object-cover rounded-lg border-2 border-primary aspect-square"
        style={{
          filter:
            !product.visible || totalStock === 0 ? "grayscale(1)" : "initial",
        }}
      />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-foreground line-clamp-1 text-sm">
          {product.title || "Sin título"}
        </p>
        <ProductPriceLabel product={product} webshop={null} />
      </div>
    </div>
  );
}

function AddCategoryLink() {
  return (
    <Link
      href={`${ROUTES.categories}?new=1`}
      aria-label="Crear una nueva categoría"
      className="group block rounded-xl border border-dashed border-primary/30 bg-card px-3 py-2.5 text-left transition-colors duration-200 hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-dashed border-primary/40 bg-primary/5 text-primary">
          <Plus className="size-4 transition-transform duration-200 group-hover:rotate-90" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">
            Crear nueva categoría
          </span>
          <span className="block truncate text-xs text-muted-foreground">
            Añade otra sección a tu catálogo
          </span>
        </span>
        <span className="rounded-full border border-dashed border-border px-2 py-1 text-[11px] font-medium text-muted-foreground">
          Nueva
        </span>
      </div>
      <div
        aria-hidden="true"
        className="mt-2 flex items-center gap-2 border-t border-dashed border-border/80 pt-2"
      >
        <span className="size-8 shrink-0 rounded-lg bg-muted/70" />
        <span className="flex-1 space-y-1.5">
          <span className="block h-2 w-28 max-w-full animate-pulse rounded bg-muted" />
          <span className="block h-1.5 w-16 animate-pulse rounded bg-muted/70" />
        </span>
      </div>
    </Link>
  );
}

function AddProductLink({ category }) {
  return (
    <Link
      href={`${ROUTES.newProduct}?categoryId=${encodeURIComponent(String(category.id))}`}
      data-no-swipe
      aria-label={`Crear producto en la categoría ${category.name}`}
      className="group flex min-h-14 w-full items-center gap-2 rounded-xl border border-dashed border-border bg-background px-2 py-1.5 text-left transition-colors duration-200 hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 md:gap-3 md:px-3"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-dashed border-primary/30 bg-primary/5 text-primary md:size-11">
        <Plus className="size-4 transition-transform duration-200 group-hover:rotate-90" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">
          Agregar producto
        </span>
        <span className="mt-1 flex items-center gap-2" aria-hidden="true">
          <span className="block h-1.5 w-24 max-w-[45%] animate-pulse rounded bg-muted" />
          <span className="block h-1.5 w-14 animate-pulse rounded bg-muted/70" />
        </span>
      </span>
      <span className="shrink-0 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary">
        En esta categoría
      </span>
    </Link>
  );
}

// ─── Zona droppable: envuelve TODA la categoría (cabecera + filas) ────────────
const CategoryDropZone = React.memo(function CategoryDropZone({
  categoryId,
  className,
  children,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${CONTAINER_PREFIX}${categoryId}`,
  });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        className,
        isOver &&
          "border-primary bg-primary/10 ring-2 ring-primary/40 scale-[1.005]",
      )}
    >
      {children}
    </div>
  );
});

// ─── Fila "Deshacer" (reemplaza la fila mientras corre el tiempo) ─────────────
function UndoRow({ product, onUndo }) {
  const [run, setRun] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setRun(true), 30);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="relative overflow-hidden rounded-xl border border-dashed border-border bg-muted/40 animate-in fade-in zoom-in-95 duration-200">
      <div className="flex items-center justify-between gap-3 px-3 py-2">
        <p className="min-w-0 truncate text-sm text-muted-foreground">
          “{product.title || "Producto"}” se eliminará
        </p>
        <Button
          size="sm"
          variant="secondary"
          className="h-8 shrink-0 gap-1.5 rounded-full px-4"
          onClick={() => onUndo(product.productId)}
        >
          <Undo2 className="size-4" />
          Deshacer
        </Button>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-destructive/15">
        <div
          className="h-full bg-destructive/70"
          style={{
            width: run ? "0%" : "100%",
            transition: `width ${UNDO_MS}ms linear`,
          }}
        />
      </div>
    </div>
  );
}

// ─── Fila deslizable ──────────────────────────────────────────────────────────
// ← Izquierda: primero revela las acciones; desde ahí un segundo arrastre elimina
// → Derecha (largo): cambia visibilidad (publicar / ocultar)
function SwipeableRow({
  productId,
  enabled,
  isOpen,
  visible,
  hint,
  onOpen,
  onClose,
  onMore,
  onDelete,
  onToggleVisible,
  contentClassName,
  children,
}) {
  const wrapperRef = useRef(null);
  const startRef = useRef({ x: 0, y: 0, base: 0, mode: "idle" });
  const offsetRef = useRef(0);
  const crossedRef = useRef(false);
  const movedRef = useRef(false);
  const [offset, setOffsetState] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [hintAnim, setHintAnim] = useState(null); // { ms, ease } solo durante la pista

  const setOffset = useCallback((v) => {
    offsetRef.current = v;
    setOffsetState(v);
  }, []);

  // Si otra fila se abre (o se desactiva el swipe) esta se cierra sola
  useEffect(() => {
    if ((!isOpen || !enabled) && !leaving) setOffset(0);
  }, [isOpen, enabled, leaving, setOffset]);

  // Pista visual: la fila asoma a la izquierda (opciones/eliminar) y a la
  // derecha (ocultar/publicar). Se cancela en cuanto el usuario interactúa.
  useEffect(() => {
    if (!hint || !enabled) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const idle = () =>
      startRef.current.mode === "idle" || startRef.current.mode === "pending";
    const timers = [];
    let t = HINT_DELAY;

    for (const target of HINT_SWIPES) {
      // IDA: salida rápida que frena al llegar
      timers.push(
        setTimeout(() => {
          if (!idle() || leaving) return;
          setHintAnim({ ms: HINT_OUT_MS, ease: HINT_OUT_EASE });
          setOffset(target);
        }, t),
      );
      t += HINT_OUT_MS + HINT_PAUSE_MS;

      // REGRESO: tras la pausa, arranque suave y llegada suave
      timers.push(
        setTimeout(() => {
          if (offsetRef.current !== target) return; // el usuario ya interactuó
          setHintAnim({ ms: HINT_BACK_MS, ease: HINT_BACK_EASE });
          setOffset(0);
        }, t),
      );
      t += HINT_BACK_MS + HINT_GAP_MS;
    }
    timers.push(setTimeout(() => setHintAnim(null), t));

    return () => {
      timers.forEach(clearTimeout);
      setHintAnim(null);
    };
  }, [hint, enabled, leaving, setOffset]);

  const getWidth = () => wrapperRef.current?.offsetWidth ?? 320;

  const triggerDelete = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    setOffset(-getWidth());
    setTimeout(onDelete, 180);
  }, [leaving, onDelete, setOffset]);

  const handlePointerDown = (e) => {
    if (!enabled || leaving) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    setHintAnim(null);
    if (
      e.target.closest?.(
        "[data-no-swipe],button,a,input,[role='switch'],[role='checkbox']",
      )
    )
      return;
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      base: offsetRef.current,
      mode: "pending",
    };
    movedRef.current = false;
  };

  const handlePointerMove = (e) => {
    const s = startRef.current;
    if (s.mode === "idle" || s.mode === "v") return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;

    if (s.mode === "pending") {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        s.mode = "v"; // scroll vertical: no interferimos
        return;
      }
      if (Math.abs(dx) > 8) {
        s.mode = "h";
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
      } else return;
    }

    movedRef.current = true;
    const w = getWidth();
    let raw = s.base + dx;
    if (raw > 0) raw = Math.min(MAX_RIGHT, raw * 0.6); // resistencia elástica
    if (raw < -w) raw = -w;
    setOffset(raw);

    const crossed = raw <= -w * COMMIT_RATIO || raw >= RIGHT_COMMIT;
    if (crossed !== crossedRef.current) {
      crossedRef.current = crossed;
      if (crossed) navigator.vibrate?.(8);
    }
  };

  const finish = (e, cancelled) => {
    const s = startRef.current;
    if (s.mode !== "h") {
      s.mode = "idle";
      return;
    }
    s.mode = "idle";
    setDragging(false);
    crossedRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    const w = getWidth();
    const o = offsetRef.current;

    if (cancelled) {
      setOffset(isOpen ? -ACTION_W : 0);
      return;
    }
    const rowWasOpen = isOpen && s.base <= -ACTION_W / 2;
    if (o <= -w * COMMIT_RATIO && rowWasOpen) {
      triggerDelete();
    } else if (o <= -ACTION_W / 2) {
      setOffset(-ACTION_W);
      onOpen();
    } else if (o >= RIGHT_COMMIT) {
      setOffset(0);
      onToggleVisible();
      if (isOpen) onClose();
    } else {
      setOffset(0);
      if (isOpen) onClose();
    }
  };

  // Evita que el "click" posterior a un arrastre active cosas dentro de la fila
  const handleClickCapture = (e) => {
    if (movedRef.current) {
      e.stopPropagation();
      e.preventDefault();
      movedRef.current = false;
      return;
    }
    if (offsetRef.current < 0 && !leaving) {
      e.stopPropagation();
      e.preventDefault();
      onClose();
    }
  };

  const w = getWidth();
  const reveal = Math.max(0, -offset);
  const pull = Math.max(0, offset);
  const pastDelete = offset <= -w * COMMIT_RATIO;
  const pastToggle = offset >= RIGHT_COMMIT;
  const moveEase = hintAnim ? `${hintAnim.ms}ms ${hintAnim.ease}` : SWIPE_EASE;
  const widthTransition = dragging ? "none" : `width ${moveEase}`;

  return (
    <div
      ref={wrapperRef}
      data-swipe-id={String(productId)}
      aria-describedby={hint ? "swipe-help" : undefined}
      className="relative overflow-hidden rounded-xl"
    >
      {/* Capa derecha (deslizar ←): ⋯ + eliminar */}
      <div
        aria-hidden={!isOpen}
        className="absolute inset-y-0 right-0 overflow-hidden rounded-xl bg-destructive/10"
        style={{ width: reveal, transition: widthTransition }}
      >
        <div
          className="flex h-full items-stretch gap-1.5 p-1.5"
          style={{ width: Math.max(ACTION_W, reveal) }}
        >
          <button
            type="button"
            tabIndex={isOpen ? 0 : -1}
            onClick={onMore}
            aria-label="Más opciones"
            className={cn(
              "flex shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground transition-all duration-200 hover:bg-secondary/80 active:scale-95",
              pastDelete ? "-mr-1.5 w-0 opacity-0" : "w-12",
            )}
          >
            <MoreHorizontal className="size-5" />
          </button>
          <button
            type="button"
            tabIndex={isOpen ? 0 : -1}
            onClick={triggerDelete}
            aria-label="Eliminar producto"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-destructive text-destructive-foreground transition-all duration-200 hover:bg-destructive/90 active:scale-95"
          >
            <Trash2
              className={cn(
                "size-4 shrink-0 transition-transform duration-200",
                pastDelete && "scale-110",
              )}
            />
            <span
              className={cn(
                "overflow-hidden whitespace-nowrap text-sm font-medium transition-all duration-200",
                pastDelete ? "max-w-24 opacity-100" : "max-w-0 opacity-0",
              )}
            >
              Eliminar
            </span>
          </button>
        </div>
      </div>

      {/* Capa izquierda (deslizar →): publicar / ocultar */}
      <div
        aria-hidden
        className="absolute inset-y-0 left-0 overflow-hidden rounded-xl"
        style={{ width: pull, transition: widthTransition }}
      >
        <div
          className={cn(
            "flex h-full w-40 min-w-full items-center gap-2 px-4 text-white transition-colors duration-200",
            visible
              ? pastToggle
                ? "bg-slate-600"
                : "bg-slate-500/70"
              : pastToggle
                ? "bg-emerald-600"
                : "bg-emerald-500/70",
          )}
        >
          {visible ? (
            <EyeOff
              className={cn(
                "size-5 shrink-0 transition-transform duration-200",
                pastToggle && "scale-125",
              )}
            />
          ) : (
            <Eye
              className={cn(
                "size-5 shrink-0 transition-transform duration-200",
                pastToggle && "scale-125",
              )}
            />
          )}
          <span
            className={cn(
              "whitespace-nowrap text-sm font-medium transition-opacity duration-200",
              pastToggle ? "opacity-100" : "opacity-60",
            )}
          >
            {visible ? "Ocultar" : "Publicar"}
          </span>
        </div>
      </div>

      {/* Contenido de la fila */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onClickCapture={handleClickCapture}
        onDragStart={(e) => e.preventDefault()}
        style={{
          transform: `translate3d(${offset}px,0,0)`,
          transition: dragging ? "none" : `transform ${moveEase}`,
        }}
        className={cn(
          "relative touch-pan-y select-none will-change-transform",
          contentClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

// ─── Vista previa (se abre desde los 3 puntos) ────────────────────────────────
function ProductPreviewDialog({
  product,
  webshop,
  downloading,
  onClose,
  onToggleStatus,
  onToggleSimpleStock,
  onDelete,
}) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");

  if (!product) return null;

  const { timeZone, now } = getStoreClock(webshop);
  const totalStock = getTotalStock(product);
  const multiVariant = isMultiVariant(product);
  const image = product.product_variants?.find((v) => v.image)?.image;
  const priceText = formatPrice(product, webshop) ?? "Sin precio configurado";

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-[90dvw] gap-0 overflow-y-auto p-0 sm:max-w-3xl md:grid md:grid-cols-2">
        <div className="bg-muted">
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-t-lg md:rounded-l-lg md:rounded-tr-none">
            <AppImage
              key={`${product.productId}-${image || ""}`}
              width={600}
              height={600}
              src={[image, logoAdmin]}
              alt={product.title || "Producto"}
              className="aspect-square h-full w-full object-cover"
              style={{
                filter:
                  !product.visible || totalStock === 0
                    ? "grayscale(1)"
                    : "initial",
              }}
            />
            <Badge className="absolute top-2 left-2 text-sm bg-white text-muted-foreground">
              {product.creado
                ? formatStoreDate(product.creado, timeZone)
                : "N/A"}
              {multiVariant && ` · ${getVariantSummary(product)}`}
            </Badge>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-5 md:p-6">
          <DialogHeader className="flex space-y-1 text-left">
            <DialogTitle className="text-xl">
              {product.title || "Sin título"}
            </DialogTitle>
            <DialogDescription className="text-base font-medium text-primary">
              {priceText}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2">
            <PublicationBadge product={product} timeZone={timeZone} now={now} />
            <StockBadge product={product} webshop={webshop} />
          </div>

          <div className="space-y-3 rounded-xl border border-border p-3">
            {!webshop?.store?.stocks && !multiVariant && (
              <label className="flex items-center justify-between gap-2 text-sm">
                <span>{totalStock > 0 ? "En Stock" : "Agotado"}</span>
                <Switch
                  checked={totalStock > 0}
                  onCheckedChange={() => onToggleSimpleStock(product.productId)}
                />
              </label>
            )}
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>{product.visible ? "Visible" : "Oculto"}</span>
              <Switch
                className="data-[state=checked]:bg-primary data-[state=unchecked]:bg-red-800"
                checked={!!product.visible}
                onCheckedChange={() =>
                  onToggleStatus(product.productId, "visible")
                }
              />
            </label>
          </div>

          <div className="mt-auto flex flex-col gap-2">
            <Button asChild>
              <Link href={`/products/${product.productId}`}>
                <Edit className="mr-2 size-4" /> Editar producto
              </Link>
            </Button>

            <Button
              variant="outline"
              className="gap-2 text-destructive hover:text-destructive"
              disabled={downloading}
              onClick={() => {
                setDeleteConfirmation("");
                setDeleteDialogOpen(true);
              }}
            >
              {downloading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
              Eliminar
            </Button>
          </div>
        </div>
      </DialogContent>

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          setDeleteDialogOpen(open);
          if (!open) setDeleteConfirmation("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar eliminación</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará permanentemente este producto. No se puede
              deshacer.
            </AlertDialogDescription>
            <div className="mt-4 space-y-2">
              <label
                htmlFor="delete-preview-confirmation"
                className="text-sm font-medium text-foreground"
              >
                Escribe <strong>ELIMINAR</strong> para confirmar
              </label>
              <input
                id="delete-preview-confirmation"
                value={deleteConfirmation}
                onChange={(event) => setDeleteConfirmation(event.target.value)}
                autoComplete="off"
                autoFocus
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-destructive focus:ring-2 focus:ring-destructive/20"
              />
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={
                deleteConfirmation.trim().toUpperCase() !== "ELIMINAR" ||
                downloading
              }
              onClick={() => {
                onDelete([
                  { productId: product.productId, image: product.image },
                ]);
                setDeleteDialogOpen(false);
                onClose();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {downloading ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : null}
              Eliminar definitivamente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

// ─── ProductCard (contenido de la fila) — compacto ────────────────────────────
const ProductCard = React.memo(function ProductCard({
  product,
  webshop,
  isSelected,
  selectMode,
  onToggleSelection,
  onToggleStatus,
  onOpenPreview,
}) {
  const { timeZone, now } = getStoreClock(webshop);
  const totalStock = getTotalStock(product);
  const soldOut = !getVariantSummary(product) && totalStock === 0;
  const priceText = formatPrice(product, webshop) ?? "Sin precio";
  const dateText = product.creado
    ? formatStoreDate(product.creado, timeZone)
    : "N/A";

  // En modo selección, tocar la fila entera alterna la selección
  const handleRowClick = (e) => {
    if (!selectMode) return;
    if (e.target.closest?.("button,[role='switch'],[role='checkbox'],a"))
      return;
    onToggleSelection(product.productId, product.image);
  };

  return (
    <div
      onClick={handleRowClick}
      className={cn(
        "flex w-full min-w-0 flex-1 items-center gap-2 py-1.5 md:gap-3 md:py-2",
        selectMode && "cursor-pointer",
      )}
    >
      {/* Checkbox: solo activo en modo selección */}
      <div
        className={cn(
          "flex shrink-0 items-center overflow-hidden transition-all duration-200 ease-out",
          selectMode
            ? "w-5 opacity-100"
            : "pointer-events-none -mr-2 w-0 opacity-0 md:-mr-3",
        )}
      >
        <Checkbox
          tabIndex={selectMode ? 0 : -1}
          checked={isSelected}
          onCheckedChange={() =>
            onToggleSelection(product.productId, product.image)
          }
          aria-label={`Seleccionar ${product.title || "producto"}`}
        />
      </div>

      <AppImage
        key={`${product.productId}-${product.product_variants?.find((v) => v.image)?.image || ""}`}
        width={100}
        height={100}
        src={[product.product_variants?.find((v) => v.image)?.image, logoAdmin]}
        alt={product.title || "Producto"}
        draggable={false}
        className="aspect-square size-10 shrink-0 rounded-lg border border-border object-cover md:size-11"
        style={{
          filter:
            !product.visible || totalStock === 0 ? "grayscale(1)" : "initial",
        }}
      />

      <div className="min-w-0 flex-[1_1_0%] overflow-hidden leading-tight">
        <h3 className="line-clamp-2 break-words text-sm font-semibold text-foreground md:line-clamp-1 md:break-normal">
          {product.title || "Sin título"}
        </h3>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          <span className="font-medium text-foreground/80">{priceText}</span>
          <span className="mx-1">·</span>
          <span className={cn(soldOut && "font-medium text-destructive")}>
            {getStockText(product, webshop)}
          </span>
        </p>
      </div>

      <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground xl:block">
        {dateText}
      </span>

      <PublicationState product={product} timeZone={timeZone} now={now} />

      <Switch
        className="hidden scale-90 data-[state=checked]:bg-primary data-[state=unchecked]:bg-red-800 md:inline-flex"
        checked={!!product.visible}
        onCheckedChange={() => onToggleStatus(product.productId, "visible")}
        aria-label={`Cambiar visibilidad de ${product.title || "producto"}`}
      />

      {/* En móvil las opciones se abren con swipe ←; el botón queda solo en desktop */}
      <Button
        variant="ghost"
        size="icon"
        className="hidden size-7 shrink-0 rounded-full md:inline-flex"
        onClick={() => onOpenPreview(product.productId)}
        aria-label={`Más opciones para ${product.title || "producto"}`}
      >
        <MoreHorizontal className="size-4" />
      </Button>
    </div>
  );
});

// ─── SortableProductItem: fila deslizable con handle de arrastre ──────────────
const SortableProductItem = React.memo(function SortableProductItem({
  product,
  isSelected,
  swipeOpen,
  showHint,
  onSwipeOpen,
  onSwipeClose,
  onSwipeDelete,
  ...cardProps
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: product.productId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || "transform 200ms cubic-bezier(0.2, 0, 0, 1)",
    opacity: isDragging ? 0 : 1,
  };

  const { selectMode, onToggleStatus, onOpenPreview } = cardProps;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="animate-in fade-in duration-200"
    >
      <SwipeableRow
        productId={product.productId}
        enabled={!selectMode}
        isOpen={swipeOpen}
        hint={showHint}
        visible={!!product.visible}
        onOpen={() => onSwipeOpen(product.productId)}
        onClose={onSwipeClose}
        onMore={() => {
          onSwipeClose();
          onOpenPreview(product.productId);
        }}
        onDelete={() => onSwipeDelete(product)}
        onToggleVisible={() => onToggleStatus(product.productId, "visible")}
        contentClassName={cn(
          "group flex w-full min-w-0 items-stretch gap-1 rounded-xl border border-border bg-background pr-2 transition-[border-color,background-color,box-shadow] duration-200 hover:border-primary/30 md:pr-3",
          isSelected && "border-primary/50 bg-primary/5 ring-1 ring-primary/20",
        )}
      >
        <div
          {...attributes}
          {...listeners}
          data-no-swipe
          className={cn(
            "flex shrink-0 items-center justify-center px-1.5 md:px-2",
            "cursor-grab active:cursor-grabbing",
            "touch-none select-none",
            "rounded-l-xl transition-colors duration-200 hover:bg-primary/10",
          )}
          title="Arrastra para reordenar"
        >
          <GripVertical
            className="size-5 text-muted-foreground transition-colors group-hover:text-primary md:size-4"
            strokeWidth={2.5}
          />
        </div>

        <ProductCard product={product} isSelected={isSelected} {...cardProps} />
      </SwipeableRow>
    </div>
  );
});

const dropAnimationConfig = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: { active: { opacity: "0" } },
  }),
};

// ─── Componente principal ─────────────────────────────────────────────────────
export function ProductManagementSystem({ initialData }) {
  const { webshop, setWebshop } = useContext(ThemeContext);
  const initialProducts = Array.isArray(initialData?.products)
    ? initialData.products
    : null;
  const initialCategories = Array.isArray(initialData?.store?.categoria)
    ? initialData.store.categoria
    : [];
  const [products, setProducts] = useState(
    () => initialProducts ?? webshop?.products ?? [],
  );
  const [savedProducts, setSavedProducts] = useState(
    () => initialProducts ?? webshop?.products ?? [],
  );
  const [downloading, setDownloading] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [activeProduct, setActiveProduct] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const [collapsed, setCollapsed] = useState({});
  const [search, setSearch] = useState("");
  const [openSwipeId, setOpenSwipeId] = useState(null);
  const [pendingDeletes, setPendingDeletes] = useState({});
  const timersRef = useRef({});
  const { phase, progress, run } = useSaveProgress();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 10,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 8,
      },
    }),
  );

  useEffect(() => {
    const currentProducts = webshop?.products;
    if (
      Array.isArray(currentProducts) &&
      (currentProducts.length > 0 || !initialProducts?.length)
    ) {
      setProducts(currentProducts);
      setSavedProducts(currentProducts);
    }
  }, [webshop?.products, initialProducts]);

  // Limpia timers de "deshacer" al desmontar (cancela eliminaciones pendientes)
  useEffect(() => {
    const timers = timersRef.current;
    return () => Object.values(timers).forEach(clearTimeout);
  }, []);

  // Cierra la fila deslizada al tocar fuera o con Escape
  useEffect(() => {
    if (openSwipeId === null) return;
    const onDown = (e) => {
      const row = e.target.closest?.("[data-swipe-id]");
      if (row?.dataset.swipeId !== String(openSwipeId)) setOpenSwipeId(null);
    };
    const onKey = (e) => e.key === "Escape" && setOpenSwipeId(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openSwipeId]);

  const openSwipe = useCallback((id) => setOpenSwipeId(id), []);
  const closeSwipe = useCallback(() => setOpenSwipeId(null), []);

  const selectedProductIds = useMemo(
    () => new Set(selectedProducts.map((s) => s.productId)),
    [selectedProducts],
  );

  // El producto de la vista previa se deriva del estado
  const previewProduct = useMemo(
    () => products.find((p) => p.productId === previewId) ?? null,
    [products, previewId],
  );
  const closePreview = useCallback(() => setPreviewId(null), []);

  const openPreview = useCallback((id) => {
    setOpenSwipeId(null);
    setPreviewId(id);
  }, []);

  const categories =
    webshop?.store?.categoria?.length > 0
      ? webshop.store.categoria
      : initialCategories;

  const uncategorizedProducts = useMemo(() => {
    const validIds = new Set(categories.map((c) => c.id));
    return products.filter(
      (p) => !p.caja || p.caja === UNCATEGORIZED_ID || !validIds.has(p.caja),
    );
  }, [products, categories]);

  const allCategories = useMemo(() => {
    const cats = [...categories];
    if (uncategorizedProducts.length > 0)
      cats.push({
        id: UNCATEGORIZED_ID,
        name: "Sin categoría",
        isVirtual: true,
      });
    return cats;
  }, [categories, uncategorizedProducts]);

  const productsByCategory = useMemo(() => {
    const map = new Map(allCategories.map((c) => [c.id, []]));
    for (const p of products) {
      const key =
        !p.caja || p.caja === UNCATEGORIZED_ID || !map.has(p.caja)
          ? UNCATEGORIZED_ID
          : p.caja;
      map.get(key)?.push(p);
    }
    for (const arr of map.values())
      arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    return map;
  }, [products, allCategories]);

  // Productos de una categoría (filtrados por la búsqueda si hay una activa)
  const normalizedSearch = search.trim().toLowerCase();
  const getCategoryProducts = useCallback(
    (categoryId) => {
      const list = productsByCategory.get(categoryId) ?? [];
      if (!normalizedSearch) return list;
      return list.filter((p) =>
        (p.title ?? "").toLowerCase().includes(normalizedSearch),
      );
    },
    [productsByCategory, normalizedSearch],
  );

  // Con búsqueda activa solo se muestran las categorías con coincidencias
  const visibleCategories = useMemo(
    () =>
      normalizedSearch
        ? allCategories.filter((c) => getCategoryProducts(c.id).length > 0)
        : allCategories,
    [allCategories, normalizedSearch, getCategoryProducts],
  );

  // ─── Pista de swipe en la primera fila visible ────────────────────────────
  const [hintEnabled, setHintEnabled] = useState(false);
  const hintPlayedRef = useRef(false);

  useEffect(() => {
    try {
      const views = Number(localStorage.getItem(HINT_KEY) || 0);
      if (views < HINT_MAX_VIEWS) {
        setHintEnabled(true);
        localStorage.setItem(HINT_KEY, String(views + 1));
      }
    } catch {}
  }, []);

  const hintProductId = useMemo(() => {
    if (!hintEnabled || selectMode || normalizedSearch) return null;
    for (const c of visibleCategories) {
      if (collapsed[c.id]) continue;
      const first = getCategoryProducts(c.id).find(
        (p) => !pendingDeletes[p.productId],
      );
      if (first) return first.productId;
    }
    return null;
  }, [
    hintEnabled,
    selectMode,
    normalizedSearch,
    visibleCategories,
    collapsed,
    getCategoryProducts,
    pendingDeletes,
  ]);

  // La pista se reproduce una sola vez por carga de página
  useEffect(() => {
    if (hintProductId == null || hintPlayedRef.current) return;
    hintPlayedRef.current = true;
    const t = setTimeout(() => setHintEnabled(false), HINT_TOTAL_MS + 200);
    return () => clearTimeout(t);
  }, [hintProductId]);

  // ─── Modo selección ───────────────────────────────────────────────────────
  const toggleSelectMode = useCallback(() => {
    setOpenSwipeId(null);
    setSelectMode((prev) => {
      if (prev) setSelectedProducts([]);
      return !prev;
    });
  }, []);

  // ─── Colapsar / expandir ──────────────────────────────────────────────────
  const toggleCollapsed = useCallback((categoryId) => {
    setCollapsed((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  }, []);

  const allCollapsed =
    allCategories.length > 0 && allCategories.every((c) => collapsed[c.id]);

  const toggleAllCategories = useCallback(() => {
    setCollapsed(
      allCollapsed
        ? {}
        : Object.fromEntries(allCategories.map((c) => [c.id, true])),
    );
  }, [allCollapsed, allCategories]);

  // ─── Drag ─────────────────────────────────────────────────────────────────
  const handleDragStart = useCallback(
    ({ active }) => {
      setOpenSwipeId(null);
      setActiveProduct(products.find((p) => p.productId === active.id) ?? null);
    },
    [products],
  );

  // Distingue entre soltar sobre otro producto (reordenar) y soltar sobre el
  // contenedor de una categoría (mover ahí: vacía, colapsada o el espacio libre).
  const handleDragEnd = useCallback(
    ({ active, over }) => {
      if (downloading) return;
      setActiveProduct(null);
      if (!over) return;

      const activeId = active.id;
      const overId = over.id;

      const overIsContainer =
        typeof overId === "string" && overId.startsWith(CONTAINER_PREFIX);

      if (!overIsContainer && activeId === overId) return;

      setProducts((prev) => {
        const activeIdx = prev.findIndex((p) => p.productId === activeId);
        if (activeIdx === -1) return prev;

        let newCaja;
        let reordered;

        if (overIsContainer) {
          newCaja = overId.slice(CONTAINER_PREFIX.length);
          const cajaChanged = prev[activeIdx].caja !== newCaja;
          const updated = cajaChanged
            ? prev.map((p) =>
                p.productId === activeId ? { ...p, caja: newCaja } : p,
              )
            : prev;
          const idx = updated.findIndex((p) => p.productId === activeId);
          const item = updated[idx];
          reordered = [
            ...updated.slice(0, idx),
            ...updated.slice(idx + 1),
            item,
          ];
        } else {
          const overIdx = prev.findIndex((p) => p.productId === overId);
          if (overIdx === -1) return prev;
          newCaja = prev[overIdx]?.caja ?? null;
          const cajaChanged = prev[activeIdx].caja !== newCaja;
          const updated = cajaChanged
            ? prev.map((p) =>
                p.productId === activeId ? { ...p, caja: newCaja } : p,
              )
            : prev;
          reordered = arrayMove(updated, activeIdx, overIdx);
        }

        const counters = {};
        return reordered.map((p) => {
          const key = p.caja || UNCATEGORIZED_ID;
          counters[key] = counters[key] ?? 0;
          return { ...p, order: counters[key]++ };
        });
      });
    },
    [downloading],
  );

  const handleDragCancel = useCallback(() => setActiveProduct(null), []);

  // ─── Toggles ──────────────────────────────────────────────────────────────
  const toggleProductStatus = useCallback(
    (productId, field) => {
      if (downloading) return;
      setProducts((prev) =>
        prev.map((p) =>
          p.productId === productId ? { ...p, [field]: !p[field] } : p,
        ),
      );
    },
    [downloading],
  );

  const toggleSimpleStock = useCallback(
    (productId) => {
      if (downloading) return;
      setProducts((prev) =>
        prev.map((prod) => {
          if (prod.productId !== productId) return prod;
          if (isMultiVariant(prod)) return prod;
          const newStock = getTotalStock(prod) > 0 ? 0 : 1;
          const updatedVariants = (prod.product_variants ?? []).map((v) =>
            v.attributes?.es_default ? { ...v, stock: newStock } : v,
          );
          return {
            ...prod,
            stock: newStock,
            product_variants:
              updatedVariants.length > 0
                ? updatedVariants
                : prod.product_variants,
          };
        }),
      );
    },
    [downloading],
  );

  // ─── Selección ────────────────────────────────────────────────────────────
  const isProductSelected = useCallback(
    (productId) => selectedProductIds.has(productId),
    [selectedProductIds],
  );

  const toggleProductSelection = useCallback(
    (productId, image) => {
      if (downloading) return;
      setSelectedProducts((prev) =>
        prev.some((s) => s.productId === productId)
          ? prev.filter((s) => s.productId !== productId)
          : [...prev, { productId, image }],
      );
    },
    [downloading],
  );

  const toggleSelectAllInCategory = useCallback(
    (categoryId) => {
      if (downloading) return;
      const catProds = getCategoryProducts(categoryId).filter(
        (p) => !pendingDeletes[p.productId],
      );
      const catIds = catProds.map((p) => p.productId);
      const allSelected = catIds.every((id) => selectedProductIds.has(id));
      setSelectedProducts((prev) => {
        if (allSelected)
          return prev.filter((s) => !catIds.includes(s.productId));
        const existing = new Set(prev.map((s) => s.productId));
        const toAdd = catProds
          .filter((p) => !existing.has(p.productId))
          .map((p) => ({ productId: p.productId, image: p.image }));
        return [...prev, ...toAdd];
      });
    },
    [downloading, getCategoryProducts, selectedProductIds, pendingDeletes],
  );

  const clearSelection = useCallback(() => setSelectedProducts([]), []);

  const openDeleteDialog = useCallback(() => {
    if (downloading || selectedProducts.length === 0) return;
    setDeleteConfirmation("");
    setDeleteDialogOpen(true);
  }, [downloading, selectedProducts.length]);

  const closeDeleteDialog = useCallback((open) => {
    setDeleteDialogOpen(open);
    if (!open) setDeleteConfirmation("");
  }, []);

  // ─── API ──────────────────────────────────────────────────────────────────
  const deleteProduct = useCallback(
    async (value) => {
      setDownloading(true);
      if (!value?.length) {
        setDownloading(false);
        toast.error("No hay productos para eliminar");
        return;
      }
      const formData = new FormData();
      formData.append("values", JSON.stringify(value));
      try {
        await toast.promise(
          apiClient.delete(
            `/api/tienda/${webshop?.store?.sitioweb}/products/`,
            { data: formData },
          ),
          {
            loading: "Eliminando productos...",
            success: (response) => {
              const ids = new Set(value.map((s) => s.productId));
              setWebshop((prev) => ({
                ...prev,
                products: prev.products.filter((p) => !ids.has(p.productId)),
              }));
              setSelectedProducts([]);
              return response?.data?.message ?? "Productos eliminados";
            },
            error: (err) =>
              err?.response?.data?.message ??
              err?.message ??
              "Error al eliminar",
          },
        );
      } catch (err) {
        console.error(err);
      } finally {
        setDownloading(false);
      }
    },
    [webshop?.store?.sitioweb, setWebshop],
  );

  // Eliminación por swipe: la fila se reemplaza por "Deshacer" durante UNDO_MS
  // y pasado ese tiempo se elimina de verdad en el servidor.
  const scheduleSwipeDelete = useCallback(
    (product) => {
      const id = product.productId;
      setOpenSwipeId(null);
      setPendingDeletes((p) => ({ ...p, [id]: true }));
      setSelectedProducts((prev) => prev.filter((s) => s.productId !== id));
      clearTimeout(timersRef.current[id]);
      timersRef.current[id] = setTimeout(async () => {
        delete timersRef.current[id];
        await deleteProduct([{ productId: id, image: product.image }]);
        setPendingDeletes((p) => {
          const next = { ...p };
          delete next[id];
          return next;
        });
      }, UNDO_MS);
    },
    [deleteProduct],
  );

  const undoSwipeDelete = useCallback((id) => {
    clearTimeout(timersRef.current[id]);
    delete timersRef.current[id];
    setPendingDeletes((p) => {
      const next = { ...p };
      delete next[id];
      return next;
    });
  }, []);

  const confirmSelectedDeletion = useCallback(() => {
    if (deleteConfirmation.trim().toUpperCase() !== "ELIMINAR") return;
    setDeleteDialogOpen(false);
    deleteProduct(selectedProducts);
  }, [deleteConfirmation, deleteProduct, selectedProducts]);

  const SaveData = useCallback(async () => {
    setDownloading(true);
    const modified = obtenerProductosModificados(savedProducts, products);
    if (!modified.length) {
      setDownloading(false);
      toast.info("No hay cambios para guardar");
      return;
    }
    const formData = new FormData();
    formData.append("products", JSON.stringify(modified));
    try {
      await toast.promise(
        run(({ onUploadProgress }) =>
          apiClient.put(
            `/api/tienda/${webshop?.store?.sitioweb}/products`,
            formData,
            { onUploadProgress },
          ),
        ),
        {
          loading: "Guardando cambios...",
          success: () => {
            setWebshop((prev) => ({ ...prev, products }));
            setSavedProducts(products);
            const n = modified.length;
            return `${n} producto${n === 1 ? "" : "s"} actualizado${n === 1 ? "" : "s"}`;
          },
          error: (err) =>
            err?.response?.data?.message ??
            err?.message ??
            "No se pudo actualizar",
        },
      );
    } catch (err) {
      console.error(err);
    } finally {
      setDownloading(false);
    }
  }, [savedProducts, products, run, webshop?.store?.sitioweb, setWebshop]);

  const dirty = useMemo(
    () => hasPendingChanges(products, savedProducts),
    [products, savedProducts],
  );

  const totalSelected = selectedProducts.length;
  const realCategoriesCount = categories.length;
  const pendingCount = Object.keys(pendingDeletes).length;
  const totalProducts = products.length - pendingCount;

  return (
    <div className="space-y-3 md:space-y-4">
      {/* ── Resumen + búsqueda + seleccionar + colapsar todo ─────────────── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">
              {totalProducts} producto{totalProducts !== 1 ? "s" : ""}
            </strong>{" "}
            · {realCategoriesCount} categoría
            {realCategoriesCount !== 1 ? "s" : ""}
          </p>
          {hintProductId != null && (
            <p
              id="swipe-help"
              role="note"
              className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
            >
              <ArrowLeft className="size-3.5 text-primary" aria-hidden="true" />
              arrastrá para ver acciones; vuelve a arrastrar para eliminar
              <span className="text-border" aria-hidden="true">
                ·
              </span>
              <ArrowRight
                className="size-3.5 text-primary"
                aria-hidden="true"
              />
              ocultar o publicar
            </p>
          )}
        </div>
        <div className="flex items-center gap-1.5 md:gap-2">
          <div className="relative flex-1 sm:w-60 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar productos..."
              aria-label="Buscar productos"
              className="min-h-11 w-full rounded-xl border border-input bg-background pl-8 pr-3 text-sm outline-none transition-shadow placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring md:min-h-9"
            />
          </div>
          <Button
            variant={selectMode ? "default" : "outline"}
            size="sm"
            onClick={toggleSelectMode}
            aria-pressed={selectMode}
            className="min-h-11 shrink-0 rounded-xl transition-all duration-200 md:min-h-9"
          >
            <ListChecks className="size-4 md:mr-2" />
            <span className="hidden md:inline">
              {selectMode ? "Cancelar" : "Seleccionar"}
            </span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleAllCategories}
            className="min-h-11 shrink-0 rounded-xl md:min-h-9"
          >
            {allCollapsed ? (
              <ChevronsUpDown className="size-4 md:mr-2" />
            ) : (
              <ChevronsDownUp className="size-4 md:mr-2" />
            )}
            <span className="hidden md:inline">
              {allCollapsed ? "Expandir todo" : "Colapsar todo"}
            </span>
          </Button>
        </div>
      </div>

      {/* ── Barra de selección (solo en modo selección) ──────────────────── */}
      {selectMode && (
        <Card className="sticky top-16 z-10 border-primary/20 bg-primary/5 shadow-none backdrop-blur animate-in fade-in slide-in-from-top-2 duration-200">
          <CardContent className="flex items-center justify-between gap-2 p-2.5 md:px-4">
            <span className="text-sm font-medium text-primary">
              {totalSelected > 0
                ? `${totalSelected} seleccionado${totalSelected !== 1 ? "s" : ""}`
                : "Selecciona productos"}
            </span>
            <div className="flex gap-1.5">
              {totalSelected > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 animate-in fade-in zoom-in-95 duration-150"
                  onClick={clearSelection}
                >
                  <X className="size-4 md:mr-2" />
                  <span className="hidden md:inline">Limpiar</span>
                </Button>
              )}
              <AlertDialog
                open={deleteDialogOpen}
                onOpenChange={closeDeleteDialog}
              >
                <AlertDialogTrigger asChild>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="h-8"
                    disabled={downloading || totalSelected === 0}
                    onClick={openDeleteDialog}
                  >
                    <Trash2 className="size-4 md:mr-2" />
                    <span className="hidden md:inline">Eliminar</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Estás seguro?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta acción eliminará permanentemente {totalSelected}{" "}
                      producto{totalSelected !== 1 ? "s" : ""}. No se puede
                      deshacer.
                    </AlertDialogDescription>
                    <div className="mt-4 space-y-2">
                      <label
                        htmlFor="delete-products-confirmation"
                        className="text-sm font-medium text-foreground"
                      >
                        Escribe <strong>ELIMINAR</strong> para confirmar
                      </label>
                      <input
                        id="delete-products-confirmation"
                        value={deleteConfirmation}
                        onChange={(event) =>
                          setDeleteConfirmation(event.target.value)
                        }
                        autoComplete="off"
                        autoFocus
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-destructive focus:ring-2 focus:ring-destructive/20"
                      />
                    </div>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={confirmSelectedDeletion}
                      disabled={
                        deleteConfirmation.trim().toUpperCase() !==
                          "ELIMINAR" || downloading
                      }
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Eliminar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Catálogo por categorías ──────────────────────────────────────── */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToWindowEdges]}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="grid gap-2.5 md:gap-3">
          {normalizedSearch && visibleCategories.length === 0 && (
            <div className="rounded-xl border-2 border-dashed border-border py-10 text-center text-sm text-muted-foreground animate-in fade-in duration-200">
              No se encontraron productos para “{search.trim()}”
            </div>
          )}

          {visibleCategories.map((category) => {
            const categoryProducts = getCategoryProducts(category.id);
            const liveProducts = categoryProducts.filter(
              (p) => !pendingDeletes[p.productId],
            );
            const categoryProductIds = liveProducts.map((p) => p.productId);
            const selectedInCategory = categoryProductIds.filter((id) =>
              selectedProductIds.has(id),
            ).length;
            const allSelectedInCategory =
              categoryProductIds.length > 0 &&
              selectedInCategory === categoryProductIds.length;
            const someSelectedInCategory =
              selectedInCategory > 0 &&
              selectedInCategory < categoryProductIds.length;
            // Con búsqueda activa siempre se expande para mostrar coincidencias
            const isCollapsed = !normalizedSearch && !!collapsed[category.id];

            return (
              <CategoryDropZone
                key={category.id}
                categoryId={category.id}
                className={cn(
                  "rounded-xl border bg-card shadow-none transition-colors duration-200",
                  category.isVirtual
                    ? "border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20"
                    : "border-border",
                )}
              >
                {/* Cabecera de la categoría */}
                <div className="flex items-center gap-2 px-2.5 py-2 md:gap-3 md:px-4">
                  <div
                    className={cn(
                      "flex shrink-0 items-center overflow-hidden transition-all duration-200 ease-out",
                      selectMode && liveProducts.length > 0
                        ? "w-5 opacity-100"
                        : "pointer-events-none -mr-2 w-0 opacity-0 md:-mr-3",
                    )}
                  >
                    <Checkbox
                      tabIndex={selectMode ? 0 : -1}
                      checked={
                        allSelectedInCategory
                          ? true
                          : someSelectedInCategory
                            ? "indeterminate"
                            : false
                      }
                      onCheckedChange={() =>
                        toggleSelectAllInCategory(category.id)
                      }
                      aria-label={`Seleccionar todos los productos de ${category.name}`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCollapsed(category.id)}
                    aria-expanded={!isCollapsed}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <ChevronDown
                      className={cn(
                        "size-4 shrink-0 text-muted-foreground transition-transform duration-300",
                        isCollapsed && "-rotate-90",
                      )}
                    />
                    {category.isVirtual && (
                      <AlertTriangle className="size-4 shrink-0 text-amber-500" />
                    )}
                    <span className="truncate text-base font-bold text-card-foreground md:text-lg">
                      {category.name}
                    </span>
                  </button>

                  {selectedInCategory > 0 && (
                    <Badge
                      variant="secondary"
                      className="bg-primary/10 text-primary animate-in fade-in zoom-in-95 duration-150"
                    >
                      {selectedInCategory}
                      <span className="hidden sm:inline">
                        &nbsp;seleccionado{selectedInCategory !== 1 ? "s" : ""}
                      </span>
                    </Badge>
                  )}
                  <Badge
                    variant="secondary"
                    className={cn(
                      "bg-secondary tabular-nums text-secondary-foreground",
                      category.isVirtual &&
                        "bg-amber-500/20 text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {liveProducts.length}
                    <span className="hidden sm:inline">&nbsp;productos</span>
                  </Badge>
                </div>

                {/* Filas (colapso animado) */}
                <div
                  className={cn(
                    "grid transition-[grid-template-rows] duration-300 ease-out",
                    isCollapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]",
                  )}
                >
                  <div
                    className="min-h-0 overflow-hidden"
                    aria-hidden={isCollapsed}
                    ref={(el) => {
                      if (!el) return;
                      if (isCollapsed) el.setAttribute("inert", "");
                      else el.removeAttribute("inert");
                    }}
                  >
                    <SortableContext
                      items={categoryProductIds}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="grid gap-1.5 border-t border-border p-1.5 md:p-2">
                        {categoryProducts.map((product) =>
                          pendingDeletes[product.productId] ? (
                            <UndoRow
                              key={product.productId}
                              product={product}
                              onUndo={undoSwipeDelete}
                            />
                          ) : (
                            <SortableProductItem
                              key={product.productId}
                              product={product}
                              webshop={webshop}
                              selectMode={selectMode}
                              isSelected={isProductSelected(product.productId)}
                              swipeOpen={openSwipeId === product.productId}
                              showHint={hintProductId === product.productId}
                              onSwipeOpen={openSwipe}
                              onSwipeClose={closeSwipe}
                              onSwipeDelete={scheduleSwipeDelete}
                              onToggleSelection={toggleProductSelection}
                              onToggleStatus={toggleProductStatus}
                              onOpenPreview={openPreview}
                            />
                          ),
                        )}
                        {categoryProducts.length === 0 && (
                          <div className="flex min-h-18 items-center justify-center rounded-xl border-2 border-dashed border-border text-center text-sm text-muted-foreground">
                            {category.isVirtual
                              ? "No hay productos sin categoría"
                              : "Arrastra productos aquí o agrega nuevos"}
                          </div>
                        )}
                        {!category.isVirtual && !normalizedSearch && (
                          <AddProductLink category={category} />
                        )}
                      </div>
                    </SortableContext>
                  </div>
                </div>
              </CategoryDropZone>
            );
          })}
        </div>

        <DragOverlay dropAnimation={dropAnimationConfig}>
          {activeProduct ? <DragOverlayCard product={activeProduct} /> : null}
        </DragOverlay>
      </DndContext>

      <AddCategoryLink />

      <SavingBar
        dirty={dirty}
        phase={phase}
        progress={progress}
        actions={
          <DockButton
            icon={Check}
            iconPosition="end"
            label="Guardar"
            onClick={SaveData}
            disabled={downloading || !dirty}
          />
        }
      />

      <ProductPreviewDialog
        product={previewProduct}
        webshop={webshop}
        downloading={downloading}
        onClose={closePreview}
        onToggleStatus={toggleProductStatus}
        onToggleSimpleStock={toggleSimpleStock}
        onDelete={deleteProduct}
      />

      <ConfirmationOut action={dirty} />
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const hasPendingChanges = (data, store) =>
  JSON.stringify(data) !== JSON.stringify(store);

const obtenerProductosModificados = (originales, nuevos) => {
  const map = Object.fromEntries(originales.map((p) => [p.productId, p]));
  return nuevos.filter((nuevo) => {
    const orig = map[nuevo.productId];
    if (!orig) return false;
    const variantStockCambio = (nuevo.product_variants ?? []).some((nv) => {
      const ov = (orig.product_variants ?? []).find((v) => v.id === nv.id);
      return ov && Number(ov.stock) !== Number(nv.stock);
    });
    return (
      orig.stock !== nuevo.stock ||
      orig.order !== nuevo.order ||
      orig.visible !== nuevo.visible ||
      orig.caja !== nuevo.caja ||
      variantStockCambio
    );
  });
};