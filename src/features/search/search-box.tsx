"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Building2, Briefcase, Hammer, Search, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { searchPlaceholder } from "@/lib/config";
import { cn } from "@/lib/utils";
import type { SearchDiscovery } from "@/lib/data/discovery";
import {
  buildSearchOptionGroups,
  moveActiveIndex,
  type DiscoveryGroupSpec,
  type SearchOption,
} from "@/features/search/combobox-options";

/** Fits a phone-width field; the full hint is 330px wide and was cut mid-word in a 252px box. */
const SHORT_PLACEHOLDER = "Search the network";
const WIDE_QUERY = "(min-width: 640px)";

function subscribeWide(onChange: () => void) {
  const media = window.matchMedia(WIDE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/**
 * True from the `sm` breakpoint up. False on the server and during hydration,
 * so the first paint carries the short hint, which fits every width.
 */
function useWideField() {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
}

const STORAGE_KEY = "tatva-recent-searches";
const MAX_RECENT = 6;

const CATEGORIES = [
  { href: "/search?type=people", label: "People", icon: UserRound },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/service-brands", label: "Service brands", icon: Building2 },
  { href: "/product-brands", label: "Product brands", icon: Briefcase },
  { href: "/projects", label: "Projects", icon: Hammer },
  { href: "/journals", label: "Site journals", icon: BookOpen },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/gigs", label: "Gigs", icon: Hammer },
  { href: "/services", label: "Services", icon: Search },
] as const;

const DISCOVERY_GROUPS: readonly DiscoveryGroupSpec<keyof SearchDiscovery>[] = [
  { key: "people", label: "People" },
  { key: "serviceBrands", label: "Service brands" },
  { key: "projects", label: "Projects" },
  { key: "jobs", label: "Jobs" },
  { key: "gigs", label: "Gigs" },
];

function readRecent(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function writeRecent(query: string) {
  const next = [query, ...readRecent().filter((item) => item.toLowerCase() !== query.toLowerCase())].slice(0, MAX_RECENT);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function SearchBox({
  initialQuery = "",
  size = "header",
  entity,
}: Readonly<{
  initialQuery?: string;
  size?: "header" | "page";
  entity?: string;
}>) {
  const router = useRouter();
  const [q, setQ] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const [discovery, setDiscovery] = useState<SearchDiscovery | null>(null);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState(false);
  const baseId = useId();
  const listId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const longHint = useWideField();

  const groups = buildSearchOptionGroups(q, recent, discovery, DISCOVERY_GROUPS);
  const options: SearchOption[] = groups.flatMap((group) => group.options);
  const listboxVisible = open && options.length > 0;
  const activeOption = listboxVisible && activeIndex >= 0 ? options[activeIndex] : undefined;

  useEffect(() => {
    function onPointer(event: MouseEvent) {
      if (wrapRef.current?.contains(event.target as Node)) return;
      setOpen(false);
      setActiveIndex(-1);
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, []);

  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(`${baseId}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, baseId]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function go(value: string) {
    const query = value.trim();
    if (query) writeRecent(query);
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (entity && entity !== "all") params.set("type", entity);
    const qs = params.toString();
    router.push(qs ? `/search?${qs}` : "/search");
    close();
  }

  function choose(option: SearchOption) {
    if (option.kind === "recent") {
      setQ(option.query);
      go(option.query);
      return;
    }
    router.push(option.href);
    close();
  }

  function openPanel() {
    setRecent(readRecent());
    setOpen(true);
    if (!discovery && !discoveryLoading) {
      setDiscoveryLoading(true);
      setDiscoveryError(false);
      void fetch("/api/search/discover")
        .then(async (response) => {
          if (!response.ok) throw new Error("Discovery request failed");
          return (await response.json()) as SearchDiscovery;
        })
        .then((payload) => setDiscovery(payload))
        .catch(() => setDiscoveryError(true))
        .finally(() => setDiscoveryLoading(false));
    }
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        const key = event.key === "ArrowDown" ? "ArrowDown" : "ArrowUp";
        event.preventDefault();
        if (!open) openPanel();
        setActiveIndex((current) => moveActiveIndex(current, options.length, key));
        return;
      }
      case "Home":
      case "End": {
        const key = event.key === "Home" ? "Home" : "End";
        if (!activeOption) return;
        event.preventDefault();
        setActiveIndex((current) => moveActiveIndex(current, options.length, key));
        return;
      }
      case "Enter": {
        if (!activeOption) return;
        event.preventDefault();
        choose(activeOption);
        return;
      }
      case "Escape": {
        if (open) {
          event.preventDefault();
          close();
        } else if (q) {
          event.preventDefault();
          setQ("");
        }
        return;
      }
      case "Tab":
        setActiveIndex(-1);
        return;
    }
  }

  const groupStarts = groups.map((_, g) => groups.slice(0, g).reduce((total, group) => total + group.options.length, 0));

  return (
    <div
      ref={wrapRef}
      className="relative w-full min-w-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close();
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
      >
        <Search className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground", size === "page" ? "left-3.5" : "left-3")} aria-hidden />
        <Input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActiveIndex(-1);
            if (!open) openPanel();
          }}
          onFocus={openPanel}
          onKeyDown={onInputKeyDown}
          placeholder={longHint ? searchPlaceholder : SHORT_PLACEHOLDER}
          enterKeyHint="search"
          autoComplete="off"
          role="combobox"
          aria-label="Search people, companies, projects, jobs and skills"
          aria-autocomplete="list"
          aria-expanded={listboxVisible}
          aria-controls={listId}
          aria-activedescendant={activeOption ? optionId(activeIndex) : undefined}
          className={cn("pl-9", size === "page" ? "h-12 rounded-xl bg-white pl-10 text-[15px]" : "h-9 bg-surface-muted")}
        />
      </form>
      {open ? (
        <div
          // Keep focus in the input so pointer users do not trigger the blur-close before a click lands.
          onMouseDown={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            close();
            inputRef.current?.focus();
          }}
          className="absolute z-50 mt-1.5 w-full min-w-[min(100%,28rem)] overflow-hidden rounded-md border border-border bg-white shadow-md">
          <nav aria-label="Browse categories" className="border-b border-border p-2">
            <ul className="grid grid-cols-2 gap-1 sm:grid-cols-4">
              {CATEGORIES.map((category) => (
                <li key={category.href} className="min-w-0">
                  <Link
                    href={category.href}
                    className="flex min-h-11 items-center gap-2 px-2 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-muted hover:text-foreground sm:min-h-0"
                    onClick={close}
                  >
                    <category.icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate">{category.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {listboxVisible ? (
            <div
              id={listId}
              role="listbox"
              aria-label="Search suggestions"
              className="max-h-[min(18rem,50dvh)] overflow-y-auto overscroll-contain p-2"
            >
              {groups.map((group, g) => (
                <div key={group.key} role="group" aria-label={group.label} className="mb-2 last:mb-0">
                  <p className="px-2 py-1 type-micro" aria-hidden>
                    {group.label}
                  </p>
                  {group.options.map((option, o) => {
                    const index = (groupStarts[g] ?? 0) + o;
                    const active = index === activeIndex;
                    return (
                      <div
                        key={option.key}
                        id={optionId(index)}
                        role="option"
                        aria-selected={active}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-surface-muted sm:min-h-0",
                          active && "bg-surface-muted ring-1 ring-inset ring-brand/40",
                        )}
                        onMouseMove={() => {
                          if (!active) setActiveIndex(index);
                        }}
                        onClick={() => choose(option)}
                      >
                        {option.kind === "recent" ? (
                          <>
                            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                            <span className="min-w-0 truncate text-sm">{option.label}</span>
                          </>
                        ) : (
                          <span className="block min-w-0">
                            <span className="block truncate text-sm font-medium">{option.label}</span>
                            {option.subtitle ? (
                              <span className="block truncate text-xs text-muted-foreground">{option.subtitle}</span>
                            ) : null}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : null}
          {discoveryLoading ? (
            <p className="px-3 py-2.5 text-xs text-muted-foreground" role="status" aria-live="polite">
              Looking across the live network…
            </p>
          ) : discoveryError ? (
            <p className="px-3 py-2.5 text-xs text-destructive" role="alert">
              Discovery is temporarily unavailable. Press Enter to search instead.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
