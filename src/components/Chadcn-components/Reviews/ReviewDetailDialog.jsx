"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  Ban,
  Check,
  Clock,
  History,
  Loader2,
  MessageSquare,
  Package,
  Star,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  createBrandReply,
  deleteReview,
  loadReviewDetail,
  moderateReview,
} from "@/lib/reviews/actions";
import {
  AUDIT_ACTION_LABELS,
  formatReviewDate,
  formatReviewDateTime,
  kindOf,
  statusClass,
  statusLabel,
} from "@/lib/reviews/constants";

const MAX_COMMENT_LENGTH = 4000;
const MAX_NOTE_LENGTH = 500;

function Stars({ rating }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-amber-600"
      role="img"
      aria-label={`${rating} de 5 estrellas`}
    >
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          aria-hidden="true"
          className={`size-4 ${value <= rating ? "fill-current" : "text-muted-foreground/40"}`}
        />
      ))}
    </span>
  );
}

const STATUS_ICONS = {
  approved: BadgeCheck,
  published: BadgeCheck,
  rejected: Ban,
  pending: Clock,
};

function StatusBadge({ status }) {
  const Icon = STATUS_ICONS[status] ?? Clock;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${statusClass(
        status,
      )}`}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {statusLabel(status)}
    </span>
  );
}

function Feedback({ value }) {
  if (!value) return null;

  return (
    <p
      role={value.type === "error" ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-sm leading-6 ${
        value.type === "error"
          ? "bg-destructive/10 text-destructive"
          : "bg-emerald-50 text-emerald-900"
      }`}
    >
      {value.message}
    </p>
  );
}

