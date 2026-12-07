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
    <div className="min-h-svh w-full flex items-center justify-center px-4 py-8 sm:p-8 bg-gradient-to-br from-slate-950 via-slate-700 to-slate-950 relative overflow-x-hidden">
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
        className="relative w-full max-w-md rounded-[1.75rem] shadow-2xl overflow-hidden bg-card"
      >
        {/* Header */}
        <div className="relative h-40 sm:h-48 overflow-hidden bg-gradient-to-br from-slate-950 via-slate-800 to-slate-600">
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
            className="relative z-10 px-6 pt-6 sm:px-8 sm:pt-7"
          >
            <p className="text-slate-100 text-base sm:text-lg font-light tracking-wide">
              {greeting}
            </p>
            <h1 className="text-white text-3xl sm:text-4xl font-bold italic leading-tight mt-1 text-balance">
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
          className="relative -mt-8 rounded-t-[2rem] bg-card px-6 sm:px-8 pt-11 pb-7"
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
          className="w-full bg-transparent pl-7 pr-9 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none"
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
