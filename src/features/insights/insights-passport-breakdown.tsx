import type { PassportComponent } from "@/lib/domain/passport-strength";
import { describeBreakdown, passportBreakdown } from "@/lib/domain/insights-ui-breakdown";
import { cn } from "@/lib/utils";

const SEGMENTS = [
  { key: "verified", label: "Verified", swatch: "bg-verify", text: "text-verify" },
  { key: "added", label: "Not verified", swatch: "bg-brand", text: "text-brand" },
  { key: "missing", label: "Missing", swatch: "bg-border-strong", text: "text-muted-foreground" },
] as const;

/**
 * Feature: projects-insights-passport-breakdown.
 * The passport sections that count, by status, as one labelled bar plus a legend that
 * carries the numbers, so the chart never relies on colour alone. It sits under the
 * progress card and uses the same sections, so the totals agree; the next step and its
 * action are the card's, not repeated here.
 */
export function InsightsPassportBreakdown({ components }: Readonly<{ components: PassportComponent[] }>) {
  const breakdown = passportBreakdown(components);
  if (breakdown.total === 0) return null;
  const description = describeBreakdown(breakdown);

  return (
    <figure className="mt-4 rounded-md border border-border bg-surface-muted/50 p-3 sm:mt-5 sm:p-3.5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-foreground">Sections by status</span>
        <span className="type-meta tabular-nums">
          {breakdown.total} {breakdown.total === 1 ? "section" : "sections"}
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
            <dt className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", segment.swatch)} aria-hidden />
              {/* Wraps rather than truncates: the label carries what the colour alone cannot. */}
              <span className="min-w-0">{segment.label}</span>
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tracking-tight tabular-nums text-foreground">
              {breakdown[segment.key]}
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
