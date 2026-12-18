"use client";

import { Card } from "@/components/ui/card";
import { ArrowRight, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

export function QuickActionCard({
  title,
  actionLabel,
  actionHref,
  external,
  icon,
  className,
}) {
  const card = (
    <Card
      className={cn(
        "group gap-0 rounded-xl border-border p-3.5 shadow-none transition-colors duration-200",
        actionHref && "hover:border-primary/30 hover:bg-secondary/50",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        {icon && (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-medium text-foreground">
            {title}
          </h4>
          {actionHref && external && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {actionHref}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actionLabel && (
            <span className="hidden text-xs text-primary opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 sm:inline">
              {actionLabel}
            </span>
          )}
          {actionHref &&
            (external ? (
              <ExternalLink
                className="size-4 text-muted-foreground transition-colors group-hover:text-primary"
                aria-hidden="true"
              />
            ) : (
              <ArrowRight
                className="size-4 text-muted-foreground transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none"
                aria-hidden="true"
              />
            ))}
        </div>
      </div>
    </Card>
  );

  if (!actionHref) return card;

  const linkClass =
    "block cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
  return external ? (
    <a
      href={actionHref}
      target="_blank"
      rel="noopener noreferrer"
      className={linkClass}
    >
      {card}
    </a>
  ) : (
    <Link href={actionHref} className={linkClass}>
      {card}
    </Link>
  );
}
