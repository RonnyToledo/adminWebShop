"use client";

import React from "react";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function SectionCard({
  title,
  description,
  icon: Icon,
  summary,
  defaultOpen = false,
  forceOpen,
  badge,
  children,
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = forceOpen ?? internalOpen;
  const contentId = useId();

  return (
    <div className="rounded-xl border border-border bg-card shadow-none">
      <button
        type="button"
        onClick={() => setInternalOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-5"
      >
        <div
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
            open
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-foreground",
          )}
        >
          <Icon size={15} aria-hidden="true" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm sm:text-[15px] font-semibold text-foreground leading-tight">
              {title}
            </h3>
            {badge && (
              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-primary/10 text-primary tabular-nums">
                {badge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            {summary ? (
              <span className="text-xs text-muted-foreground truncate">
                {summary}
              </span>
            ) : description ? (
              <span className="text-xs text-muted-foreground truncate">
                {description}
              </span>
            ) : null}
          </div>
        </div>

        <ChevronDown
          size={16}
          aria-hidden="true"
          className={cn(
            "text-muted-foreground shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>

      <div
        id={contentId}
        hidden={!open}
        className="rounded-b-xl border-t border-border bg-background/40 px-4 py-4 sm:px-5 sm:py-5"
      >
        {children}
      </div>
    </div>
  );
}
