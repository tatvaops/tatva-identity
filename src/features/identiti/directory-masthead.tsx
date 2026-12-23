import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shared class strings for every compact page masthead (directory pages and
 * PageHeader). Exported so page owners can match the masthead without copying.
 */
export const MASTHEAD_EYEBROW = "type-micro text-brand";
export const MASTHEAD_TITLE = "type-page break-words text-foreground";
export const MASTHEAD_BODY = "mt-2 max-w-2xl text-[15px] leading-6 text-pretty text-text-secondary";

/** The live count that opens a masthead lead ("12 open roles."): foreground, tabular. */
export const MASTHEAD_COUNT = "font-medium tabular-nums text-foreground";

/**
 * Action slot. A masthead carries ONE primary action, so whatever button or link a
 * page passes is normalised to the brand primary here. Older callers styled their
 * button for the previous dark band (white or transparent); those overrides would
 * be invisible on paper, hence the forced colours.
 */
const MASTHEAD_ACTION_LAYOUT = cn(
  "flex shrink-0 flex-wrap items-center gap-2",
  "[&>a]:min-h-11 [&>button]:min-h-11 sm:[&>a]:min-h-10 sm:[&>button]:min-h-10",
);
const MASTHEAD_ACTION = cn(
  MASTHEAD_ACTION_LAYOUT,
  "[&>a]:border-transparent! [&>a]:bg-brand! [&>a]:text-white! [&>a]:shadow-[var(--shadow-cta)]! hover:[&>a]:bg-brand-hover!",
  "[&>button]:border-transparent! [&>button]:bg-brand! [&>button]:text-white! [&>button]:shadow-[var(--shadow-cta)]! hover:[&>button]:bg-brand-hover!",
);

/**
 * The one page masthead of the public directories and boards: eyebrow, display
 * title, one lead (optionally opened by a live count), the page's actions, and
 * tabs that tie sibling directories together. It sits directly on the page (no
 * band, no dark panel) so the listing starts high on the screen. The page is
 * full width, so the title and lead keep a readable measure while the actions
 * stay at the right edge.
 *
 * DirectoryHead (directory-kit) and OpeningsMasthead (jobs) are thin wrappers.
 * The count must come from live rows only (countLive / countLiveRows with
 * liveCountLead): a demonstration record is never a network statistic.
 */
export function DirectoryMasthead({
  micro,
  title,
  body,
  count,
  children,
  actionTone = "primary",
  tabs,
  rule = true,
  className,
}: Readonly<{
  /** Eyebrow above the title. Leave out on a member's own pages, whose title already says what they are. */
  micro?: string;
  title: ReactNode;
  /** One honest lead, at most two lines on a phone. */
  body?: ReactNode;
  /** Live count that opens the lead, for example "12 open roles.". Leave out when unknown. */
  count?: ReactNode;
  /** The page's actions. */
  children?: ReactNode;
  /**
   * "primary" forces the action to the brand fill. "quiet" keeps whatever the
   * page passed (an outline), for a signed-out visitor whose primary action is
   * the directory's own search rather than publishing.
   */
  actionTone?: "primary" | "quiet";
  /** Tabs or a switch under the head (DirectoryTabs). They carry the bottom rule. */
  tabs?: ReactNode;
  /** Hairline under the head when there are no tabs. On by default. */
  rule?: boolean;
  className?: string;
}>) {
  const lead = count || body;
  return (
    <header className={cn("mb-4 min-w-0 sm:mb-5", className)}>
      <div
        className={cn(
          "flex min-w-0 flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between sm:gap-6",
          rule && !tabs ? "border-b border-border pb-4 sm:pb-5" : "",
        )}
      >
        <div className="min-w-0 max-w-3xl">
          {micro ? <p className={MASTHEAD_EYEBROW}>{micro}</p> : null}
          <h1 className={cn(MASTHEAD_TITLE, micro && "mt-1.5")}>{title}</h1>
          {lead ? (
            <p className={MASTHEAD_BODY}>
              {count ? <span className={MASTHEAD_COUNT}>{count}</span> : null}
              {count && body ? " " : null}
              {body}
            </p>
          ) : null}
        </div>
        {children ? <div className={actionTone === "quiet" ? MASTHEAD_ACTION_LAYOUT : MASTHEAD_ACTION}>{children}</div> : null}
      </div>
      {tabs}
    </header>
  );
}
