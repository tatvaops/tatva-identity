"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { cn } from "@/lib/utils";

/** Feature key: passport-section-scrollspy */
export const PASSPORT_SECTION_SCROLLSPY_KEY = "passport-section-scrollspy";

export type PassportNavSection = { id: string; label: string };

// Set once this document has landed a section, or had none to land. Module state outlives the remount
// that an in-app Back causes, so that remount does not move the page.
let documentLanded = false;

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

  // A link from another page can name a section (the gig worker page's summary opens #credentials and
  // #projects here). This page streams in after a loading skeleton, so the browser's own jump can run
  // before the section is laid out: on phones the page stayed at the top. The section is landed where
  // jump() puts it, at most once per document: those links are plain <a>, so each opens a new document,
  // while a reload, browser Back or Forward, or a remount after in-app Back keeps the visitor's position.
  // A page that has moved already (the browser landed it, or the visitor scrolled) stays where it is, and
  // the section is only marked when it is at the top. Runs with the switch off too.
  useEffect(() => {
    if (documentLanded) return;
    const id = window.location.hash.slice(1);
    const target = sections.some((section) => section.id === id) ? document.getElementById(id) : null;
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!target || navigation?.type === "reload" || navigation?.type === "back_forward") {
      documentLanded = true;
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      // Set here, not above, so StrictMode's second run of this effect still lands.
      documentLanded = true;
      if (window.scrollY < 1) {
        const nav = navRef.current;
        // Below this bar where it sticks (its top includes the safe area); without the bar, below the 3.5rem header.
        const chrome = nav ? Number.parseFloat(getComputedStyle(nav).top) + nav.offsetHeight : 56;
        window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - chrome - 12), behavior: "instant" });
      } else {
        // At the top means inside the scroll-spy band, which ends 55% from the bottom of the screen.
        const top = target.getBoundingClientRect().top;
        if (top < 0 || top > window.innerHeight * 0.45) return;
      }
      // As jump() does: the end of the section above is still in the scroll-spy band and would be marked.
      locked.current = true;
      if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
      lockTimer.current = window.setTimeout(() => {
        locked.current = false;
      }, 700);
      setActive(id);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [sections]);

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
