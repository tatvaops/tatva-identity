export type DiscoveryHit = { id: string; href: string; title: string; subtitle: string | null };

export type SearchOption =
  | { kind: "recent"; key: string; label: string; query: string }
  | { kind: "hit"; key: string; label: string; subtitle: string | null; href: string };

export type SearchOptionGroup = { key: string; label: string; options: SearchOption[] };

export type DiscoveryGroupSpec<K extends string> = { key: K; label: string };

const HITS_PER_GROUP = 3;

/**
 * Builds the option groups shown in the search combobox listbox. Recent searches
 * only appear while the query is empty; discovery groups with no hits are dropped
 * so the listbox never contains an empty group.
 */
export function buildSearchOptionGroups<K extends string>(
  query: string,
  recent: readonly string[],
  discovery: Readonly<Record<K, readonly DiscoveryHit[]>> | null,
  specs: readonly DiscoveryGroupSpec<K>[],
): SearchOptionGroup[] {
  const groups: SearchOptionGroup[] = [];
  if (!query.trim() && recent.length > 0) {
    groups.push({
      key: "recent",
      label: "Recent searches",
      options: recent.map((item) => ({ kind: "recent", key: `recent:${item}`, label: item, query: item })),
    });
  }
  if (discovery) {
    for (const spec of specs) {
      const hits = discovery[spec.key].slice(0, HITS_PER_GROUP);
      if (hits.length === 0) continue;
      groups.push({
        key: spec.key,
        label: spec.label,
        options: hits.map((hit) => ({
          kind: "hit",
          key: `${spec.key}:${hit.id}`,
          label: hit.title,
          subtitle: hit.subtitle,
          href: hit.href,
        })),
      });
    }
  }
  return groups;
}

/** Arrow-key movement for an aria-activedescendant listbox. -1 means no active option. */
export function moveActiveIndex(current: number, count: number, key: "ArrowDown" | "ArrowUp" | "Home" | "End"): number {
  if (count <= 0) return -1;
  switch (key) {
    case "Home":
      return 0;
    case "End":
      return count - 1;
    case "ArrowDown":
      return current < 0 || current >= count - 1 ? 0 : current + 1;
    case "ArrowUp":
      return current <= 0 || current >= count ? count - 1 : current - 1;
  }
}
