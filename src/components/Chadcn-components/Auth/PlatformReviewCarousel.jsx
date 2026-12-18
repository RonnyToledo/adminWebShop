"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Sparkles,
  Star,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

function formatReviewDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export default function PlatformReviewCarousel() {
  const [isDesktop, setIsDesktop] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const shouldRotate =
    reviews.length > 1 &&
    !isPaused &&
    !isHovered &&
    !isFocused &&
    !prefersReducedMotion;

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    const updateDesktop = () => setIsDesktop(mediaQuery.matches);

    updateDesktop();
    mediaQuery.addEventListener("change", updateDesktop);
    return () => mediaQuery.removeEventListener("change", updateDesktop);
  }, []);

  useEffect(() => {
    if (!isDesktop) return undefined;
    let active = true;

    async function loadReviews() {
      try {
        const supabase = getSupabaseClient();
        if (!supabase) {
          setLoadState("error");
          return;
        }

        const { data, error } = await supabase.rpc(
          "get_random_public_platform_reviews",
        );
        if (!active) return;

        if (error) {
          console.error("No se pudieron cargar las opiniones públicas:", error);
          setLoadState("error");
          return;
        }

        setReviews(Array.isArray(data) ? data : []);
        setLoadState("loaded");
      } catch (error) {
        if (!active) return;
        console.error("Falló la solicitud de opiniones públicas:", error);
        setLoadState("error");
      }
    }

    loadReviews();
    return () => {
      active = false;
    };
  }, [isDesktop]);

  useEffect(() => {
    if (!shouldRotate) return undefined;

    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % reviews.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [reviews.length, shouldRotate]);

  if (!isDesktop) return null;

  const review = reviews[activeIndex];
  const reviewDate = review ? formatReviewDate(review.created_at) : null;

  const changeReview = (direction) => {
    setActiveIndex(
      (index) => (index + direction + reviews.length) % reviews.length,
    );
  };

  return (
    <aside className="hidden w-full max-w-md flex-col justify-between py-8 text-white lg:flex">
      <div>
        <p className="text-sm font-medium text-slate-200">
          Opiniones sobre RouMenu
        </p>
        <h2 className="mt-4 max-w-md text-4xl font-semibold leading-tight tracking-tight">
          La experiencia, contada por sus usuarios.
        </h2>
      </div>

      <div
        className="mt-10"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocusCapture={() => setIsFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setIsFocused(false);
          }
        }}
      >
        {loadState === "loading" && (
          <p role="status" className="text-sm text-slate-200">
            Cargando opiniones aprobadas…
          </p>
        )}

        {loadState === "error" && (
          <p
            role="status"
            className="max-w-sm text-sm leading-6 text-slate-200"
          >
            No se pudieron cargar las opiniones ahora. Puedes continuar con tu
            acceso mientras tanto.
          </p>
        )}

        {loadState === "loaded" && reviews.length === 0 && (
          <p className="max-w-sm text-sm leading-6 text-slate-200">
            Aún no hay opiniones aprobadas para mostrar.
          </p>
        )}

        {review && (
          <>
            <div
              role="region"
              aria-roledescription="carrusel"
              aria-label="Opiniones aprobadas sobre RouMenu"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.figure
                  key={review.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    prefersReducedMotion ? undefined : { opacity: 0, y: -6 }
                  }
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.22,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  aria-live={shouldRotate ? "off" : "polite"}
                >
                  <div
                    className="flex items-center gap-1 text-amber-300"
                    role="img"
                    aria-label={`${review.rating} de 5 estrellas`}
                  >
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star
                        key={index}
                        aria-hidden="true"
                        className={`size-4 ${
                          index < review.rating ? "fill-current" : "opacity-35"
                        }`}
                      />
                    ))}
                  </div>
                  {review.headline && (
                    <h3 className="mt-5 text-xl font-semibold leading-snug">
                      {review.headline}
                    </h3>
                  )}
                  <blockquote className="mt-3 line-clamp-6 text-base leading-7 text-slate-100">
                    “{review.review_text}”
                  </blockquote>
                  <figcaption className="mt-6 flex items-end justify-between gap-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {review.author_name || "Usuario de RouMenu"}
                      </p>
                      {reviewDate && (
                        <time
                          dateTime={review.created_at}
                          className="mt-1 block text-xs text-slate-300"
                        >
                          {reviewDate}
                        </time>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {review.would_recommend && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-200">
                          <Check aria-hidden="true" className="size-3.5" />
                          La recomienda
                        </span>
                      )}
                      {review.is_featured && (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-200">
                          <Sparkles aria-hidden="true" className="size-3.5" />
                          Destacada
                        </span>
                      )}
                    </div>
                  </figcaption>
                </motion.figure>
              </AnimatePresence>
            </div>

            {reviews.length > 1 && (
              <div className="mt-7 flex items-center justify-between border-t border-white/20 pt-4">
                <span className="text-xs tabular-nums text-slate-300">
                  {activeIndex + 1} de {reviews.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsPaused((paused) => !paused)}
                    className="grid size-10 place-items-center rounded-full text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
                    aria-label={
                      isPaused
                        ? "Reanudar rotación de opiniones"
                        : "Pausar rotación de opiniones"
                    }
                    aria-pressed={isPaused}
                  >
                    {isPaused ? (
                      <Play aria-hidden="true" className="size-4" />
                    ) : (
                      <Pause aria-hidden="true" className="size-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => changeReview(-1)}
                    className="grid size-10 place-items-center rounded-full text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
                    aria-label="Opinión anterior"
                  >
                    <ChevronLeft aria-hidden="true" className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => changeReview(1)}
                    className="grid size-10 place-items-center rounded-full text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
                    aria-label="Siguiente opinión"
                  >
                    <ChevronRight aria-hidden="true" className="size-5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
