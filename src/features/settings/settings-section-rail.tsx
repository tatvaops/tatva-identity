"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  AtSign,
  Bell,
  Building2,
  FileLock2,
  Languages,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  account: UserRound,
  profile: AtSign,
  privacy: LockKeyhole,
  notifications: Bell,
  security: ShieldCheck,
  organisation: Building2,
  preferences: Languages,
  "never-public": FileLock2,
  operations: Wrench,
};

/** Distance below the viewport top where a section counts as "current" (sticky header + breathing room). */
const SPY_OFFSET = 148;

export type RailSection = { id: string; label: string };

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Feature settings-section-rail: a sticky left rail with scroll-spy on
 * desktop, and a sticky row of section chips on mobile that keeps the
 * current section in view.
 */
export function SettingsSectionRail({ sections }: Readonly<{ sections: readonly RailSection[] }>) {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const chipRow = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = sections[0]?.id ?? "";
      for (const section of sections) {
        const element = document.getElementById(section.id);
        if (element && element.getBoundingClientRect().top - SPY_OFFSET <= 0) current = section.id;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) current = sections[sections.length - 1]?.id ?? current;
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [sections]);

  // Keep the current chip visible in the horizontal mobile row.
  useEffect(() => {
    const row = chipRow.current;
    const chip = row?.querySelector<HTMLElement>(`[data-section="${active}"]`);
    if (!row || !chip || row.scrollWidth <= row.clientWidth) return;
    const left = chip.offsetLeft - 12;
    const right = chip.offsetLeft + chip.offsetWidth + 12;
    if (left < row.scrollLeft || right > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, left), behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }, [active]);

  function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    setActive(id);
    target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
    const heading = document.getElementById(`${id}-title`) ?? target;
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }

  return (
    <>
      {/* Mobile and tablet: sticky chip row under the app header. */}
      <nav
        aria-label="Settings sections"
        className="sticky top-[calc(3.6rem+env(safe-area-inset-top))] z-20 sm:top-[calc(4rem+env(safe-area-inset-top))] -mx-3 mb-4 border-b border-border/70 bg-background/92 px-3 py-2 backdrop-blur-md md:-mx-6 md:px-6 lg:hidden"
      >
        <ul
          ref={chipRow}
          className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {sections.map((section) => {
            const current = section.id === active;
            return (
              <li key={section.id} className="shrink-0" data-section={section.id}>
                <a
                  href={`#${section.id}`}
                  aria-current={current ? "location" : undefined}
                  onClick={(event) => jump(event, section.id)}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                    current
                      ? "border-ink bg-ink font-medium text-white"
                      : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
                  )}
                >
                  {section.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Desktop: sticky rail with scroll-spy. */}
      <nav aria-label="Settings sections" className="sticky top-24 hidden self-start lg:block">
        <p className="type-micro mb-2.5 px-3 text-muted-foreground">On this page</p>
        <ul className="space-y-0.5 border-l border-border">
          {sections.map((section) => {
            const Icon = ICONS[section.id] ?? UserRound;
            const current = section.id === active;
            return (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  aria-current={current ? "location" : undefined}
                  onClick={(event) => jump(event, section.id)}
                  className={cn(
                    "-ml-px flex min-h-9 items-center gap-2.5 border-l-2 py-1.5 pl-3 pr-2 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none",
                    current
                      ? "border-brand font-medium text-foreground"
                      : "border-transparent text-text-secondary hover:border-border-strong hover:text-foreground",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", current ? "text-brand" : "text-muted-foreground")} aria-hidden />
                  {section.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
