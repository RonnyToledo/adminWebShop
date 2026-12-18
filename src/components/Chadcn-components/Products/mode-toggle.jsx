"use client";

import { Zap, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export function ModeToggle({ mode, onChange }) {
  return (
    <div
      role="tablist"
      aria-label="Modo de edición"
      className="inline-flex items-center gap-0.5 rounded-xl border border-border bg-muted p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === "rapido"}
        onClick={() => onChange("rapido")}
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          mode === "rapido"
            ? "bg-background text-foreground shadow-xs"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Zap size={12} aria-hidden="true" />
        Rápido
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "detallado"}
        onClick={() => onChange("detallado")}
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          mode === "detallado"
            ? "bg-background text-foreground shadow-xs"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <SlidersHorizontal size={12} aria-hidden="true" />
        Detallado
      </button>
    </div>
  );
}
