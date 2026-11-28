"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check } from "lucide-react";
import Image from "next/image";

const BUBBLES = [
  { s: 8, t: 22, l: 12, d: 0.2, du: 4.2 },
  { s: 14, t: 50, l: 82, d: 1.0, du: 5.2 },
  { s: 10, t: 32, l: 48, d: 0.5, du: 3.9 },
  { s: 6, t: 62, l: 28, d: 1.6, du: 4.8 },
  { s: 12, t: 18, l: 70, d: 0.3, du: 4.4 },
];

export function AuthShell({ greeting, title, caption, children }) {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-slate-700 to-slate-950 relative overflow-hidden">
      <motion.div
        aria-hidden
        animate={{ y: [0, 20, 0], x: [0, -10, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-slate-900 blur-3xl"
      />
      <motion.div
        aria-hidden
        animate={{ y: [0, -25, 0], x: [0, 15, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute -bottom-32 -right-20 w-96 h-96 rounded-full bg-slate-900 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden bg-card"
      >
        {/* Header */}
        <div className="relative h-56 overflow-hidden bg-gradient-to-br from-slate-950 via-slate-800 to-slate-600">
          <motion.div
            aria-hidden
            animate={{ scale: [1, 1.08, 1], opacity: [0.5, 0.9, 0.5] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -top-20 -right-16 w-64 h-64 rounded-full border-[26px] border-white/[0.06]"
          />
          <motion.div
            aria-hidden
            animate={{ scale: [1, 1.12, 1] }}
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -bottom-24 -left-16 w-60 h-60 rounded-full bg-white/[0.05]"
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
              className="absolute rounded-full bg-white/40"
              style={{
                width: b.s,
                height: b.s,
                top: `${b.t}%`,
                left: `${b.l}%`,
              }}
            />
          ))}

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.7 }}
            className="relative z-10 px-8 pt-8"
          >
            <p className="text-slate-100 text-base sm:text-lg font-light tracking-wide">
              {greeting}
            </p>
            <h1 className="text-white text-4xl sm:text-5xl font-bold italic leading-tight mt-1">
              {title}
            </h1>
            {caption && (
              <p className="text-slate-100 text-xs mt-2 tracking-wide">
                {caption}
              </p>
            )}
          </motion.div>
        </div>

        {/* Hoja que sube sobre el header */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.7 }}
          className="relative -mt-10 rounded-t-[2.5rem] bg-card px-7 sm:px-9 pt-12 pb-7"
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
            className="absolute -top-7 right-8"
          >
            <motion.div
              animate={{ y: [0, -4, 0] }}
              transition={{
                duration: 3.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="w-14 h-14 rounded-full bg-gradient-to-br from-slate-700 to-slate-950 ring-4 ring-card shadow-xl flex items-center justify-center"
            >
              {/* Cambia la ruta si tu logo/icono está en otro lado */}
              <Image
                src="/favicon.ico"
                alt=""
                width={28}
                height={28}
                className="rounded-sm"
              />
            </motion.div>
          </motion.div>

          {children}
        </motion.div>
      </motion.div>
    </div>
  );
}

export function UnderlineField({
  id,
  label,
  icon: Icon,
  valid,
  right,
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
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="w-full bg-transparent pl-7 pr-9 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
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
          className="absolute inset-0 origin-left bg-primary h-[2px] -top-px"
          animate={{ scaleX: focused ? 1 : 0 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

export function OtpInput({ value, onChange, length = 6, disabled }) {
  const [focused, setFocused] = useState(false);
  return (
    <div className="relative">
      {/* Un solo input real: soporta pegar y autocompletar */}
      <input
        value={value}
        onChange={(e) =>
          onChange(e.target.value.replace(/\D/g, "").slice(0, length))
        }
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={length}
        disabled={disabled}
        autoFocus
        aria-label="Código de verificación"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-text"
      />
      <div className="flex gap-2">
        {Array.from({ length }, (_, i) => {
          const active = focused && i === Math.min(value.length, length - 1);
          return (
            <motion.div
              key={i}
              animate={{ scale: active ? 1.08 : 1 }}
              className={`h-14 flex-1 rounded-xl bg-secondary flex items-center justify-center text-xl font-semibold text-foreground border-2 transition-colors ${
                active ? "border-primary" : "border-transparent"
              }`}
            >
              {value[i] ?? ""}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
