"use client";

/**
 * Feature: messaging-network-list-tools
 * Search within a network list (connections, followers, following, worked with,
 * colleagues), sort by name either way, and browse long lists in A–Z groups.
 * Rows arrive server-rendered; only public card facts are searchable.
 */
import { useId, useMemo, useState, type ReactNode } from "react";
import { ArrowDownAZ, ArrowUpZA, Search, X } from "lucide-react";
import { filterRows, groupByInitial, sortRows, type NameSort, type NamedRow } from "@/lib/domain/network-ui-list";
import { cn } from "@/lib/utils";

export type PeopleListRow = NamedRow & { node: ReactNode };

/** Lists shorter than this skip the toolbar: there is nothing to search. */
const TOOLS_FROM = 3;
/** Lists at least this long are shown in A–Z groups. */
const GROUPS_FROM = 8;

export function PeopleListTools({
  rows,
  noun,
}: Readonly<{ rows: PeopleListRow[]; noun: { one: string; many: string } }>) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<NameSort>("name-asc");
  const searchId = useId();

  const visible = useMemo(() => sortRows(filterRows(rows, query), sort), [rows, query, sort]);
  const groups = useMemo(() => (visible.length >= GROUPS_FROM ? groupByInitial(visible) : null), [visible]);
  const showTools = rows.length >= TOOLS_FROM;
  const filtering = query.trim().length > 0;

  return (
    <div className="space-y-3">
      {showTools ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 sm:w-80" role="search" aria-label={`Search ${noun.many}`}>
            <label htmlFor={searchId} className="sr-only">
              Search {noun.many}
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
              placeholder={`Search ${rows.length} ${noun.many} by name, role or city`}
              autoComplete="off"
              className="h-11 w-full rounded-full border border-input bg-white pl-9 pr-10 text-[15px] text-foreground shadow-[var(--shadow-xs)] outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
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
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <p className="text-xs font-medium text-muted-foreground tabular-nums" role="status" aria-live="polite">
              {filtering ? `${visible.length} of ${rows.length} ${noun.many}` : `${rows.length} ${rows.length === 1 ? noun.one : noun.many}`}
            </p>
            <div className="inline-flex rounded-full border border-border bg-white p-0.5 shadow-[var(--shadow-xs)]" role="group" aria-label="Sort by name">
              <SortButton active={sort === "name-asc"} onClick={() => setSort("name-asc")} label="Name A to Z">
                <ArrowDownAZ aria-hidden /> A–Z
              </SortButton>
              <SortButton active={sort === "name-desc"} onClick={() => setSort("name-desc")} label="Name Z to A">
                <ArrowUpZA aria-hidden /> Z–A
              </SortButton>
            </div>
          </div>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white/70 px-4 py-6 text-center">
          <p className="text-sm font-medium text-foreground">No {noun.many} match “{query.trim()}”</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-9"
          >
            Clear search
          </button>
        </div>
      ) : groups ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)]">
          {groups.map((group) => {
            const headingId = `${searchId}-${group.letter}`;
            return (
              <section key={group.letter} aria-labelledby={headingId} className="border-t border-border/70 first:border-t-0">
                <h2
                  id={headingId}
                  className="border-b border-border/70 bg-surface-muted/80 px-4 py-1.5 font-display text-[13px] font-semibold tracking-[0.02em] text-text-secondary"
                >
                  <span className="sr-only">{noun.many} starting with </span>
                  {group.letter === "#" ? "#" : group.letter}
                  <span className="ml-2 text-[11px] font-medium text-muted-foreground tabular-nums">{group.rows.length}</span>
                </h2>
                <ul className="divide-y divide-border/70">
                  {group.rows.map((row) => (
                    <li key={row.id} className="min-w-0">
                      {row.node}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)]">
          {visible.map((row) => (
            <li key={row.id} className="min-w-0">
              {row.node}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SortButton({
  active,
  onClick,
  label,
  children,
}: Readonly<{ active: boolean; onClick: () => void; label: string; children: ReactNode }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={cn(
        "hit-area inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:h-8 [&_svg]:size-3.5",
        active ? "bg-foreground text-primary-foreground" : "text-text-secondary hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
