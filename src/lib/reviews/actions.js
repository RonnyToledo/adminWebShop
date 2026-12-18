"use server";

import { revalidatePath } from "next/cache";
import { getServerUser } from "@/lib/server-auth";
import { createServerSupabase } from "@/lib/supabase-server";
import {
  getCommercialReviewDetail,
  getReviewStore,
  getReviewsEditAccess,
  listCommercialReviews,
} from "./queries";
import {
  REVIEW_KIND_VALUES,
  REVIEW_RECORD_KINDS,
} from "./constants";

const MAX_CONTENT_LENGTH = 4000;
const MAX_NOTE_LENGTH = 500;

function fail(code, error) {
  return { ok: false, code, error };
}

async function resolveContext() {
  const userData = await getServerUser();

  if (!userData?.userId) {
    return {
      error: fail("UNAUTHENTICATED", "Debes iniciar sesión para continuar."),
    };
  }

  const supabase = await createServerSupabase();
  const store = await getReviewStore(supabase, userData.userId);

  if (!store) {
    return {
      error: fail(
        "FORBIDDEN",
        "Solo el propietario titular de la tienda puede moderar opiniones.",
      ),
    };
  }

  return { supabase, store, userId: userData.userId };
}

function mapDatabaseError(error) {
  const message = String(error?.message ?? "");
  const code = String(error?.code ?? "");

  if (message.includes("PLAN_REQUIRED")) {
    return fail(
      "PLAN_REQUIRED",
      "La edición de opiniones y respuestas requiere el plan Pro o Business.",
    );
  }

  if (
    code === "42501" ||
    /no autorizado|solo el propietario|permission denied/i.test(message)
  ) {
    return fail("FORBIDDEN", "No tienes permiso para realizar esta acción.");
  }

  if (code === "P0002" || /no encontrada|not found/i.test(message)) {
    return fail("NOT_FOUND", "La opinión ya no existe o fue eliminada.");
  }

  if (code === "22023") {
    return fail("INVALID", message || "Los datos enviados no son válidos.");
  }

  if (
    code === "PGRST202" ||
    code === "42883" ||
    /function .* does not exist|schema cache/i.test(message)
  ) {
    return fail(
      "MIGRATION_REQUIRED",
      "La migración de opiniones aún no está aplicada en la base de datos.",
    );
  }

  console.error("[reviews] Error de base de datos:", error);
  return fail(
    "UNKNOWN",
    "No se pudo completar la acción. Inténtalo de nuevo.",
  );
}

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function loadReviewsPage(input = {}) {
  const ctx = await resolveContext();
  if (ctx.error) return ctx.error;

  const kind = REVIEW_KIND_VALUES.includes(input.kind) ? input.kind : "store";
  const status = ["pending", "published", "rejected", "all"].includes(
    input.status,
  )
    ? input.status
    : "pending";
  const page = Math.max(1, Number(input.page) || 1);
  const search =
    typeof input.search === "string" ? input.search.slice(0, 80) : "";

  try {
    const data = await listCommercialReviews(ctx.supabase, ctx.store.id_uuid, {
      kind,
      status,
      page,
      search,
    });
    return { ok: true, data };
  } catch (error) {
    return mapDatabaseError(error);
  }
}

export async function loadReviewDetail(input = {}) {
  const ctx = await resolveContext();
  if (ctx.error) return ctx.error;

  const kind = REVIEW_KIND_VALUES.includes(input.kind) ? input.kind : "store";
  const id = parseId(input.id);

  if (!id) return fail("INVALID", "El identificador no es válido.");

  try {
    const data = await getCommercialReviewDetail(
      ctx.supabase,
      ctx.store.id_uuid,
      { kind, id },
    );

    if (!data) {
      return fail("NOT_FOUND", "La opinión ya no existe o fue eliminada.");
    }

    const canEdit = await getReviewsEditAccess(ctx.supabase, ctx.store);
    return { ok: true, data: { ...data, canEdit } };
  } catch (error) {
    return mapDatabaseError(error);
  }
}

export async function moderateReview(input = {}) {
  const ctx = await resolveContext();
  if (ctx.error) return ctx.error;

  const kind = REVIEW_RECORD_KINDS.includes(input.kind) ? input.kind : null;
  const action = input.action === "approve" ? "approve" : input.action === "reject" ? "reject" : null;
  const id = parseId(input.id);
  const note =
    typeof input.note === "string"
      ? input.note.trim().slice(0, MAX_NOTE_LENGTH)
      : null;

  if (!kind) return fail("INVALID", "El tipo de opinión no es válido.");
  if (!action) return fail("INVALID", "La acción de moderación no es válida.");
  if (!id) return fail("INVALID", "El identificador no es válido.");
  if (action === "reject" && (!note || note.length < 3)) {
    return fail(
      "INVALID",
      "Indica un motivo de rechazo de al menos 3 caracteres.",
    );
  }

  try {
    const { data, error } = await ctx.supabase.rpc(
      "moderate_commercial_review",
      {
        p_kind: kind,
        p_id: id,
        p_action: action,
        p_note: note || null,
      },
    );

    if (error) return mapDatabaseError(error);
    revalidatePath("/reviews");
    return { ok: true, data };
  } catch (error) {
    return mapDatabaseError(error);
  }
}

