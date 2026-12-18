"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Coffee } from "lucide-react";

const MESSAGES = [
  "Cargando tu catálogo...",
  "Preparando productos...",
  "Sincronizando inventario...",
  "Organizando categorías...",
  "Finalizando configuración...",
];

export default function Loading() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(
      () => setIndex((i) => (i + 1) % MESSAGES.length),
      2000,
    );
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-10 text-center">
        {/* Spinner doble anillo */}
        <div className="relative flex h-24 w-24 items-center justify-center">
          <motion.span
            animate={{ rotate: 360 }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "linear" }}
            className="absolute inset-0 block rounded-full border-2 border-border border-t-primary"
          />
          <motion.span
            animate={{ rotate: -360 }}
            transition={{ duration: 1.9, repeat: Infinity, ease: "linear" }}
            className="absolute inset-4 block rounded-full border-2 border-border border-b-primary/60"
          />
          <div className="z-10 flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-sm">
            <Coffee size={18} className="text-primary-foreground" />
          </div>
        </div>

        {/* Texto */}
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
            Un momento
          </p>
          <h1
            key={index}
            aria-live="polite"
            className="text-2xl font-normal italic text-foreground"
          >
            {MESSAGES[index]}
          </h1>
          <p className="text-sm text-muted-foreground">
            Por favor, espera mientras preparamos todo para ti
          </p>
        </div>

        {/* Barra indeterminada (sin porcentaje falso) */}
        <div className="h-0.5 w-48 overflow-hidden rounded-full bg-border">
          <motion.div
            animate={{ x: ["-100%", "200%"] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            className="h-full w-1/3 rounded-full bg-primary"
          />
        </div>
      </div>
    </div>
  );
}
