"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

export type ProjectNavSection = { id: string; label: string };

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Sticky "on this page" links for the single-scroll project page. Lists only the
 * sections that render, marks the one in view, scrolls below the sticky chrome
 * and moves focus to the section heading for keyboard and screen reader users.
 * Plain anchors underneath, so the links work before JavaScript loads.
 */
export function ProjectSectionNav({ sections }: Readonly<{ sections: ProjectNavSection[] }>) {
  const [active, setActive] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const locked = useRef(false);
  const lockTimer = useRef<number | null>(null);

  useEffect(() => {
    const elements = sections
      .map((section) => document.getElementById(section.id))
      .filter((element): element is HTMLElement => element !== null);
    if (elements.length === 0 || typeof IntersectionObserver === "undefined") return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        if (locked.current) return;
        // Above the first section nothing is marked: the header is not one of the links.
        const first = sections.find((section) => visible.has(section.id));
        setActive(first ? first.id : null);
      },
      { rootMargin: "-120px 0px -55% 0px", threshold: [0, 0.01] },
    );
    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [sections]);

  useEffect(
    () => () => {
      if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    },
    [],
  );

  // Keep the current link visible inside the row that scrolls sideways on phones.
  useEffect(() => {
    const list = listRef.current;
    if (!list || !active) return;
    const link = list.querySelector<HTMLElement>(`[data-section="${CSS.escape(active)}"]`);
    if (!link) return;
    const left = link.offsetLeft - list.clientWidth / 2 + link.clientWidth / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [active]);

  function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    const navBottom = navRef.current?.getBoundingClientRect().bottom ?? 0;
    const top = target.getBoundingClientRect().top + window.scrollY - Math.max(navBottom, 0) - 16;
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

  if (sections.length < 2) return null;

  return (
    <nav
      ref={navRef}
      aria-label="Project sections"
      className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 flex items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-md md:mx-0 md:px-1 print:hidden"
    >
      <p className="type-micro hidden shrink-0 sm:block" aria-hidden>
        On this page
      </p>
      <ul
        ref={listRef}
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto scroll-smooth [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
      >
        {sections.map((section) => {
          const current = active === section.id;
          return (
            <li key={section.id} className="shrink-0">
              <a
                href={`#${section.id}`}
                data-section={section.id}
                aria-current={current ? "location" : undefined}
                onClick={(event) => jump(event, section.id)}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center border-b-2 px-2.5 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none sm:min-h-10",
                  current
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