export async function editReviewContent(input = {}) {
  const ctx = await resolveContext();
  if (ctx.error) return ctx.error;

  const kind = REVIEW_KIND_VALUES.includes(input.kind) ? input.kind : null;
  const id = parseId(input.id);
  const rating = Number(input.rating);
  const comment =
    typeof input.comment === "string" ? input.comment.trim() : "";
  const note =
    typeof input.note === "string"
      ? input.note.trim().slice(0, MAX_NOTE_LENGTH)
      : null;

  if (!kind) return fail("INVALID", "El tipo de opinión no es válido.");
  if (!id) return fail("INVALID", "El identificador no es válido.");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return fail("INVALID", "La puntuación debe estar entre 1 y 5.");
  }
  if (comment.length > MAX_CONTENT_LENGTH) {
    return fail(
      "INVALID",
      `La opinión no puede superar ${MAX_CONTENT_LENGTH} caracteres.`,
    );
  }

  const canEdit = await getReviewsEditAccess(ctx.supabase, ctx.store);
  if (!canEdit) {
    return fail(
      "PLAN_REQUIRED",
      "La edición de opiniones requiere el plan Pro o Business.",
    );
  }

  try {
    const { data, error } = await ctx.supabase.rpc("edit_commercial_review", {
      p_kind: kind,
      p_id: id,
      p_comment: comment,
      p_rating: rating,
      p_note: note || null,
    });

    if (error) return mapDatabaseError(error);
    revalidatePath("/reviews");
    return { ok: true, data };
  } catch (error) {
    return mapDatabaseError(error);
  }
}

export async function editReplyContent(input = {}) {
  const ctx = await resolveContext();
  if (ctx.error) return ctx.error;

  const kind =
    input.kind === "store_reply"
      ? "store_reply"
      : input.kind === "product_reply"
        ? "product_reply"
        : null;
  const id = parseId(input.id);
  const comment =
    typeof input.comment === "string" ? input.comment.trim() : "";
  const note =
    typeof input.note === "string"
      ? input.note.trim().slice(0, MAX_NOTE_LENGTH)
      : null;

  if (!kind) return fail("INVALID", "El tipo de respuesta no es válido.");
  if (!id) return fail("INVALID", "El identificador no es válido.");
  if (!comment) return fail("INVALID", "La respuesta no puede estar vacía.");
  if (comment.length > MAX_CONTENT_LENGTH) {
    return fail(
      "INVALID",
      `La respuesta no puede superar ${MAX_CONTENT_LENGTH} caracteres.`,
    );
  }

  const canEdit = await getReviewsEditAccess(ctx.supabase, ctx.store);
  if (!canEdit) {
    return fail(
      "PLAN_REQUIRED",
      "La edición de respuestas requiere el plan Pro o Business.",
    );
  }

  try {
    const { data, error } = await ctx.supabase.rpc("edit_commercial_reply", {
      p_kind: kind,
      p_id: id,
      p_cmt: comment,
      p_note: note || null,
    });

    if (error) return mapDatabaseError(error);
    revalidatePath("/reviews");
    return { ok: true, data };
  } catch (error) {
    return mapDatabaseError(error);
  }
}

export async function deleteReview(input = {}) {
  const ctx = await resolveContext();
  if (ctx.error) return ctx.error;

  const kind = REVIEW_RECORD_KINDS.includes(input.kind) ? input.kind : null;
  const id = parseId(input.id);

  if (!kind) return fail("INVALID", "El tipo de opinión no es válido.");
  if (!id) return fail("INVALID", "El identificador no es válido.");

  try {
    const { data, error } = await ctx.supabase.rpc(
      "delete_commercial_review",
      { p_kind: kind, p_id: id },
    );

    if (error) return mapDatabaseError(error);
    revalidatePath("/reviews");
    return { ok: true, data };
  } catch (error) {
    return mapDatabaseError(error);
  }
}

export async function createBrandReply(input = {}) {
  const ctx = await resolveContext();
  if (ctx.error) return ctx.error;

  const kind =
    input.kind === "store_reply"
      ? "store_reply"
      : input.kind === "product_reply"
        ? "product_reply"
        : null;
  const commentId = parseId(input.commentId);
  const parentReplyId =
    input.parentReplyId == null || input.parentReplyId === ""
      ? null
      : parseId(input.parentReplyId);
  const comment =
    typeof input.comment === "string" ? input.comment.trim() : "";

  if (!kind) return fail("INVALID", "El tipo de respuesta no es válido.");
  if (!commentId) return fail("INVALID", "La opinión no es válida.");
  if (input.parentReplyId != null && input.parentReplyId !== "" && !parentReplyId) {
    return fail("INVALID", "La respuesta padre no es válida.");
  }
  if (!comment) return fail("INVALID", "La respuesta no puede estar vacía.");
  if (comment.length > MAX_CONTENT_LENGTH) {
    return fail(
      "INVALID",
      `La respuesta no puede superar ${MAX_CONTENT_LENGTH} caracteres.`,
    );
  }

  const table = kind === "store_reply" ? "replies" : "replies_coment";
  const payload = {
    id_comment: commentId,
    parent_reply_id: parentReplyId,
    user_id: ctx.userId,
    author_name_snapshot: ctx.store?.name || "Tienda",
    cmt: comment,
    // status lo fuerza la BD/RLS (pending). Se publica al aprobar.
  };

  try {
    const { data, error } = await ctx.supabase
      .from(table)
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      // RLS bloquea si el comentario padre no está publicado.
      const msg = String(error?.message ?? "");
      if (error?.code === "42501" || /row-level security|violates row-level/i.test(msg)) {
        return fail(
          "FORBIDDEN",
          "No se pudo publicar la respuesta. Verifica que la opinión esté publicada y que tengas permiso.",
        );
      }
      return mapDatabaseError(error);
    }

    revalidatePath("/reviews");
    return { ok: true, data };
  } catch (error) {
    return mapDatabaseError(error);
  }
}
