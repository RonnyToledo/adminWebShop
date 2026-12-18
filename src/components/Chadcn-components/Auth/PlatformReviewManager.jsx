"use client";

import { useState } from "react";
import {
  CheckCircle2,
  MessageSquareQuote,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import { supabase } from "@/lib/supa";
import { Button } from "@/components/ui/button";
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

const REVIEW_FIELDS =
  "id, rating, would_recommend, headline, review_text, status, moderation_note, created_at, updated_at";

const STATUS_LABELS = {
  pending: "Pendiente de aprobación",
  published: "Publicada",
  rejected: "Rechazada",
};

const STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-900 ring-amber-200",
  published: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  rejected: "bg-rose-50 text-rose-900 ring-rose-200",
};

function getEmptyForm() {
  return {
    rating: "",
    wouldRecommend: "",
    headline: "",
    reviewText: "",
  };
}

function getFormFromReview(review) {
  return {
    rating: String(review.rating),
    wouldRecommend: review.would_recommend ? "yes" : "no",
    headline: review.headline ?? "",
    reviewText: review.review_text,
  };
}

function getValidationMessage(form) {
  if (!["1", "2", "3", "4", "5"].includes(form.rating)) {
    return "Selecciona una calificación de 1 a 5 estrellas.";
  }
  if (!["yes", "no"].includes(form.wouldRecommend)) {
    return "Indica si recomendarías RouMenu.";
  }

  const headline = form.headline.trim();
  if (headline && (headline.length < 3 || headline.length > 120)) {
    return "El título debe tener entre 3 y 120 caracteres.";
  }

  const reviewText = form.reviewText.trim();
  if (reviewText.length < 20 || reviewText.length > 2000) {
    return "La opinión debe tener entre 20 y 2000 caracteres.";
  }

  return null;
}

function getRequestErrorMessage(error) {
  if (error?.code === "23505") {
    return "Esta cuenta ya tiene una opinión. Recarga la página para verla.";
  }
  if (error?.code === "23514") {
    return "Revisa la calificación, el título y la longitud de la opinión.";
  }
  if (error?.code === "42501") {
    return "No se pudo autorizar la operación. Actualiza la sesión e inténtalo de nuevo.";
  }
  if (error?.code === "PGRST116") {
    return "No encontramos tu opinión. Actualiza la página e inténtalo de nuevo.";
  }
  return "No se pudo completar la operación. Inténtalo de nuevo.";
}

function ReviewStars({ rating, label }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-amber-600"
      role="img"
      aria-label={label}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          aria-hidden="true"
          className={`size-4 ${
            index < rating ? "fill-current" : "text-slate-300"
          }`}
        />
      ))}
    </span>
  );
}

