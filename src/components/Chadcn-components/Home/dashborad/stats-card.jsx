"use client";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";

export function StatsCard({
  title,
  value,
  change,
  changeLabel,
  icon,
  className,
}) {
  const isPositive = typeof change === "number" && change > 0;
  const isNegative = typeof change === "number" && change < 0;
  const hasChange = change !== undefined && change !== null;

  return (
    <Card
      className={cn(
        "gap-0 rounded-xl border-border p-5 shadow-none transition-colors duration-200 hover:border-primary/30",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            {title}
          </p>
          <p
            className="mt-1 wrap-break-word text-2xl font-semibold tabular-nums leading-tight tracking-[-0.01em] text-foreground"
            title={String(value)}
          >
            {value}
          </p>
          {hasChange && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {isPositive && (
                <TrendingUp
                  className="size-3 text-success"
                  aria-hidden="true"
                />
              )}
              {isNegative && (
                <TrendingDown
                  className="size-3 text-destructive"
                  aria-hidden="true"
                />
              )}
              <span
                className={cn(
                  "text-xs font-medium tabular-nums",
                  isPositive && "text-success",
                  isNegative && "text-destructive",
                  !isPositive && !isNegative && "text-muted-foreground",
                )}
              >
                {isPositive && "+"}
                {change}%
              </span>
              {changeLabel && (
                <span className="text-xs text-muted-foreground">
                  {changeLabel}
                </span>
              )}
            </div>
          )}
        </div>
        {icon && (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}
