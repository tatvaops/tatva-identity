export function rememberRecent<T extends { id: string }>(current: readonly T[], next: T, limit = 6): T[] {
  const cap = Math.max(1, Math.min(12, limit));
  return [next, ...current.filter((item) => item.id !== next.id)].slice(0, cap);
}

export type RecentSearch = { id: string; query: string };

export function rememberSearch(current: readonly RecentSearch[], query: string, limit = 6): RecentSearch[] {
  const text = query.trim().slice(0, 80);
  if (text.length < 2) return [...current];
  return rememberRecent(current, { id: text.toLowerCase(), query: text }, limit);
}
