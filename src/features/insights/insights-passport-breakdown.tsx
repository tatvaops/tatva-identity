import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PassportComponent } from "@/lib/domain/passport-strength";
import { describeBreakdown, passportBreakdown } from "@/lib/domain/insights-ui-breakdown";
import { passportItemHref } from "@/lib/domain/passport-links";
import { cn } from "@/lib/utils";

const SEGMENTS = [
  { key: "verified", label: "Verified", swatch: "bg-verify", text: "text-verify" },
  { key: "added", label: "Added, not verified", swatch: "bg-brand", text: "text-brand" },
  { key: "missing", label: "Missing", swatch: "bg-border-strong", text: "text-muted-foreground" },
] as const;

/**
 * Feature: projects-insights-passport-breakdown.
 * Passport items counted by status as one labelled bar plus a legend that
 * carries the numbers, so the chart never relies on colour alone.
 */
export function InsightsPassportBreakdown({ components }: Readonly<{ components: PassportComponent[] }>) {
  const breakdown = passportBreakdown(components);
  if (breakdown.total === 0) return null;
  const description = describeBreakdown(breakdown);
  const next = breakdown.nextStep;

  return (
    <figure className="mt-4 rounded-md border border-border bg-surface-muted/50 p-3 sm:mt-5 sm:p-3.5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-foreground">Items by status</span>
        <span className="type-meta tabular-nums">
          {breakdown.total} {breakdown.total === 1 ? "item" : "items"}
        </span>
      </figcaption>
      <div
        role="img"
        aria-label={description}
        className="mt-2.5 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-white"
      >
        {SEGMENTS.map((segment) => {
          const count = breakdown[segment.key];
          if (count === 0) return null;
          return (
            <span
              key={segment.key}
              className={cn("h-full first:rounded-l-full last:rounded-r-full", segment.swatch)}
              style={{ width: `${(count / breakdown.total) * 100}%` }}
            />
          );
        })}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2" aria-label="Counts by status">
        {SEGMENTS.map((segment) => (
          <div key={segment.key} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs leading-5 text-muted-foreground">
              <span className={cn("size-2 shrink-0 rounded-full", segment.swatch)} aria-hidden />
              <span className="truncate">{segment.label}</span>
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums text-foreground">
              {breakdown[segment.key]}
            </dd>
          </div>
        ))}
      </dl>
      {next ? (
        <Link
          href={passportItemHref({ id: next.id })}
          className="group mt-3 flex min-h-11 items-center justify-between gap-3 rounded-md border border-border bg-white px-3 py-2 text-sm transition-colors duration-[var(--duration-fast)] hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0">
            <span className="block text-xs text-muted-foreground">Next to add</span>
            <span className="block truncate font-medium text-foreground">{next.label}</span>
          </span>
          <ArrowRight
            className="size-4 shrink-0 text-brand transition-transform duration-[var(--duration-fast)] motion-safe:group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      ) : (
        <p className="mt-3 text-sm text-text-secondary">Every passport item is on record.</p>
      )}
    </figure>
  );
}
