import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { humanList } from "@/features/profile/section-load";

/** Marks the wrapper a section's Retry returns keyboard focus to. */
export const PROFILE_SECTION_ATTR = "data-profile-section";

/**
 * Stable wrapper around one profile section. It stays mounted while the section inside
 * swaps between a "couldn't load" notice and its content, so Retry can hand keyboard
 * focus back to the same place instead of dropping it on <body>. It takes no space
 * while the section renders nothing.
 *
 * `id` makes it the target of in-page links ("#skills"). Leave it out when the section
 * inside already carries that id, so an id is never on the page twice.
 */
export function ProfileSectionAnchor({ name, id, children }: { name: string; id?: string; children: ReactNode }) {
  return (
    <div
      id={id}
      {...{ [PROFILE_SECTION_ATTR]: name }}
      tabIndex={-1}
      className="min-w-0 scroll-mt-24 rounded-xl empty:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {children}
    </div>
  );
}

/**
 * Closes a header's evidence summary when some of its sources could not be read.
 * The figures that failed are left out of the strip; this line says so, so the
 * remaining figures are not read as the whole picture.
 */
export function EvidenceIncompleteNote({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null;
  return (
    <p
      role="note"
      className="flex items-start gap-2 border-t border-border bg-surface-muted px-3.5 py-2.5 text-xs leading-5 text-text-secondary sm:px-5 lg:px-6"
    >
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
      <span>
        <span className="font-medium text-foreground">Incomplete summary.</span> Figures for {humanList(names)} could not be
        loaded right now.
      </span>
    </p>
  );
}
