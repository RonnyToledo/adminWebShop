export const REVIEW_PAGE_SIZE = 10;

export const REVIEW_KINDS = {
  store: {
    value: "store",
    label: "Tienda",
    plural: "opiniones de tienda",
    replyKind: "store_reply",
  },
  product: {
    value: "product",
    label: "Producto",
    plural: "opiniones de producto",
    replyKind: "product_reply",
  },
};

export const REVIEW_KIND_VALUES = ["store", "product"];
export const REVIEW_RECORD_KINDS = [
  "store",
  "product",
  "store_reply",
  "product_reply",
];

export const REVIEW_STATUSES = [
  { value: "pending", label: "Pendientes" },
  { value: "published", label: "Publicadas" },
  { value: "rejected", label: "Rechazadas" },
  { value: "all", label: "Todas" },
];

export const REVIEW_STATUS_LABELS = {
  pending: "Pendiente",
  published: "Publicada",
  rejected: "Rechazada",
};

export const REVIEW_STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-900 ring-amber-200",
  published: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  rejected: "bg-rose-50 text-rose-900 ring-rose-200",
};

export const AUDIT_ACTION_LABELS = {
  moderate: "Moderación",
  edit_content: "Edición de opinión",
  edit_reply: "Edición de respuesta",
  delete: "Eliminación",
};

export function statusLabel(status) {
  return REVIEW_STATUS_LABELS[status] ?? "Desconocido";
}

export function statusClass(status) {
  return (
    REVIEW_STATUS_STYLES[status] ?? "bg-slate-100 text-slate-800 ring-slate-200"
  );
}

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dateTimeFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function formatReviewDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return dateFormatter.format(date);
}

export function formatReviewDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return dateTimeFormatter.format(date);
}

export function kindOf(kind) {
  return REVIEW_KINDS[kind] ?? REVIEW_KINDS.store;
}
