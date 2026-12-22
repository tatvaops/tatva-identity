"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { PageSectionLink } from "@/features/profile/passport-summary-model";

/**
 * "On this page" links for the desktop rail of a person passport (switch
 * "profile-passport-summary"). Plain in-page links, so they work before this script loads;
 * once it runs, the section in view is marked (aria-current="location").
 */
export function ProfileSectionRail({
  sections,
  label = "On this page",
}: Readonly<{ sections: readonly PageSectionLink[]; label?: string }>) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const elements = sections
      .map((section) => document.getElementById(section.id))
      .filter((element): element is HTMLElement => element !== null);
    if (elements.length === 0) return;
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // Between two sections nothing intersects the band: keep the last one marked.
        const first = sections.find((section) => visible.has(section.id));
        if (first) setActive(first.id);
      },
      // A band from just under the sticky header to a little above the middle of the screen.
      { rootMargin: "-96px 0px -55% 0px", threshold: [0, 0.01] },
    );
    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [sections]);

  if (sections.length < 2) return null;

  return (
    <nav aria-label={label} className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)] print:hidden">
      <p className="type-micro" aria-hidden>
        {label}
      </p>
      <ul className="mt-2 border-l border-border">
        {sections.map((section) => {
          const current = active === section.id;
          return (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                aria-current={current ? "location" : undefined}
                onClick={() => setActive(section.id)}
                className={cn(
                  "-ml-px flex min-h-9 items-center border-l-2 pl-3 text-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none",
                  current
                    ? "border-brand font-medium text-foreground"
                    : "border-transparent text-text-secondary hover:border-border-strong hover:text-foreground",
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