export default function PlatformReviewManager({ initialReview }) {
  const [review, setReview] = useState(initialReview);
  const [editing, setEditing] = useState(!initialReview);
  const [form, setForm] = useState(
    initialReview ? getFormFromReview(initialReview) : getEmptyForm(),
  );
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const startEditing = () => {
    setForm(review ? getFormFromReview(review) : getEmptyForm());
    setFeedback(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    if (!review) return;
    setForm(getFormFromReview(review));
    setFeedback(null);
    setEditing(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationMessage = getValidationMessage(form);
    if (validationMessage) {
      setFeedback({ type: "error", message: validationMessage });
      return;
    }

    setBusy(true);
    setFeedback(null);
    const payload = {
      rating: Number(form.rating),
      would_recommend: form.wouldRecommend === "yes",
      headline: form.headline.trim() || null,
      review_text: form.reviewText.trim(),
    };

    try {
      const request = review
        ? supabase.from("platform_reviews").update(payload).eq("id", review.id)
        : supabase.from("platform_reviews").insert(payload);
      const { data, error } = await request.select(REVIEW_FIELDS).single();

      if (error) {
        console.error("No se pudo guardar la opinión de RouMenu:", error);
        setFeedback({ type: "error", message: getRequestErrorMessage(error) });
        return;
      }

      setReview(data);
      setForm(getFormFromReview(data));
      setEditing(false);
      setFeedback({
        type: "success",
        message: review
          ? "Tu opinión fue actualizada y volverá a moderación antes de publicarse."
          : "Tu opinión fue enviada y está pendiente de aprobación.",
      });
    } catch (error) {
      console.error("Falló la solicitud para guardar la opinión:", error);
      setFeedback({
        type: "error",
        message: "No se pudo conectar con el servicio. Inténtalo de nuevo.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!review) return;
    setBusy(true);
    setFeedback(null);

    try {
      const { data, error } = await supabase
        .from("platform_reviews")
        .delete()
        .eq("id", review.id)
        .select("id")
        .maybeSingle();

      if (error) {
        console.error("No se pudo eliminar la opinión de RouMenu:", error);
        setFeedback({ type: "error", message: getRequestErrorMessage(error) });
        return;
      }
      if (!data) {
        setFeedback({
          type: "error",
          message:
            "No encontramos tu opinión para eliminarla. Recarga la página.",
        });
        return;
      }

      setReview(null);
      setForm(getEmptyForm());
      setEditing(true);
      setDeleteOpen(false);
      setFeedback({
        type: "success",
        message: "Tu opinión fue eliminada.",
      });
    } catch (error) {
      console.error("Falló la solicitud para eliminar la opinión:", error);
      setFeedback({
        type: "error",
        message: "No se pudo conectar con el servicio. Inténtalo de nuevo.",
      });
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = review
    ? (STATUS_LABELS[review.status] ?? "Estado desconocido")
    : null;

  return (
    <div className="space-y-5">
      {feedback && (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-xl px-4 py-3 text-sm leading-6 ${
            feedback.type === "error"
              ? "bg-rose-50 text-rose-900"
              : "bg-emerald-50 text-emerald-900"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {!editing && review && (
        <section
          aria-labelledby="personal-review-title"
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <ReviewStars
                rating={review.rating}
                label={`${review.rating} de 5 estrellas`}
              />
              <h2
                id="personal-review-title"
                className="font-serif text-2xl text-slate-900"
              >
                {review.headline || "Tu opinión sobre RouMenu"}
              </h2>
            </div>
            <span
              className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${
                STATUS_STYLES[review.status] ??
                "bg-slate-100 text-slate-800 ring-slate-200"
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">
            {review.review_text}
          </p>

          <p className="inline-flex items-center gap-2 text-sm text-slate-600">
            <CheckCircle2
              aria-hidden="true"
              className="size-4 text-slate-500"
            />
            {review.would_recommend
              ? "Recomendarías RouMenu"
              : "No recomendarías RouMenu"}
          </p>

          {review.status === "rejected" && review.moderation_note && (
            <div className="rounded-xl bg-rose-50 p-4 text-sm leading-6 text-rose-900">
              <p className="font-semibold">Observación de moderación</p>
              <p className="mt-1 whitespace-pre-wrap">
                {review.moderation_note}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
            <Button type="button" onClick={startEditing}>
              <Pencil aria-hidden="true" />
              Editar opinión
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 aria-hidden="true" />
              Eliminar
            </Button>
          </div>
        </section>
      )}

      {editing && (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        >
          {review && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
              Al guardar los cambios, la opinión volverá a estar pendiente y
              tendrá que pasar por moderación antes de mostrarse públicamente.
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-slate-900">
              Calificación
            </legend>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((rating) => {
                const active = Number(form.rating) >= rating;

                return (
                  <label
                    key={rating}
                    className="flex size-11 cursor-pointer items-center justify-center rounded-lg transition-colors duration-300 hover:bg-slate-100 focus-within:outline-none focus-within:ring-2 focus-within:ring-slate-500 motion-reduce:transition-none"
                  >
                    <input
                      className="peer sr-only"
                      type="radio"
                      name="rating"
                      value={rating}
                      checked={Number(form.rating) === rating}
                      onChange={(event) =>
                        updateForm("rating", event.target.value)
                      }
                      required
                    />

                    <Star
                      aria-hidden="true"
                      className={`size-7 transition-all duration-300 ease-out motion-reduce:transition-none ${
                        active
                          ? "fill-amber-400 text-amber-500 scale-110 animate-[star-fill_400ms_ease-out_both]"
                          : "fill-none text-slate-300 scale-100"
                      }`}
                      style={{
                        animationDelay: active
                          ? `${(rating - 1) * 70}ms`
                          : "0ms",
                      }}
                    />

                    <span className="sr-only">{rating} de 5 estrellas</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-slate-900">
              ¿Recomendarías RouMenu?
            </legend>
            <div className="flex flex-wrap gap-3">
              {[
                ["yes", "Sí"],
                ["no", "No"],
              ].map(([value, label]) => (
                <label
                  key={value}
                  className="cursor-pointer rounded-full focus-within:outline-none focus-within:ring-2 focus-within:ring-slate-500"
                >
                  <input
                    className="peer sr-only"
                    type="radio"
                    name="would-recommend"
                    value={value}
                    checked={form.wouldRecommend === value}
                    onChange={(event) =>
                      updateForm("wouldRecommend", event.target.value)
                    }
                    required
                  />
                  <span className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 text-sm font-medium text-slate-700 transition-colors peer-checked:border-slate-900 peer-checked:bg-slate-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-slate-500 motion-reduce:transition-none">
                    {label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label
              htmlFor="review-headline"
              className="block text-sm font-semibold text-slate-900"
            >
              Título{" "}
              <span className="font-normal text-slate-500">· opcional</span>
            </label>
            <input
              id="review-headline"
              type="text"
              maxLength={120}
              value={form.headline}
              onChange={(event) => updateForm("headline", event.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
              placeholder="Resume tu experiencia"
            />
            <p className="text-xs text-slate-500">
              Si añades un título, debe tener entre 3 y 120 caracteres.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="review-text"
              className="block text-sm font-semibold text-slate-900"
            >
              Tu opinión
            </label>
            <textarea
              id="review-text"
              minLength={20}
              maxLength={2000}
              rows={6}
              required
              value={form.reviewText}
              onChange={(event) => updateForm("reviewText", event.target.value)}
              className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base leading-6 text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
              placeholder="Cuéntanos qué te ha parecido RouMenu…"
            />
            <p className="text-xs text-slate-500">
              Entre 20 y 2000 caracteres. {form.reviewText.length}/2000
            </p>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
            <Button type="submit" disabled={busy}>
              <MessageSquareQuote aria-hidden="true" />
              {busy
                ? "Guardando…"
                : review
                  ? "Guardar cambios"
                  : "Enviar opinión"}
            </Button>
            {review && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={cancelEditing}
              >
                Cancelar
              </Button>
            )}
          </div>
        </form>
      )}

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar tu opinión?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará tu reseña de RouMenu. Si quieres compartir
              otra después, podrás crear una nueva.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Eliminando…" : "Sí, eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
