"use client";
import { useState } from "react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { Check } from "lucide-react";
import Image from "next/image";
import PlatformReviewCarousel from "./PlatformReviewCarousel";

const BUBBLES = [
  { s: 8, t: 22, l: 12, d: 0.2, du: 4.2 },
  { s: 14, t: 50, l: 82, d: 1.0, du: 5.2 },
  { s: 10, t: 32, l: 48, d: 0.5, du: 3.9 },
  { s: 6, t: 62, l: 28, d: 1.6, du: 4.8 },
  { s: 12, t: 18, l: 70, d: 0.3, du: 4.4 },
];

export function AuthShell({
  greeting,
  title,
  caption,
  children,
  showTestimonials = false,
}) {
  return (
    <MotionConfig reducedMotion="user">
      {/* isolate: crea un stacking context para que la capa -z-10 quede
          detrás del contenido pero encima del fondo degradado */}
      <div className="relative isolate flex min-h-dvh w-full items-center justify-evenly gap-10 bg-linear-to-br from-slate-950 via-slate-700 to-slate-950 px-4 py-4 sm:p-6">
        {/* Capa decorativa: recorta su propio overflow (sin scroll fantasma)
            y queda detrás del carrusel y del card */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        >
          <motion.div
            animate={{ y: [0, 20, 0], x: [0, -10, 0] }}
            transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-slate-900 blur-3xl"
          />
          <motion.div
            animate={{ y: [0, -25, 0], x: [0, 15, 0] }}
            transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-slate-900 blur-3xl"
          />
        </div>

        {showTestimonials && <PlatformReviewCarousel />}

        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md shrink-0 overflow-hidden rounded-[1.75rem] bg-card shadow-2xl lg:w-md"
        >
          {/* Header: la altura la define el contenido (no h-* fijo) */}
          <div className="relative overflow-hidden bg-linear-to-br from-slate-950 via-slate-800 to-slate-600">
            <motion.div
              aria-hidden
              animate={{ scale: [1, 1.08, 1], opacity: [0.5, 0.9, 0.5] }}
              transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -top-20 -right-16 h-64 w-64 rounded-full border-26 border-white/6"
            />
            <motion.div
              aria-hidden
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -bottom-24 -left-16 h-60 w-60 rounded-full bg-white/5"
            />

            {BUBBLES.map((b, i) => (
              <motion.span
                key={i}
                aria-hidden
                animate={{ y: [-6, 6, -6], opacity: [0.25, 0.55, 0.25] }}
                transition={{
                  duration: b.du,
                  delay: b.d,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className={`absolute rounded-full bg-white/40 ${
                  i > 2 ? "hidden sm:block" : ""
                }`}
                style={{
                  width: b.s,
                  height: b.s,
                  top: `${b.t}%`,
                  left: `${b.l}%`,
                }}
              />
            ))}

            {/* pb-12 reserva el solape de la hoja (-mt-8) + 16px de aire,
                así el caption nunca queda tapado */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="relative z-10 px-6 pb-12 pt-5 sm:px-8 sm:pt-6"
            >
              <p className="text-sm font-light tracking-wide text-slate-100 sm:text-base">
                {greeting}
              </p>
              <h1 className="mt-0.5 text-balance text-2xl font-bold italic leading-tight text-white sm:text-3xl">
                {title}
              </h1>
              {caption && (
                <p className="mt-2 text-xs tracking-wide text-slate-100">
                  {caption}
                </p>
              )}
            </motion.div>
          </div>

          {/* Hoja que sube sobre el header */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="relative -mt-8 rounded-t-4xl bg-card px-6 pb-5 pt-8 sm:px-8"
          >
            {/* Favicon flotante */}
            <motion.div
              initial={{ scale: 0, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{
                delay: 0.6,
                type: "spring",
                stiffness: 260,
                damping: 18,
              }}
              className="absolute -top-7 right-7"
            >
              <motion.div
                animate={{ y: [0, -4, 0] }}
                transition={{
                  duration: 3.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-linear-to-br from-slate-700 to-slate-950 shadow-xl ring-4 ring-card"
              >
                <Image
                  src="/favicon.ico"
                  alt=""
                  width={28}
                  height={28}
                  priority
                  className="rounded-sm"
                />
              </motion.div>
            </motion.div>

            {children}
          </motion.div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}

export function UnderlineField({
  id,
  label,
  icon: Icon,
  valid,
  right,
  onFocus,
  onBlur,
  ...props
}) {
  const [focused, setFocused] = useState(false);
  return (
    <div className="space-y-1">
      <label
        htmlFor={id}
        className={`block text-xs font-medium transition-colors duration-200 ${
          focused ? "text-primary" : "text-muted-foreground"
        }`}
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <Icon
          size={16}
          className={`absolute left-0 transition-colors ${
            focused ? "text-primary" : "text-muted-foreground/60"
          }`}
        />
        <input
          id={id}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className="w-full bg-transparent py-2 pl-7 pr-9 text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
        <div className="absolute right-0 flex items-center">
          {right ?? (
            <AnimatePresence>
              {valid && (
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  className="text-primary"
                >
                  <Check size={16} />
                </motion.span>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>
      <div className="relative h-px bg-border">
        <motion.span
          className="absolute inset-0 -top-px h-0.5 origin-left bg-primary"
          animate={{ scaleX: focused ? 1 : 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}
