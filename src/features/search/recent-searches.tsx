"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { rememberSearch, type RecentSearch } from "@/lib/domain/recents";

const KEY = "identiti.recent-searches";

function read(): RecentSearch[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentSearch[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.query === "string" && item.query.trim().length >= 2);
  } catch {
    return [];
  }
}

export function RecentSearches({ query }: Readonly<{ query: string }>) {
  const [items, setItems] = useState<RecentSearch[]>([]);
  useEffect(() => {
    const next = rememberSearch(read(), query, 6);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // The search itself does not depend on this list.
    }
    setItems(next.filter((item) => item.query.toLowerCase() !== query.trim().toLowerCase()));
  }, [query]);
  if (items.length === 0) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Recent</p>
      {items.map((item) => (
        <Link
          key={item.id}
          href={`/search?q=${encodeURIComponent(item.query)}`}
          className="inline-flex min-h-9 items-center rounded-full border border-border bg-white px-3 text-sm text-foreground hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {item.query}
        </Link>
      ))}
    </div>
  );
}
