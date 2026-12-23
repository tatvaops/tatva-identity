"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ListTree } from "lucide-react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import { entryAnchorId, summarizeEntries, type NavigatorEntry } from "@/lib/domain/journal-ui-draft";
import { cn } from "@/lib/utils";

const RISK_DOT: Record<NavigatorEntry["riskLevel"], string> = {
  low: "border-border-strong bg-white",
  medium: "border-warning bg-warning",
  high: "border-destructive bg-destructive",
};

const RISK_NAME: Record<NavigatorEntry["riskLevel"], string> = {
  low: "low risk",
  medium: "medium risk",
  high: "high risk",
};

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Feature: projects-journal-week-navigator.
 * A table of contents for the weekly timeline: a sticky side list on wide
 * screens and a swipeable rail on phones. Tracks the entry in view and moves
 * focus to the entry it jumps to, so keyboard users land in the right place.
 */
function JournalWeekNavigator({ entries, className }: Readonly<{ entries: NavigatorEntry[]; className?: string }>) {
  const [active, setActive] = useState<string | null>(entries[0]?.id ?? null);
  const rail = useRef<HTMLUListElement>(null);
  const summary = summarizeEntries(entries);
  const ids = entries.map((entry) => entry.id).join("|");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const elements = ids
      .split("|")
      .map((id) => document.getElementById(entryAnchorId(id)))
      .filter((element): element is HTMLElement => Boolean(element));
    if (elements.length === 0) return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records) {
          const id = record.target.id.replace(/^entry-/, "");
          if (record.isIntersecting) visible.set(id, record.boundingClientRect.top);
          else visible.delete(id);
        }
        if (visible.size === 0) return;
        const [topmost] = [...visible.entries()].sort((a, b) => a[1] - b[1])[0];
        setActive(topmost);
        const chip = rail.current?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(topmost)}"]`);
        const container = rail.current;
        if (!chip || !container) return;
        // A sideways rail on phones, a scrolling column on wide screens: centre the chip on whichever axis overflows.
        const overflowsX = container.scrollWidth > container.clientWidth;
        const overflowsY = container.scrollHeight > container.clientHeight;
        if (!overflowsX && !overflowsY) return;
        const chipBox = chip.getBoundingClientRect();
        const railBox = container.getBoundingClientRect();
        container.scrollTo({
          left: overflowsX
            ? container.scrollLeft + chipBox.left - railBox.left - (container.clientWidth - chipBox.width) / 2
            : container.scrollLeft,
          top: overflowsY
            ? container.scrollTop + chipBox.top - railBox.top - (container.clientHeight - chipBox.height) / 2
            : container.scrollTop,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      },
      { rootMargin: "-25% 0px -55% 0px" },
    );
    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [ids]);

  if (entries.length < 2) return null;

  const jump = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(entryAnchorId(id));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
    window.history.replaceState(null, "", `#${entryAnchorId(id)}`);
    setActive(id);
  };

  const weeks =
    summary.firstWeek !== null && summary.lastWeek !== null && summary.firstWeek !== summary.lastWeek
      ? `Weeks ${summary.firstWeek}–${summary.lastWeek}`
      : summary.lastWeek !== null
        ? `Week ${summary.lastWeek}`
        : null;

  return (
    <nav aria-label="Jump to a weekly entry" className={cn("min-w-0 print:hidden", className)}>
      <div className="flex items-baseline justify-between gap-2 lg:block">
        <p className="type-micro inline-flex items-center gap-1.5">
          <ListTree className="size-3.5" aria-hidden />
          In this journal
        </p>
        <p className="type-meta lg:mt-1">
          {[weeks, summary.highRisk > 0 ? `${summary.highRisk} high risk` : null].filter(Boolean).join(" · ")}
        </p>
      </div>
      <ul
        ref={rail}
        className="-mx-3 mt-2 flex snap-x gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] lg:mx-0 lg:mt-3 lg:max-h-[calc(100dvh-9rem)] lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:overflow-x-visible lg:border-l lg:border-border lg:px-0 lg:pb-0"
      >
        {entries.map((entry) => {
          const current = active === entry.id;
          return (
            <li key={entry.id} data-entry={entry.id} className="shrink-0 snap-start lg:shrink">
              <a
                href={`#${entryAnchorId(entry.id)}`}
                onClick={(event) => jump(event, entry.id)}
                aria-current={current ? "location" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm transition-colors duration-[var(--duration-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:-ml-px lg:min-h-9 lg:rounded-none lg:rounded-r-md lg:border-0 lg:border-l-2 lg:py-1.5 lg:pl-3 lg:pr-2",
                  current
                    ? "border-brand/40 bg-secondary text-foreground lg:border-brand lg:bg-secondary/70"
                    : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground lg:border-transparent lg:bg-transparent lg:hover:bg-surface-muted",
                )}
              >
                <span className={cn("size-2 shrink-0 rounded-full border", RISK_DOT[entry.riskLevel])} aria-hidden />
                <span className="shrink-0 font-semibold tabular-nums text-foreground">Wk {entry.weekNumber}</span>
                <span className="hidden min-w-0 truncate lg:inline" aria-hidden>
                  {entry.title}
                </span>
                <span className="sr-only">{`: ${entry.title}, ${RISK_NAME[entry.riskLevel]}`}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The weekly timeline with its navigator beside it. While the feature is
 * switched off, or there is only one entry, the timeline renders alone.
 */
export function JournalTimelineLayout({ entries, children }: Readonly<{ entries: NavigatorEntry[]; children: ReactNode }>) {
  const enabled = useFeature(PROJECT_FLAGS.journalWeekNavigator);
  if (!enabled || entries.length < 2) return <>{children}</>;
  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_14rem] lg:items-start lg:gap-8 lg:space-y-0">
      <JournalWeekNavigator className="lg:sticky lg:top-20 lg:order-2" entries={entries} />
      <div className="min-w-0 lg:order-1">{children}</div>
    </div>
  );
}
