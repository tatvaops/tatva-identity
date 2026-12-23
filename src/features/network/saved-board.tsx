"use client";

/**
 * Feature: messaging-saved-board
 * Every saved item in one list, newest first: type filter chips with real
 * counts, search, when each item was saved, and Remove with Undo.
 */
import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookmarkMinus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { toggleSavedItem } from "@/lib/actions/growth";
import {
  SAVED_KIND_LABEL,
  filterSaved,
  savedFacets,
  sortSavedNewest,
  type SavedKind,
  type SavedRow,
} from "@/lib/domain/network-ui-list";
import { postedAgo } from "@/lib/domain/posted-ago";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { cn } from "@/lib/utils";

export type SavedBoardRow = SavedRow & { node: ReactNode };

// The app's own relative time: "Saved just now", "Saved 10 minutes ago", never "about".
function savedAgo(iso: string) {
  const ago = postedAgo(iso);
  return ago ? `Saved ${ago.charAt(0).toLowerCase()}${ago.slice(1)}` : null;
}

export function SavedBoard({ rows }: Readonly<{ rows: SavedBoardRow[] }>) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const hydrated = useHydrated();
  const [kind, setKind] = useState<SavedKind | "all">("all");
  const [query, setQuery] = useState("");
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [, start] = useTransition();
  const searchId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Row whose Remove button takes focus after the removed row leaves ("" = no rows left in view).
  const focusAfter = useRef<string | null>(null);

  const live = useMemo(() => sortSavedNewest(rows.filter((row) => !hidden.has(rowKey(row)))), [rows, hidden]);
  const facets = useMemo(() => savedFacets(live), [live]);
  // A filter whose last item was removed falls back to everything.
  const activeKind = kind !== "all" && !facets.some((f) => f.kind === kind) ? "all" : kind;
  const shown = useMemo(() => filterSaved(live, { kind: activeKind, query }), [live, activeKind, query]);

  function setRowHidden(row: SavedBoardRow, value: boolean) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (value) next.add(rowKey(row));
      else next.delete(rowKey(row));
      return next;
    });
  }

  function restore(row: SavedBoardRow) {
    start(async () => {
      const result = await toggleSavedItem(row.kind, row.id, false);
      if (!result.ok) {
        toast.error(`Could not save ${row.name} again`, { description: result.error });
        return;
      }
      setRowHidden(row, false);
      toast.success(`${row.name} is back in Saved`);
      router.refresh();
    });
  }

  function remove(row: SavedBoardRow) {
    const at = shown.findIndex((item) => rowKey(item) === rowKey(row));
    const neighbour = shown[at + 1] ?? shown[at - 1];
    focusAfter.current = neighbour ? rowKey(neighbour) : "";
    setRowHidden(row, true);
    start(async () => {
      const result = await toggleSavedItem(row.kind, row.id, true);
      if (!result.ok) {
        setRowHidden(row, false);
        toast.error(`Could not remove ${row.name}`, { description: result.error });
        return;
      }
      toast(`Removed ${row.name} from Saved`, {
        action: { label: "Undo", onClick: () => restore(row) },
      });
    });
  }

  // A removed row unmounts, which would drop focus to the page body: hand it to the
  // neighbouring row, or to whatever replaces the list when nothing is left in view.
  useEffect(() => {
    const key = focusAfter.current;
    if (key === null) return;
    focusAfter.current = null;
    const el = root.current;
    if (!el) return;
    const rowTarget = key
      ? [...el.querySelectorAll<HTMLElement>("[data-saved-row]")]
          .find((item) => item.dataset.savedRow === key)
          ?.querySelector<HTMLElement>("[data-saved-remove]")
      : null;
    const target = rowTarget ?? el.querySelector<HTMLElement>("[data-saved-fallback]") ?? el;
    target.focus({ preventScroll: target === el });
  }, [hidden]);

  if (live.length === 0) {
    return (
      <div
        ref={root}
        tabIndex={-1}
        className="rounded-2xl border border-border bg-white/95 px-4 py-5 shadow-[var(--shadow-xs)] outline-none focus-visible:ring-2 focus-visible:ring-ring"
        role="status"
      >
        <p className="type-card text-foreground">Nothing saved right now</p>
        <p className="mt-1.5 text-sm leading-6 text-text-secondary">Tap Save on a person, brand, job, gig or project and it shows up here.</p>
      </div>
    );
  }

  return (
    <div ref={root} tabIndex={-1} className="space-y-3 outline-none">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Filter saved items by type"
        >
          <KindChip active={activeKind === "all"} onClick={() => setKind("all")} label="All" count={live.length} />
          {facets.map((facet) => (
            <KindChip
              key={facet.kind}
              active={activeKind === facet.kind}
              onClick={() => setKind(activeKind === facet.kind ? "all" : facet.kind)}
              label={facet.label}
              count={facet.count}
            />
          ))}
        </div>
        <div className="relative min-w-0 lg:w-72" role="search" aria-label="Search saved items">
          <label htmlFor={searchId} className="sr-only">
            Search saved items
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                setQuery("");
              }
            }}
            placeholder="Search saved"
            autoComplete="off"
            className="h-11 w-full rounded-full border border-input bg-white pl-9 pr-10 text-[15px] text-foreground shadow-[var(--shadow-xs)] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="hit-area absolute right-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {`Showing ${shown.length} of ${live.length} saved items`}
      </p>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white/70 px-4 py-6 text-center">
          <p className="text-sm font-medium text-foreground">No saved items match</p>
          <button
            type="button"
            data-saved-fallback
            onClick={() => {
              setQuery("");
              setKind("all");
            }}
            className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-9"
          >
            Clear search and filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)]">
          <AnimatePresence initial={false}>
            {shown.map((row) => {
              const ago = hydrated ? savedAgo(row.savedAt) : null;
              return (
                <motion.li
                  key={rowKey(row)}
                  data-saved-row={rowKey(row)}
                  layout={reduceMotion ? false : "position"}
                  exit={
                    reduceMotion
                      ? { opacity: 0, transition: { duration: 0 } }
                      : { opacity: 0, height: 0, transition: { duration: 0.18, ease: "easeOut" } }
                  }
                  className="min-w-0 overflow-hidden"
                >
                  {row.node}
                  {/* Starts at the card's content edge (DIRECTORY_ROW's px-3.5 / sm:px-4), so it lines up under rows with or without an avatar. */}
                  <div className="flex min-h-11 items-center justify-between gap-3 border-t border-dashed border-border/70 py-1 pl-3.5 pr-2 sm:min-h-10 sm:pl-4 sm:pr-3">
                    <p className="type-meta min-w-0 truncate">
                      <span className="font-semibold text-text-secondary">{SAVED_KIND_LABEL[row.kind].one}</span>
                      {ago ? <span> · {ago}</span> : null}
                    </p>
                    <button
                      type="button"
                      onClick={() => remove(row)}
                      data-saved-remove
                      aria-label={`Remove ${row.name} from Saved`}
                      className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-text-secondary outline-none hover:bg-surface-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
                    >
                      <BookmarkMinus className="size-3.5" aria-hidden />
                      Remove
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

function rowKey(row: SavedRow) {
  return `${row.kind}:${row.id}`;
}

function KindChip({
  active,
  onClick,
  label,
  count,
}: Readonly<{ active: boolean; onClick: () => void; label: string; count: number }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "pressable hit-area inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        active
          ? "border-foreground bg-foreground text-primary-foreground"
          : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
      )}
    >
      {label}
      <span
        className={cn(
          "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums",
          active ? "bg-white/20 text-white" : "bg-surface-muted text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}
