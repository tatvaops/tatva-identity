"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { cn } from "@/lib/utils";

/** Feature key: passport-section-scrollspy */
export const PASSPORT_SECTION_SCROLLSPY_KEY = "passport-section-scrollspy";

export type PassportNavSection = { id: string; label: string };

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Sticky jump links for the public passport. Highlights the section in view
 * (scroll-spy), scrolls below the sticky chrome, keeps the URL hash in sync and
 * moves focus to the section heading for keyboard and screen reader users.
 */
export function PassportSectionNav({ sections }: Readonly<{ sections: PassportNavSection[] }>) {
  const [active, setActive] = useState<string | null>(sections[0]?.id ?? null);
  const navRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const locked = useRef(false);
  const lockTimer = useRef<number | null>(null);
  const enabled = useFeature(PASSPORT_SECTION_SCROLLSPY_KEY);

  useEffect(() => {
    if (!enabled) return;
    const elements = sections
      .map((section) => document.getElementById(section.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.set(entry.target.id, entry.boundingClientRect.top);
          else visible.delete(entry.target.id);
        }
        if (locked.current) return;
        if (visible.size === 0) return;
        const first = sections.find((section) => visible.has(section.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-120px 0px -55% 0px", threshold: [0, 0.01] },
    );
    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [sections, enabled]);

  useEffect(
    () => () => {
      if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    },
    [],
  );

  // Keep the active chip visible inside the horizontally scrolling list.
  useEffect(() => {
    const list = listRef.current;
    if (!list || !active) return;
    const chip = list.querySelector<HTMLElement>(`[data-section="${CSS.escape(active)}"]`);
    if (!chip) return;
    const left = chip.offsetLeft - list.clientWidth / 2 + chip.clientWidth / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [active]);

  function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    const navBottom = navRef.current?.getBoundingClientRect().bottom ?? 0;
    const top = target.getBoundingClientRect().top + window.scrollY - Math.max(navBottom, 0) - 12;
    locked.current = true;
    if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    lockTimer.current = window.setTimeout(() => {
      locked.current = false;
    }, 700);
    setActive(id);
    window.scrollTo({ top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    window.history.replaceState(null, "", `#${id}`);
    const heading = target.querySelector<HTMLElement>("h2");
    if (heading) {
      if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }

  if (!enabled || sections.length < 2) return null;

  return (
    <nav
      ref={navRef}
      aria-label="Passport sections"
      // An "On this page" link row, not a tab bar: every section is already on the page.
      className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-3 flex items-center gap-3 border-b border-border bg-background/95 px-3 backdrop-blur-md sm:mx-0 sm:px-1 print:hidden"
    >
      <p className="type-micro hidden shrink-0 sm:block" aria-hidden>
        On this page
      </p>
      <ul
        ref={listRef}
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
      >
        {sections.map((section) => {
          const isActive = active === section.id;
          return (
            <li key={section.id} className="shrink-0">
              <a
                href={`#${section.id}`}
                data-section={section.id}
                aria-current={isActive ? "location" : undefined}
                onClick={(event) => jump(event, section.id)}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center border-b-2 px-2.5 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none sm:min-h-10",
                  isActive
                    ? "border-brand font-medium text-foreground"
                    : "border-transparent text-text-secondary hover:text-foreground hover:underline hover:underline-offset-4",
                )}
              >
                {section.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
