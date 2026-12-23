"use client";

/**
 * Feature: messaging-inbox-filter
 * Search conversations by name or last message, filter by Unread or thread kind
 * (chips carry real counts), "/" focuses the search, Esc clears it.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import type { InboxFacet, InboxFilter } from "@/lib/domain/messaging-ui-inbox";
import { cn } from "@/lib/utils";

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function InboxFilterBar({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  facets,
  shown,
  total,
  action,
}: Readonly<{
  query: string;
  onQueryChange: (value: string) => void;
  filter: InboxFilter;
  onFilterChange: (value: InboxFilter) => void;
  facets: InboxFacet[];
  shown: number;
  total: number;
  action?: ReactNode;
}>) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      const el = input.current;
      // Skip when the list pane is hidden (phone thread view).
      if (!el || el.offsetParent === null) return;
      event.preventDefault();
      el.focus();
      el.select();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const active = query.trim().length > 0 || filter !== "all";

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1" role="search" aria-label="Conversations">
          <label className="sr-only" htmlFor="inbox-search">
            Search conversations
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            ref={input}
            id="inbox-search"
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              if (query) {
                e.preventDefault();
                onQueryChange("");
              } else {
                e.currentTarget.blur();
              }
            }}
            placeholder="Search conversations"
            autoComplete="off"
            aria-keyshortcuts="/"
            className="h-11 w-full rounded-full border border-input bg-surface-muted pl-9 pr-16 text-[15px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                input.current?.focus();
              }}
              className="hit-area absolute right-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-white hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Clear search"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : (
            <kbd
              className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-white px-1.5 text-[11px] font-semibold leading-5 text-muted-foreground [@media(pointer:fine)]:inline"
              aria-hidden
            >
              /
            </kbd>
          )}
        </div>
        {action}
      </div>

      {/* Phones scroll the chips sideways; the narrow list pane of the lg two-pane layout wraps them so every filter shows. */}
      <div
        className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
        role="group"
        aria-label="Filter conversations"
      >
        {facets.map((facet) => {
          const selected = facet.filter === filter;
          const highlight = facet.filter === "unread" && facet.count > 0;
          return (
            <button
              key={facet.filter}
              type="button"
              aria-pressed={selected}
              onClick={() => onFilterChange(selected && facet.filter !== "all" ? "all" : facet.filter)}
              className={cn(
                "pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 hit-area",
                selected
                  ? "border-foreground bg-foreground text-primary-foreground"
                  : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
              )}
            >
              {facet.label}
              <span
                className={cn(
                  "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums",
                  selected ? "bg-white/20 text-white" : highlight ? "bg-brand text-primary-foreground" : "bg-surface-muted text-muted-foreground",
                )}
              >
                {facet.count}
              </span>
            </button>
          );
        })}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {active ? `Showing ${shown} of ${total} conversations` : ""}
      </p>
    </div>
  );
}

export function InboxNoMatches({ onClear }: Readonly<{ onClear: () => void }>) {
  return (
    <div className="px-4 py-8 text-center">
      <p className="text-sm font-medium text-foreground">No conversations match</p>
      <p className="mt-1 text-sm text-muted-foreground">Try another name or clear the filters.</p>
      <button
        type="button"
        onClick={onClear}
        className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-9"
      >
        Clear search and filters
      </button>
    </div>
  );
}
