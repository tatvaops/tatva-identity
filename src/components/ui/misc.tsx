import * as React from "react";
import { cn } from "@/lib/utils";

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      className={cn(
        "text-sm leading-5 font-medium text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

/** Hairline divider. Decorative by default; pass `orientation="vertical"` inside flex rows. */
export function Separator({
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<"div"> & { orientation?: "horizontal" | "vertical" }) {
  return (
    <div
      role="none"
      className={cn("shrink-0 bg-border", orientation === "vertical" ? "h-full w-px self-stretch" : "h-px w-full", className)}
      {...props}
    />
  );
}

/** Loading placeholder: calm neutral plate with a slow shimmer (static under reduced motion). */
export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn("skeleton-shimmer rounded-lg bg-[color-mix(in_srgb,var(--foreground)_6%,white)]", className)}
      {...props}
    />
  );
}

export function Progress({
  value,
  className,
  label,
}: {
  value: number;
  className?: string;
  /** Accessible name; when set the bar is exposed as a progressbar. */
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_8%,white)]",
        className,
      )}
      {...(label
        ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(clamped) }
        : {})}
    >
      <div
        className="h-full rounded-full bg-brand transition-[width] duration-300 ease-out motion-reduce:transition-none"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
