"use client";

import { useId, useState } from "react";
import { ChevronDown, CircleCheck, Circle } from "lucide-react";
import { cn } from "@/lib/utils";
import { postingFieldId, readinessSummary, type ReadinessCheck } from "@/lib/domain/posting-ui-readiness";

function focusField(field: string) {
  const element = document.getElementById(postingFieldId(field));
  if (!element) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  element.focus({ preventScroll: true });
}

/**
 * posting-guided-publish: an honest completeness checklist for the listing.
 * Each row jumps to its field. It counts filled fields; it does not score
 * quality or predict applications.
 */
export function PostingReadiness({
  checks,
  noun,
  className,
}: Readonly<{
  checks: ReadinessCheck[];
  noun: "job" | "gig";
  className?: string;
}>) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const summary = readinessSummary(checks);
  const complete = summary.done === summary.total;

  return (
    <section aria-labelledby={`${listId}-heading`} className={cn("rounded-lg border border-border bg-white p-3.5 sm:p-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${listId}-heading`} className="type-micro">
            Listing readiness
          </h2>
          <p className="mt-1 text-sm text-foreground">
            <span className="font-semibold tabular-nums">
              {summary.done} of {summary.total}
            </span>{" "}
            <span className="text-text-secondary">{complete ? "details added" : "details added so far"}</span>
          </p>
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((value) => !value)}
          className="-mr-2 -mt-1 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-brand outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
        >
          {expanded ? "Hide" : "Show"} checklist
          <ChevronDown className={cn("size-4 motion-safe:transition-transform", expanded && "rotate-180")} aria-hidden />
        </button>
      </div>

      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-muted"
        role="progressbar"
        aria-label="Listing details added"
        aria-valuemin={0}
        aria-valuemax={summary.total}
        aria-valuenow={summary.done}
        aria-valuetext={`${summary.done} of ${summary.total} details added`}
      >
        <div
          className={cn(
            "h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-[var(--ease-out)]",
            complete ? "bg-verify" : "bg-brand",
          )}
          style={{ width: `${summary.percent}%` }}
        />
      </div>

      <ul id={listId} className={cn("mt-3 space-y-0.5", expanded ? "block" : "hidden", "lg:block")}>
        {checks.map((check) => (
          <li key={check.field}>
            <button
              type="button"
              onClick={() => focusField(check.field)}
              className="group flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring lg:min-h-9"
            >
              {check.done ? (
                <CircleCheck className="size-4 shrink-0 text-verify" aria-hidden />
              ) : (
                <Circle className="size-4 shrink-0 text-border-strong" aria-hidden />
              )}
              <span className={cn("min-w-0 flex-1", check.done ? "text-text-secondary" : "text-foreground")}>
                {check.label}
                <span className="sr-only">{check.done ? ", added" : ", not added yet"}</span>
              </span>
              {check.required && !check.done ? (
                <span className="shrink-0 text-[11px] font-medium text-destructive">Required</span>
              ) : !check.done ? (
                <span className="shrink-0 text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  Add
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>

      <p className="mt-3 hidden border-t border-border pt-3 text-xs leading-5 text-muted-foreground sm:block">
        Press{" "}
        <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-sans text-[11px] text-foreground">Ctrl</kbd>{" "}
        or <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-sans text-[11px] text-foreground">⌘</kbd>{" "}
        + <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-sans text-[11px] text-foreground">Enter</kbd>{" "}
        to publish this {noun}.
      </p>
    </section>
  );
}
