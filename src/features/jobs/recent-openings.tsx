"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { rememberRecent } from "@/lib/domain/recents";

const KEY = "identiti.recent-openings";
const CHANGE_EVENT = "identiti.recent-openings";

let cachedRaw = "";
let cachedItems: RecentOpening[] = [];

export type RecentOpening = {
  id: string;
  title: string;
  href: string;
  kind: "job" | "gig";
  place: string | null;
};

function read(): RecentOpening[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentOpening[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.id === "string" && typeof item.href === "string" && typeof item.title === "string");
  } catch {
    return [];
  }
}

function write(items: RecentOpening[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage can be full or blocked. The listing still works.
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
  const raw = window.localStorage.getItem(KEY) ?? "";
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedItems = read();
  }
  return cachedItems;
}

function getServerSnapshot(): RecentOpening[] {
  return [];
}

/** Records the opening the member is looking at, on this browser only. */
export function RememberOpening({ id, title, href, kind, place }: RecentOpening) {
  useEffect(() => {
    write(rememberRecent(read(), { id, title, href, kind, place }, 6));
  }, [id, title, href, kind, place]);
  return null;
}

export function RecentOpenings({ currentId }: Readonly<{ currentId?: string }>) {
  const stored = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const items = stored.filter((item) => item.id !== currentId);
  if (items.length === 0) return null;
  return (
    <section className="mb-4" aria-label="Recently viewed">
      <h2 className="type-micro mb-2">Recently viewed</h2>
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {items.map((item) => (
          <li key={`${item.kind}-${item.id}`} className="shrink-0">
            <Link
              href={item.href}
              className="block max-w-[16rem] rounded-lg border border-border bg-white px-3 py-2 hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {item.kind === "gig" ? "Gig" : "Job"}
                {item.place ? ` · ${item.place}` : ""}
              </span>
              <span className="mt-0.5 block truncate text-sm font-semibold text-foreground">{item.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
