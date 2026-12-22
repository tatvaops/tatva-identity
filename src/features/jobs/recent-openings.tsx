"use client";

import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { rememberRecent } from "@/lib/domain/recents";
import { cn } from "@/lib/utils";

const KEY = "identiti.recent-openings";
/** Sent on this tab after a write: the browser's "storage" event only reaches other tabs. */
const CHANGE_EVENT = "identiti.recent-openings";

/** Switch in /admin/features. Off: nothing is recorded and the strip and rail are not shown. */
export const RECENT_OPENINGS_FEATURE = "posting-recently-viewed";

export type RecentOpening = {
  id: string;
  title: string;
  href: string;
  kind: "job" | "gig";
  place: string | null;
};

function readRaw(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function parse(raw: string): RecentOpening[] {
  try {
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentOpening[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.id === "string" && typeof item.href === "string" && typeof item.title === "string");
  } catch {
    return [];
  }
}

function read(): RecentOpening[] {
  return parse(readRaw());
}

function write(items: RecentOpening[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage can be full or blocked. The listing still works.
  }
}

/** Records the opening the member is looking at, on this browser only. */
export function RememberOpening({ id, title, href, kind, place }: RecentOpening) {
  const enabled = useFeature(RECENT_OPENINGS_FEATURE);
  useEffect(() => {
    if (!enabled) return;
    write(rememberRecent(read(), { id, title, href, kind, place }, 6));
  }, [enabled, id, title, href, kind, place]);
  return null;
}

export function RecentOpenings({
  currentId,
  className,
  variant = "strip",
}: Readonly<{ currentId?: string; className?: string; variant?: "strip" | "rail" }>) {
  // Read after hydration so the server and first client render agree (both empty).
  const raw = useSyncExternalStore(subscribe, readRaw, () => "");
  const enabled = useFeature(RECENT_OPENINGS_FEATURE);
  const items = useMemo(() => parse(raw).filter((item) => item.id !== currentId), [raw, currentId]);
  if (!enabled || items.length === 0) return null;
  if (variant === "rail") {
    return (
      <section
        className={cn("rounded-xl border border-border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]", className)}
        aria-label="Recently viewed"
      >
        <h2 className="type-micro">Recently viewed</h2>
        <ul className="mt-1 divide-y divide-border">
          {items.map((item) => (
            <li key={`${item.kind}-${item.id}`}>
              <Link
                href={item.href}
                className="group block rounded-md py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="block truncate text-sm font-medium text-foreground group-hover:text-brand">{item.title}</span>
                <span className="mt-0.5 block truncate text-[13px] leading-5 text-muted-foreground">
                  {item.kind === "gig" ? "Gig" : "Job"}
                  {item.place ? ` · ${item.place}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className={className} aria-label="Recently viewed">
      <h2 className="type-micro mb-2">Recently viewed</h2>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {items.map((item) => (
          <li key={`${item.kind}-${item.id}`} className="shrink-0">
            <Link
              href={item.href}
              className="flex min-h-11 max-w-[16rem] flex-col justify-center rounded-lg border border-border bg-white px-3 py-2 transition-colors duration-150 ease-out hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {item.kind === "gig" ? "Gig" : "Job"}
                {item.place ? ` · ${item.place}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
