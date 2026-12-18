"use client";

import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle2, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

export function OnboardingProgress({ steps, className }) {
  const completedCount = steps.filter((s) => s.completed).length;
  const progress = steps.length ? (completedCount / steps.length) * 100 : 0;
  const allDone = steps.length > 0 && completedCount === steps.length;

  return (
    <Card
      className={cn("gap-0 rounded-xl border-border p-5 shadow-none", className)}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            {allDone ? "Tienda lista" : "Configura tu tienda"}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {allDone
              ? "Completaste todos los pasos."
              : `${completedCount} de ${steps.length} pasos completados`}
          </p>
        </div>
        <span className="text-xl font-semibold tabular-nums tracking-[-0.01em] text-primary">
          {Math.round(progress)}%
        </span>
      </div>

      <Progress
        value={progress}
        aria-label={`Progreso de configuración de la tienda: ${completedCount} de ${steps.length} pasos`}
        className="mt-4 h-1.5"
      />

      <ul className="mt-3 divide-y divide-border">
        {steps.map((step) => {
          const label = (
            <>
              {step.completed ? (
                <CheckCircle2
                  className="size-4 shrink-0 text-success"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="size-4 shrink-0 text-muted-foreground/60"
                  aria-hidden="true"
                />
              )}
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-sm",
                  step.completed
                    ? "text-muted-foreground line-through decoration-muted-foreground/40"
                    : "text-foreground",
                )}
              >
                {step.title}
              </span>
              {step.href && !step.completed && (
                <span
                  aria-hidden="true"
                  className="text-xs text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none"
                >
                  →
                </span>
              )}
            </>
          );

          return (
            <li key={step.id}>
              {step.href ? (
                <Link
                  href={step.href}
                  className="group flex min-h-11 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {label}
                </Link>
              ) : (
                <div className="flex min-h-11 items-center gap-2.5">
                  {label}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
