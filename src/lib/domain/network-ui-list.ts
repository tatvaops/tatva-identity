/**
 * Pure helpers for network lists and the saved board.
 * Feature keys: messaging-network-list-tools, messaging-saved-board.
 */
import { matchesQuery, normalise } from "./messaging-ui-inbox";

export type NamedRow = { id: string; name: string; searchText: string };

export type NameSort = "name-asc" | "name-desc";

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

export function filterRows<R extends NamedRow>(rows: readonly R[], query: string): R[] {
  return rows.filter((row) => matchesQuery([row.name, row.searchText], query));
}

export function sortRows<R extends NamedRow>(rows: readonly R[], sort: NameSort): R[] {
  const sorted = [...rows].sort((a, b) => collator.compare(a.name.trim(), b.name.trim()) || a.id.localeCompare(b.id));
  return sort === "name-desc" ? sorted.reverse() : sorted;
}

/** Index letter for A–Z grouping; digits and symbols share "#". */
export function initialLetter(name: string): string {
  const first = normalise(name).charAt(0).toUpperCase();
  return first >= "A" && first <= "Z" ? first : "#";
}

/** Consecutive letter groups for an already sorted list. */
export function groupByInitial<R extends NamedRow>(rows: readonly R[]): { letter: string; rows: R[] }[] {
  const groups: { letter: string; rows: R[] }[] = [];
  for (const row of rows) {
    const letter = initialLetter(row.name);
    const last = groups.at(-1);
    if (last && last.letter === letter) last.rows.push(row);
    else groups.push({ letter, rows: [row] });
  }
  return groups;
}

export type SavedKind = "profile" | "organisation" | "project" | "job" | "gig";

export const SAVED_KIND_ORDER: readonly SavedKind[] = ["profile", "organisation", "project", "job", "gig"];

export const SAVED_KIND_LABEL: Record<SavedKind, { one: string; many: string }> = {
  profile: { one: "Person", many: "People" },
  organisation: { one: "Organisation", many: "Organisations" },
  project: { one: "Project", many: "Projects" },
  job: { one: "Job", many: "Jobs" },
  gig: { one: "Gig", many: "Gigs" },
};

export type SavedRow = NamedRow & { kind: SavedKind; savedAt: string };

export function savedFacets(rows: readonly SavedRow[]) {
  const counts = new Map<SavedKind, number>();
  for (const row of rows) counts.set(row.kind, (counts.get(row.kind) ?? 0) + 1);
  return SAVED_KIND_ORDER.filter((kind) => (counts.get(kind) ?? 0) > 0).map((kind) => ({
    kind,
    label: SAVED_KIND_LABEL[kind].many,
    count: counts.get(kind) ?? 0,
  }));
}

export function filterSaved<R extends SavedRow>(rows: readonly R[], { kind, query }: { kind: SavedKind | "all"; query: string }): R[] {
  return filterRows(rows, query).filter((row) => kind === "all" || row.kind === kind);
}

/** Newest saves first; ties keep a stable order. */
export function sortSavedNewest<R extends SavedRow>(rows: readonly R[]): R[] {
  return [...rows].sort((a, b) => b.savedAt.localeCompare(a.savedAt) || a.id.localeCompare(b.id));
}
