"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { SaveStatusText } from "./workbench";

const DONE_HOLD = 1200;
const ERROR_HOLD = 4000;

/* ─── Hook: progreso real + avance suave mientras responde el servidor ───
   - La subida real (axios onUploadProgress) ocupa hasta el 70 %.
   - Mientras el servidor procesa, avanza despacio hasta 94 %.
   - Al resolver salta a 100 %.
   El progreso es un MotionValue: no re-renderiza el componente padre. */
export function useSaveProgress() {
  const [phase, setPhase] = useState("idle"); // idle | saving | done | error
  const progress = useMotionValue(0);
  const real = useRef(0);
  const timers = useRef({ creep: null, reset: null });

  const clear = useCallback(() => {
    clearInterval(timers.current.creep);
    clearTimeout(timers.current.reset);
  }, []);
  useEffect(() => clear, [clear]);

  const settle = useCallback(
    (ms) => {
      timers.current.reset = setTimeout(() => {
        setPhase("idle");
        progress.set(0);
      }, ms);
    },
    [progress],
  );

  const run = useCallback(
    async (task) => {
      clear();
      real.current = 0;
      progress.set(0.05);
      setPhase("saving");
      timers.current.creep = setInterval(() => {
        const p = progress.get();
        progress.set(Math.max(p, real.current * 0.7, p + (0.94 - p) * 0.06));
      }, 150);
      try {
        const result = await task({
          onUploadProgress: (e) => {
            real.current =
              e.progress ?? (e.total ? e.loaded / e.total : real.current);
          },
        });
        clear();
        progress.set(1);
        setPhase("done");
        settle(DONE_HOLD);
        return result;
      } catch (error) {
        clear();
        setPhase("error");
        settle(ERROR_HOLD);
        throw error;
      }
    },
    [clear, progress, settle],
  );

  return { phase, progress, run };
}

/* ─── Icono por fase (círculo de 28px, igual que SaveStatusText) ─── */
function PhaseIcon({ kind, progress, reduce }) {
  return (
    <span className="relative grid size-7 shrink-0 place-items-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={kind}
          className="absolute inset-0 grid place-items-center"
          initial={{ opacity: 0, scale: reduce ? 1 : 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: reduce ? 1 : 0.6 }}
          transition={{ duration: reduce ? 0 : 0.18 }}
        >
          {kind === "saving" && (
            <span className="grid size-7 place-items-center rounded-full bg-secondary text-primary">
              <svg viewBox="0 0 24 24" className="size-5 -rotate-90">
                <circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  opacity="0.2"
                />
                <motion.circle
                  cx="12"
                  cy="12"
                  r="9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  style={{ pathLength: progress }}
                />
              </svg>
            </span>
          )}

          {kind === "done" && (
            <span className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground">
              <svg viewBox="0 0 24 24" className="size-4" fill="none">
                <motion.path
                  d="M6 12.5l4 4 8-9"
                  stroke="currentColor"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: reduce ? 1 : 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: reduce ? 0 : 0.28, delay: 0.05 }}
                />
              </svg>
            </span>
          )}

          {kind === "error" && (
            <span className="grid size-7 place-items-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="size-3.5" aria-hidden="true" />
            </span>
          )}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ─── SavingBar ──────────────────────────────────────────────────
   dirty         → hay cambios pendientes
   phase         → viene de useSaveProgress
   progress      → MotionValue de useSaveProgress
   actions       → botones (DockButton, etc.), sin `loading`
   missingFields / error / savedLabel → se pasan a SaveStatusText en reposo
   persistent    → si true, la barra no se oculta cuando no hay cambios */
export function SavingBar({
  dirty,
  phase = "idle",
  progress,
  actions,
  missingFields,
  error,
  savedLabel,
  persistent = false,
  className,
}) {
  const reduce = useReducedMotion();
  const spring = useSpring(progress, {
    stiffness: 140,
    damping: 30,
    mass: 0.6,
    restDelta: 0.001,
  });
  const smooth = reduce ? progress : spring;
  const width = useTransform(
    smooth,
    (v) => `${Math.min(Math.max(v, 0), 1) * 100}%`,
  );
  const percent = useTransform(
    smooth,
    (v) => `${Math.round(Math.min(Math.max(v, 0), 1) * 100)}%`,
  );

  const active = phase !== "idle";
  const show = persistent || dirty || active;
  const [mounted, setMounted] = useState(show);
  useEffect(() => {
    if (show) setMounted(true);
  }, [show]);
  if (!mounted) return null;

  const label = {
    saving: "Guardando",
    done: "Guardado",
    error: "No se pudo guardar",
  }[phase];

  return (
    <div
      className={cn(
        "nav-motion doc-motion pointer-events-none sticky z-30 w-full px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-6",
        className,
      )}
    >
      <AnimatePresence onExitComplete={() => setMounted(false)}>
        {show && (
          <motion.div
            aria-busy={phase === "saving"}
            initial={
              reduce ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.98 }
            }
            animate={
              phase === "error" && !reduce
                ? { opacity: 1, y: 0, scale: 1, x: [0, -5, 5, -3, 0] }
                : { opacity: 1, y: 0, scale: 1, x: 0 }
            }
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className={cn(
              "pointer-events-auto relative mx-auto flex w-full min-w-0 max-w-3xl items-center justify-between gap-2 overflow-hidden rounded-xl border bg-card/90 p-2 shadow-lg shadow-black/10 backdrop-blur-xl transition-colors duration-300 dark:shadow-black/40",
              phase === "error"
                ? "border-destructive/50"
                : active
                  ? "border-primary/40"
                  : "border-border",
            )}
          >
            {/* Relleno: el fondo de la barra ES el progreso */}
            {active && (
              <motion.div
                aria-hidden="true"
                style={{ width }}
                className={cn(
                  "pointer-events-none absolute inset-y-0 left-0 transition-colors duration-300 z-9",
                  phase === "error" ? "bg-destructive/15" : "bg-primary/15",
                )}
              >
                {phase === "saving" && (
                  <span className="absolute inset-y-0 right-0 w-px bg-primary/60" />
                )}
              </motion.div>
            )}

            <div className="relative z-10 min-w-0 flex-1 pl-1">
              <AnimatePresence mode="wait" initial={false}>
                {active ? (
                  <motion.div
                    key="active"
                    className="flex items-center gap-2"
                    initial={{ opacity: 0, x: reduce ? 0 : -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduce ? 0 : 0.15 }}
                  >
                    <PhaseIcon kind={phase} progress={smooth} reduce={reduce} />
                    <span className="sr-only" aria-live="polite">
                      {label}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex items-baseline gap-1.5 text-xs font-medium",
                        phase === "error"
                          ? "text-destructive"
                          : "text-muted-foreground",
                      )}
                    >
                      {label}
                      {phase === "saving" && (
                        <motion.span className="tabular-nums opacity-70">
                          {percent}
                        </motion.span>
                      )}
                    </span>
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: reduce ? 0 : 0.15 }}
                    className="z-10"
                  >
                    <SaveStatusText
                      dirty={dirty}
                      missingFields={missingFields}
                      error={error}
                      savedLabel={savedLabel}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {actions ? (
              <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                {actions}
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