export default function ReviewDetailDialog({
  open,
  onOpenChange,
  selection,
  onChanged,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

  const [rejectMode, setRejectMode] = useState(false);
  const [rejectNote, setRejectNote] = useState("");

  const [replyRejectId, setReplyRejectId] = useState(null);
  const [replyRejectNote, setReplyRejectNote] = useState("");

  const [brandReply, setBrandReply] = useState("");
  const [brandReplyParentId, setBrandReplyParentId] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const kind = selection?.kind === "product" ? "product" : "store";
  const replyKind = kind === "product" ? "product_reply" : "store_reply";

  const selectionKey = selection ? `${selection.kind}:${selection.id}` : null;

  const loadDetail = useCallback(async () => {
    if (!selection?.id) return;

    setLoading(true);
    setError(null);

    const response = await loadReviewDetail({
      kind: selection.kind,
      id: selection.id,
    });

    if (!response.ok) {
      setError(response.error);
      setDetail(null);
    } else {
      setDetail(response.data);
    }

    setLoading(false);
  }, [selection]);

  useEffect(() => {
    if (!open || !selectionKey) return;

    setDetail(null);
    setFeedback(null);
    setError(null);
    setRejectMode(false);
    setRejectNote("");
    setReplyRejectId(null);
    setDeleteTarget(null);
    setBrandReply("");
    setBrandReplyParentId(null);

    void loadDetail();
    // selectionKey identifica de forma estable la selección actual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectionKey]);

  const review = detail?.review ?? null;
  const replies = useMemo(() => detail?.replies ?? [], [detail]);
  const audit = detail?.audit ?? [];

  const reload = useCallback(async () => {
    await loadDetail();
    onChanged?.();
  }, [loadDetail, onChanged]);

  const runModeration = useCallback(
    async (targetKind, targetId, action, note, successMessage) => {
      const key = `${action}:${targetKind}:${targetId}`;
      setBusyKey(key);
      setFeedback(null);

      const response = await moderateReview({
        kind: targetKind,
        id: targetId,
        action,
        note,
      });

      setBusyKey(null);

      if (!response.ok) {
        setFeedback({ type: "error", message: response.error });
        return false;
      }

      await reload();
      setFeedback({ type: "success", message: successMessage });
      return true;
    },
    [reload],
  );

  const handleCreateBrandReply = useCallback(async () => {
    if (!review?.id) return;
    const text = brandReply.trim();
    if (!text) {
      setFeedback({
        type: "error",
        message: "Escribe una respuesta antes de enviarla.",
      });
      return;
    }

    setBusyKey("create-brand-reply");
    setFeedback(null);

    const response = await createBrandReply({
      kind: replyKind,
      commentId: review.id,
      parentReplyId: brandReplyParentId,
      comment: text,
    });

    setBusyKey(null);

    if (!response.ok) {
      setFeedback({ type: "error", message: response.error });
      return;
    }

    setBrandReply("");
    setBrandReplyParentId(null);
    await reload();
    setFeedback({
      type: "success",
      message:
        "Respuesta enviada como marca. Quedará visible cuando sea aprobada.",
    });
  }, [brandReply, brandReplyParentId, reload, replyKind, review?.id]);

  const handleApprove = useCallback(async () => {
    if (!review) return;
    await runModeration(
      kind,
      review.id,
      "approve",
      null,
      "La opinión fue publicada.",
    );
  }, [kind, review, runModeration]);

  const handleReject = useCallback(async () => {
    if (!review) return;

    if (rejectNote.trim().length < 3) {
      setFeedback({
        type: "error",
        message: "Indica un motivo de rechazo de al menos 3 caracteres.",
      });
      return;
    }

    const ok = await runModeration(
      kind,
      review.id,
      "reject",
      rejectNote.trim(),
      "La opinión fue rechazada.",
    );

    if (ok) {
      setRejectMode(false);
      setRejectNote("");
    }
  }, [kind, rejectNote, review, runModeration]);

  const handleReplyReject = useCallback(
    async (reply) => {
      if (replyRejectNote.trim().length < 3) {
        setFeedback({
          type: "error",
          message: "Indica un motivo de rechazo de al menos 3 caracteres.",
        });
        return;
      }

      const ok = await runModeration(
        replyKind,
        reply.id,
        "reject",
        replyRejectNote.trim(),
        "La respuesta fue rechazada.",
      );

      if (ok) {
        setReplyRejectId(null);
        setReplyRejectNote("");
      }
    },
    [replyKind, replyRejectNote, runModeration],
  );

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;

    setBusyKey(`delete:${deleteTarget.kind}:${deleteTarget.id}`);
    setFeedback(null);

    const response = await deleteReview({
      kind: deleteTarget.kind,
      id: deleteTarget.id,
    });

    setBusyKey(null);

    if (!response.ok) {
      setFeedback({ type: "error", message: response.error });
      setDeleteTarget(null);
      return;
    }

    setDeleteTarget(null);

    if (deleteTarget.isRoot) {
      onChanged?.();
      onOpenChange(false);
      return;
    }

    setFeedback({ type: "success", message: "La respuesta fue eliminada." });
    await reload();
  }, [deleteTarget, onChanged, onOpenChange, reload]);

  const title = review
    ? `Opinión de ${kindOf(review.kind).label.toLowerCase()}`
    : "Detalle de la opinión";

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="pr-8 text-xl text-foreground">
              {title}
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Revisa el contenido, modera su publicación y gestiona las
              respuestas.
            </DialogDescription>
          </DialogHeader>

          {loading ? (
            <div className="flex min-h-48 items-center justify-center">
              <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                Cargando opinión…
              </p>
            </div>
          ) : error ? (
            <div className="space-y-3">
              <p
                role="alert"
                className="rounded-xl bg-destructive/10 px-4 py-3 text-sm leading-6 text-destructive"
              >
                {error}
              </p>
              <Button type="button" variant="outline" onClick={loadDetail}>
                Volver a intentar
              </Button>
            </div>
          ) : review ? (
            <div className="space-y-5">
              <Feedback value={feedback} />
              <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                  <div className="min-w-0 space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      {review.kind === "product" ? (
                        <Package aria-hidden="true" className="size-3.5" />
                      ) : (
                        <Store aria-hidden="true" className="size-3.5" />
                      )}
                      {review.productTitle || "Opinión de tienda"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {review.authorName}
                      </span>
                      {" · "}
                      <span className="text-xs tabular-nums">
                        {formatReviewDate(review.createdAt)}
                        {review.updatedAt &&
                          review.createdAt &&
                          review.updatedAt !== review.createdAt && (
                            <>
                              {" "}
                              · actualizada{" "}
                              {formatReviewDateTime(review.updatedAt)}
                            </>
                          )}
                      </span>
                    </p>
                  </div>
                  <StatusBadge status={review.status} />
                </div>

                <div className="space-y-2 rounded-xl bg-muted p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Reseña del cliente
                      {review.rating > 0 ? ` (${review.rating} de 5)` : ""}
                    </span>
                    {review.rating > 0 && <Stars rating={review.rating} />}
                  </div>
                  {review.comment ? (
                    <p className="whitespace-pre-wrap wrap-break-word text-pretty text-base leading-7 text-foreground">
                      {review.comment}
                    </p>
                  ) : (
                    <p className="text-sm italic text-muted-foreground">
                      Sin comentario escrito.
                    </p>
                  )}
                </div>

                {review.moderationNote && (
                  <div className="rounded-xl border border-border p-3 text-sm leading-6 text-foreground/80">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Nota de moderación
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">
                      {review.moderationNote}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/15"
                      onClick={() => {
                        setRejectMode((value) => !value);
                        setRejectNote("");
                        setFeedback(null);
                      }}
                      disabled={Boolean(busyKey)}
                    >
                      <X aria-hidden="true" />
                      Rechazar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setDeleteTarget({
                          kind,
                          id: review.id,
                          isRoot: true,
                        })
                      }
                      disabled={Boolean(busyKey)}
                    >
                      <Trash2 aria-hidden="true" />
                      Eliminar
                    </Button>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    className="bg-green-700 text-white hover:bg-green-800"
                    onClick={handleApprove}
                    disabled={Boolean(busyKey)}
                  >
                    {busyKey === `approve:${kind}:${review.id}` ? (
                      <Loader2 aria-hidden="true" className="animate-spin" />
                    ) : (
                      <Check aria-hidden="true" />
                    )}
                    Aprobar y publicar
                  </Button>
                </div>
              </section>

              {rejectMode && (
                <section className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
                  <label
                    htmlFor="review-reject-note"
                    className="block text-sm font-semibold text-destructive"
                  >
                    Motivo del rechazo
                  </label>
                  <Textarea
                    id="review-reject-note"
                    value={rejectNote}
                    onChange={(event) =>
                      setRejectNote(
                        event.target.value.slice(0, MAX_NOTE_LENGTH),
                      )
                    }
                    rows={3}
                    placeholder="Explica brevemente por qué no se publica esta opinión."
                    className="bg-card"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={handleReject}
                      disabled={Boolean(busyKey)}
                    >
                      <X aria-hidden="true" />
                      Confirmar rechazo
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRejectMode(false)}
                      disabled={Boolean(busyKey)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <h3 className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                  <MessageSquare aria-hidden="true" className="size-4" />
                  Respuestas ({replies.length})
                </h3>

                <div className="space-y-2 rounded-xl border border-border bg-card p-4 sm:p-5">
                  <p className="text-sm font-semibold text-foreground">
                    Responder como marca
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Esta respuesta se publicará con tu usuario de tienda. La
                    opinión debe estar publicada para poder responderla.
                  </p>
                  <Textarea
                    value={brandReply}
                    onChange={(event) =>
                      setBrandReply(
                        event.target.value.slice(0, MAX_COMMENT_LENGTH),
                      )
                    }
                    rows={3}
                    placeholder="Escribe una respuesta pública de la tienda..."
                    className="bg-card"
                    disabled={
                      Boolean(busyKey) || review?.status !== "published"
                    }
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      {brandReply.length}/{MAX_COMMENT_LENGTH}
                      {review?.status !== "published"
                        ? " · Aprueba la opinión para poder responder."
                        : ""}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCreateBrandReply}
                      disabled={
                        Boolean(busyKey) ||
                        review?.status !== "published" ||
                        !brandReply.trim()
                      }
                    >
                      {busyKey === "create-brand-reply" ? (
                        <Loader2 aria-hidden="true" className="animate-spin" />
                      ) : (
                        <MessageSquare aria-hidden="true" />
                      )}
                      Enviar respuesta
                    </Button>
                  </div>
                </div>

                {replies.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border bg-card px-4 py-5 text-sm text-muted-foreground">
                    Esta opinión todavía no tiene respuestas.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {replies.map((reply) => {
                      const isRejecting = replyRejectId === reply.id;
                      const busy = busyKey?.endsWith(`:${reply.id}`);

                      return (
                        <li
                          key={reply.id}
                          className={`rounded-r-lg border-l-2 border-primary bg-muted p-4 ${
                            reply.parentReplyId ? "ml-4 sm:ml-6" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-foreground">
                                {reply.authorName}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {formatReviewDate(reply.createdAt)}
                                {reply.parentReplyId
                                  ? " · respuesta anidada"
                                  : " · respuesta directa"}
                              </p>
                            </div>
                            <StatusBadge status={reply.status} />
                          </div>

                          <p className="mt-2 whitespace-pre-wrap wrap-break-word text-sm leading-6 text-foreground/80">
                            {reply.comment}
                          </p>
                          {reply.moderationNote && (
                            <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs leading-5 text-muted-foreground">
                              <span className="font-semibold">
                                Nota de moderación:
                              </span>{" "}
                              {reply.moderationNote}
                            </p>
                          )}

                          {isRejecting && (
                            <div className="mt-3 space-y-2 rounded-xl bg-destructive/10 p-3">
                              <Textarea
                                value={replyRejectNote}
                                onChange={(event) =>
                                  setReplyRejectNote(
                                    event.target.value.slice(
                                      0,
                                      MAX_NOTE_LENGTH,
                                    ),
                                  )
                                }
                                rows={2}
                                placeholder="Motivo del rechazo (mínimo 3 caracteres)"
                                className="bg-card"
                              />
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleReplyReject(reply)}
                                  disabled={Boolean(busyKey)}
                                >
                                  Confirmar rechazo
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setReplyRejectId(null)}
                                  disabled={Boolean(busyKey)}
                                >
                                  Cancelar
                                </Button>
                              </div>
                            </div>
                          )}

                          {!isRejecting && (
                            <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-2">
                              <Button
                                type="button"
                                size="xs"
                                onClick={() =>
                                  runModeration(
                                    replyKind,
                                    reply.id,
                                    "approve",
                                    null,
                                    "La respuesta fue publicada.",
                                  )
                                }
                                disabled={Boolean(busyKey)}
                                className="bg-green-700 text-white hover:bg-green-800"
                              >
                                {busyKey ===
                                `approve:${replyKind}:${reply.id}` ? (
                                  <Loader2
                                    aria-hidden="true"
                                    className="animate-spin"
                                  />
                                ) : (
                                  <Check aria-hidden="true" />
                                )}
                                Aprobar
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  setReplyRejectId(reply.id);
                                  setReplyRejectNote("");
                                  setFeedback(null);
                                }}
                                disabled={Boolean(busyKey)}
                              >
                                <X aria-hidden="true" />
                                Rechazar
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="destructive"
                                onClick={() =>
                                  setDeleteTarget({
                                    kind: replyKind,
                                    id: reply.id,
                                    isRoot: false,
                                  })
                                }
                                disabled={Boolean(busyKey)}
                              >
                                <Trash2 aria-hidden="true" />
                                Eliminar
                              </Button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {audit.length > 0 && (
                <section className="space-y-2">
                  <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
                    <History aria-hidden="true" className="size-4" />
                    Historial de cambios
                  </h3>
                  <ul className="space-y-2">
                    {audit.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-xl border border-border bg-muted px-3 py-2 text-xs leading-5 text-muted-foreground"
                      >
                        <span className="font-semibold text-foreground">
                          {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {formatReviewDateTime(entry.createdAt)}
                        </span>
                        {entry.note && (
                          <span className="mt-1 block text-muted-foreground">
                            {entry.note}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No se pudo mostrar la opinión.
            </p>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(value) => !value && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget?.isRoot
                ? "¿Eliminar esta opinión?"
                : "¿Eliminar esta respuesta?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.isRoot
                ? "La opinión y todas sus respuestas se eliminarán de forma permanente."
                : "La respuesta y sus respuestas anidadas se eliminarán de forma permanente."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(busyKey)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={Boolean(busyKey)}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busyKey?.startsWith("delete:") ? (
                <Loader2 aria-hidden="true" className="animate-spin" />
              ) : (
                <Trash2 aria-hidden="true" />
              )}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
