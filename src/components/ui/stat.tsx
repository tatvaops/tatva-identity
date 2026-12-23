import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Stat: label / value / hint block for KPI rows. Values use tabular figures so
 * columns of numbers align. Pair with StatGroup for a hairline-divided strip.
 */
export function Stat({
  label,
  value,
  hint,
  icon,
  className,
}: Readonly<{
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  className?: string;
}>) {
  return (
    <div className={cn("min-w-0 bg-white px-4 py-3.5 sm:px-5 sm:py-4", className)}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
        {icon}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-1.5 text-2xl leading-none font-semibold tracking-[-0.03em] text-foreground tabular-nums">{value}</p>
      {hint ? <p className="mt-1.5 text-xs leading-4 text-pretty text-muted-foreground tabular-nums">{hint}</p> : null}
    </div>
  );
}

/** Hairline grid of Stats: 1px gaps over the border colour read as crisp dividers. */
export function StatGroup({
  children,
  className,
  "aria-label": ariaLabel,
}: Readonly<{ children: ReactNode; className?: string; "aria-label"?: string }>) {
  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-[0_1px_2px_rgb(15_23_42/0.04)] sm:grid-cols-4",
        className,
      )}
    >
      {children}
    </section>
  );
}
