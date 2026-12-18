import { resolveStoreAccess } from "@/lib/store-access";
import { REVIEW_PAGE_SIZE } from "./constants";

const STORE_REVIEW_COLUMNS =
  "id, store_id, user_id, author_name_snapshot, comment, rating, status, created_at, updated_at, moderation_note, moderated_at, is_featured";

const PRODUCT_REVIEW_COLUMNS = `${STORE_REVIEW_COLUMNS.replace(
  "store_id",
  "product_id",
)}, products!inner(title)`;

const REPLY_COLUMNS =
  "id, id_comment, parent_reply_id, user_id, author_name_snapshot, cmt, status, created_at, updated_at, moderation_note, moderated_at";

function isMissingRelation(error) {
  const code = error?.code ?? "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "PGRST200" ||
    /does not exist|schema cache/i.test(error?.message ?? "")
  );
}

function cleanSearch(value) {
  return String(value ?? "")
    .trim()
    .replace(/[,%()*]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 80);
}

function productTitle(row) {
  const relation = row?.products;
  if (Array.isArray(relation)) return relation[0]?.title ?? null;
  return relation?.title ?? null;
}

function normalizeReview(row, kind) {
  return {
    id: String(row.id),
    kind,
    authorName: row.author_name_snapshot || "Usuario",
    userId: row.user_id ?? null,
    rating: Number(row.rating ?? 0),
    comment: row.comment ?? "",
    status: row.status ?? "pending",
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
    moderationNote: row.moderation_note ?? null,
    moderatedAt: row.moderated_at ?? null,
    isFeatured: row.is_featured === true,
    productTitle: kind === "product" ? productTitle(row) : null,
  };
}

function normalizeReply(row) {
  return {
    id: String(row.id),
    commentId: String(row.id_comment),
    parentReplyId: row.parent_reply_id ? String(row.parent_reply_id) : null,
    authorName: row.author_name_snapshot || "Usuario",
    userId: row.user_id ?? null,
    comment: row.cmt ?? "",
    status: row.status ?? "pending",
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
    moderationNote: row.moderation_note ?? null,
  };
}

/**
 * Tienda activa para moderar opiniones: la seleccionada en el panel, siempre
 * que el usuario sea su propietario titular (stores.editor_id). La moderación
 * sigue siendo exclusiva del owner, pero ahora respeta la tienda elegida en
 * lugar de asumir que existe una sola tienda propia.
 */
export async function getReviewStore(supabase, userId) {
  if (!userId) return null;

  const access = await resolveStoreAccess(supabase, userId);
  const context = access.context;

  if (!context || context.access_source !== "owner") return null;

  const { data, error } = await supabase
    .from("stores")
    .select("id_uuid, slug, name, plan_id, plan_expires_at, editor_id")
    .eq("id_uuid", context.store_id)
    .maybeSingle();

  if (error) {
    console.error("[reviews] No se pudo resolver la tienda titular:", error);
    return null;
  }

  if (!data || data.editor_id !== userId) return null;

  return data;
}

/**
 * La edición de contenido depende de `plan_features.reviews_edit`.
 * Se consulta mediante RPC (misma regla que aplica la base de datos), con
 * lectura directa de plan_features como respaldo; si no se puede verificar, no se concede.
 */
export async function getReviewsEditAccess(supabase, store) {
  if (!store?.id_uuid) return false;

  const { data, error } = await supabase.rpc("reviews_store_has_feature", {
    p_store_id: store.id_uuid,
    p_feature_key: "reviews_edit",
  });

  if (!error && typeof data === "boolean") return data;

  const { data: feature, error: featureError } = await supabase
    .from("plan_features")
    .select("enabled")
    .eq("plan_id", store.plan_id)
    .eq("feature_key", "reviews_edit")
    .maybeSingle();

  if (!featureError && feature) return feature.enabled === true;

  // No conceder acceso por plan hardcoded si plan_features no se puede verificar.
  return false;
}

export async function listCommercialReviews(
  supabase,
  storeId,
  { kind = "store", status = "pending", page = 1, search = "" } = {},
) {
  const safeKind = kind === "product" ? "product" : "store";
  const table = safeKind === "store" ? "store_comments" : "product_comments";
  const columns =
    safeKind === "store" ? STORE_REVIEW_COLUMNS : PRODUCT_REVIEW_COLUMNS;
  const safePage = Math.max(1, Number(page) || 1);
  const from = (safePage - 1) * REVIEW_PAGE_SIZE;

  let query = supabase
    .from(table)
    .select(columns, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + REVIEW_PAGE_SIZE - 1);

  if (safeKind === "store") {
    query = query.eq("store_id", storeId);
  } else {
    query = query.eq("products.store_id", storeId);
  }

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const term = cleanSearch(search);
  if (term) {
    query = query.ilike("comment", `%${term}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    if (isMissingRelation(error)) {
      return { rows: [], total: 0, page: safePage, pageSize: REVIEW_PAGE_SIZE };
    }
    throw error;
  }

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / REVIEW_PAGE_SIZE));

  return {
    rows: (data ?? []).map((row) => normalizeReview(row, safeKind)),
    total,
    page: Math.min(safePage, totalPages),
    pageSize: REVIEW_PAGE_SIZE,
    totalPages,
  };
}

export async function getCommercialReviewDetail(
  supabase,
  storeId,
  { kind = "store", id } = {},
) {
  const safeKind = kind === "product" ? "product" : "store";
  const table = safeKind === "store" ? "store_comments" : "product_comments";
  const columns =
    safeKind === "store" ? STORE_REVIEW_COLUMNS : PRODUCT_REVIEW_COLUMNS;
  const replyTable = safeKind === "store" ? "replies" : "replies_coment";
  const numericId = Number(id);

  if (!Number.isSafeInteger(numericId) || numericId <= 0) {
    throw new Error("El identificador de la opinión no es válido.");
  }

  let reviewQuery = supabase
    .from(table)
    .select(columns)
    .eq("id", numericId);

  reviewQuery =
    safeKind === "store"
      ? reviewQuery.eq("store_id", storeId)
      : reviewQuery.eq("products.store_id", storeId);

  const { data: review, error } = await reviewQuery.maybeSingle();

  if (error) {
    if (isMissingRelation(error)) return null;
    throw error;
  }
  if (!review) return null;

  const [{ data: replies, error: repliesError }, { data: auditRows }] =
    await Promise.all([
      supabase
        .from(replyTable)
        .select(REPLY_COLUMNS)
        .eq("id_comment", numericId)
        .order("created_at", { ascending: true }),
      supabase
        .from("commercial_review_audit")
        .select("id, action, note, created_at")
        .eq("kind", safeKind)
        .eq("record_id", numericId)
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

  if (repliesError) {
    console.error("[reviews] No se pudieron cargar las respuestas:", repliesError);
  }

  return {
    review: normalizeReview(review, safeKind),
    replies: (replies ?? []).map(normalizeReply),
    audit: (auditRows ?? []).map((row) => ({
      id: String(row.id),
      action: row.action,
      note: row.note ?? null,
      createdAt: row.created_at ?? null,
    })),
  };
}
