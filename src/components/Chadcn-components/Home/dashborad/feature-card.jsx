"use client";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import Image from "next/image";

export function FeatureCard({
  title,
  description,
  actionLabel,
  actionHref,
  icon,
  image,
  variant = "default",
  badge,
  completed,
  className,
}) {
  return (
    <Card
      className={cn(
        "group relative gap-0 overflow-hidden rounded-xl border-border p-0 shadow-none transition-colors duration-200 hover:border-primary/30",
        variant === "highlight" && "border-primary/30 bg-primary/5",
        variant === "success" && "border-success/30",
        className,
      )}
    >
      {completed && (
        <span
          className="absolute right-3 top-3 z-10"
          role="img"
          aria-label="Completado"
        >
          <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
        </span>
      )}

      {image && (
        <div className="relative h-32 w-full overflow-hidden bg-secondary">
          <Image
            src={image}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, 100vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        </div>
      )}

      <div className="p-5">
        {(icon || badge) && (
          <div className="mb-4 flex items-start justify-between gap-3">
            {icon ? (
              <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-primary">
                {icon}
              </div>
            ) : (
              <span />
            )}
            {badge && (
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                {badge}
              </span>
            )}
          </div>
        )}

        <h3 className="text-base font-semibold tracking-[-0.01em] text-foreground">
          {title}
        </h3>
        {description && (
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}

        {actionLabel && actionHref && (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="group/btn mt-4 h-auto p-0 text-primary hover:bg-transparent hover:text-primary/80"
          >
            <Link href={actionHref}>
              {actionLabel}
              <ArrowRight
                className="ml-1 size-4 transition-transform group-hover/btn:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </Link>
          </Button>
        )}
      </div>
    </Card>
  );
}
