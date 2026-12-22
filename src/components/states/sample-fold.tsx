import type { ReactNode } from "react";
import { ChevronDown, Layers } from "lucide-react";
import type { CountNoun } from "@/lib/domain/count-line";
import { SAMPLE_FOLD_FEATURE, sampleFoldDetail } from "@/lib/domain/sample-records";
import { cn } from "@/lib/utils";

export { SAMPLE_FOLD_FEATURE };

/**
 * A calm, collapsed band that holds machine-made sample listings (see
 * src/lib/domain/sample-records.ts), so live and curated records lead the list:
 *
 *   [≡] Sample listings · 30 fictional jobs that show how IDENTITI works   Show ⌄
 *
 * It expands in place. Built on native <details>/<summary>: works without
 * JavaScript, in server and client components, and is keyboard and screen-reader
 * correct out of the box (Enter or Space toggles; the expanded state is announced).
 *
 * It does not check its switch. Callers do, with SAMPLE_FOLD_FEATURE
 * ("discovery-sample-fold"): when it is off they render the rows inline as before.
 *
 *   const { primary, samples } = partitionSamples(jobs, { enabled: await isFeatureEnabled(SAMPLE_FOLD_FEATURE) });
 *   …primary rows…
 *   <SampleFold count={samples.length} noun="job" defaultOpen={primary.length === 0}>…sample rows…</SampleFold>
 *
 * Renders nothing when there are no samples.
 */
export function SampleFold({
  count,
  noun,
  children,
  defaultOpen = false,
  title = "Sample listings",
  className,
  contentClassName,
}: Readonly<{
  /** How many sample rows are inside (real rows, counted by the caller). */
  count: number;
  /** "job" or "jobs"; `{ one, other }` for irregular nouns. */
  noun: CountNoun;
  children: ReactNode;
  /** Open on first render, for example when the main list is empty. */
  defaultOpen?: boolean;
  /** Band title. "Sample posts" reads better on the feed. */
  title?: string;
  className?: string;
  /** Classes for the expanded area that holds the rows. */
  contentClassName?: string;
}>) {
  if (!Number.isFinite(count) || count <= 0) return null;
  return (
    <details
      open={defaultOpen || undefined}
      className={cn("group min-w-0 rounded-xl border border-dashed border-border-strong bg-white/70", className)}
    >
      <summary
        className={cn(
          "flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-3.5 py-2.5 select-none sm:min-h-12 sm:px-4",
          "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,transparent)] motion-reduce:transition-none",
          "group-open:rounded-b-none [&::-webkit-details-marker]:hidden",
        )}
      >
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-muted text-muted-foreground"
        >
          <Layers className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-foreground sm:inline">{title}</span>
          <span aria-hidden className="mx-1.5 hidden text-muted-foreground sm:inline">
            ·
          </span>
          <span className="block text-[13px] leading-5 text-muted-foreground sm:inline">
            {sampleFoldDetail(count, noun)}
          </span>
        </span>
        <span aria-hidden className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand">
          <span className="group-open:hidden">Show</span>
          <span className="hidden group-open:inline">Hide</span>
          <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
        </span>
      </summary>
      <div className={cn("border-t border-dashed border-border-strong p-3 sm:p-4", contentClassName)}>{children}</div>
    </details>
  );
}
