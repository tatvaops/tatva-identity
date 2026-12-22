import Link from "next/link";
import { ArrowRight, Check, ChevronDown, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isFeatureEnabled } from "@/lib/features/flags";
import { profileCompleteness, type CompletenessInput } from "@/lib/domain/profile-completeness";
import { cn } from "@/lib/utils";

const RADIUS = 22;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function MeterRing({ percent }: { percent: number }) {
  const offset = CIRCUMFERENCE * (1 - percent / 100);
  return (
    <div className="relative grid size-16 shrink-0 place-items-center" aria-hidden>
      <svg viewBox="0 0 56 56" className="absolute inset-0 size-full -rotate-90">
        <circle cx="28" cy="28" r={RADIUS} fill="none" strokeWidth="5" className="stroke-secondary" />
        <circle
          cx="28"
          cy="28"
          r={RADIUS}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          className={cn("transition-[stroke-dashoffset] duration-700 ease-out", percent === 100 ? "stroke-verify" : "stroke-brand")}
        />
      </svg>
      <span className="text-sm font-semibold tabular-nums text-foreground">{percent}%</span>
    </div>
  );
}

/**
 * Feature: profile-completeness-meter. Owner-only.
 * A checklist of real profile fields and counts with the next best step linked to the
 * exact editor section. The percentage is "items filled / items listed", never a hidden score.
 */
export async function ProfileCompletenessMeter({
  isOwner,
  className,
  ...input
}: CompletenessInput & { isOwner: boolean; className?: string }) {
  if (!isOwner || !(await isFeatureEnabled("profile-completeness-meter"))) return null;
  const result = profileCompleteness(input);
  const complete = result.next === null;

  return (
    <section
      aria-labelledby="profile-checklist-title"
      className={cn("rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:p-4", className)}
    >
      <div className="flex items-start gap-3.5 sm:gap-4">
        <MeterRing percent={result.percent} />
        <div className="min-w-0 flex-1">
          <p className="type-micro flex items-center gap-1.5">
            <LockKeyhole className="size-3" aria-hidden />
            Only you see this
          </p>
          <h2 id="profile-checklist-title" className="type-section mt-1">
            {complete ? "Your profile checklist is complete" : "Profile checklist"}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">
              {result.done} of {result.total}
            </span>{" "}
            items filled. Each item is a real field on your profile, not a score.
          </p>
        </div>
      </div>

      {result.next ? (
        <div className="mt-3.5 flex flex-col gap-3 rounded-xl border border-brand/15 bg-secondary/55 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-3.5">
          <div className="min-w-0">
            <p className="type-micro text-brand">Next best step</p>
            <p className="type-card mt-1">{result.next.label}</p>
            <p className="mt-0.5 text-sm leading-6 text-text-secondary">{result.next.why}</p>
          </div>
          <Button asChild className="h-11 shrink-0 gap-1.5 sm:h-9">
            <Link href={result.next.href}>
              {result.next.cta}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      ) : null}

      <details className="group mt-3 border-t border-border pt-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-md text-sm font-medium text-text-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span>{complete ? "Review all items" : `See all ${result.total} items (${result.remaining.length} to go)`}</span>
          <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
        </summary>
        <ul className="grid gap-x-4 pb-1 sm:grid-cols-2">
          {result.items.map((item) => (
            <li key={item.id} className="min-w-0">
              {item.done ? (
                <span className="flex min-h-11 items-center gap-2.5 text-sm text-muted-foreground">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-verify text-white">
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                  <span className="min-w-0 truncate">{item.label}</span>
                  <span className="sr-only">(filled)</span>
                </span>
              ) : (
                <Link
                  href={item.href}
                  className="group/item flex min-h-11 items-center gap-2.5 rounded-md text-sm font-medium text-foreground hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="size-5 shrink-0 rounded-full border-2 border-dashed border-border-strong" aria-hidden />
                  <span className="min-w-0 truncate">{item.label}</span>
                  <span className="sr-only">(not filled yet, opens the editor)</span>
                  <ArrowRight
                    className="ml-auto size-3.5 shrink-0 opacity-0 transition-opacity group-hover/item:opacity-100 group-focus-visible/item:opacity-100"
                    aria-hidden
                  />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
