"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { History } from "lucide-react";
import { rememberSearch, type RecentSearch } from "@/lib/domain/recents";

const KEY = "identiti.recent-searches";
const CHANGE_EVENT = "identiti.recent-searches";
const NO_SEARCHES: RecentSearch[] = [];

let cachedRaw = "";
let cachedItems: RecentSearch[] = NO_SEARCHES;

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

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(CHANGE_EVENT, onStoreChange);
  };
}

function getSnapshot() {
  let raw = "";
  try {
    raw = window.localStorage.getItem(KEY) ?? "";
  } catch {
    // Storage can be blocked (strict cookie settings); then there is simply no list.
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedItems = read();
  }
  return cachedItems;
}

function getServerSnapshot(): RecentSearch[] {
  return NO_SEARCHES;
}

export function RecentSearches({ query }: Readonly<{ query: string }>) {
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => {
    const next = rememberSearch(read(), query, 6);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch {
      // The search itself does not depend on this list.
    }
  }, [query]);
  const items = stored.filter((item) => item.query.toLowerCase() !== query.trim().toLowerCase());
  if (items.length === 0) return null;
  return (
    <div className="-mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
      <p className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Recent</p>
      {items.map((item) => (
        <Link
          key={item.id}
          href={`/search?q=${encodeURIComponent(item.query)}`}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-[13px] text-text-secondary transition-colors duration-150 ease-out hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-8"
        >
          <History className="size-3.5 text-muted-foreground" aria-hidden />
          {item.query}
        </Link>
      ))}
    </div>
  );
}
