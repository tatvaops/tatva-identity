import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, Paperclip, PenLine, TriangleAlert } from "lucide-react";
import { formatCount } from "@/lib/domain/count-line";
import { TRUST_PATH } from "@/lib/trust/content";
import { humanList } from "@/features/profile/section-load";
import type { PassportSummary, SummaryRow } from "@/features/profile/passport-summary-model";
import { cn } from "@/lib/utils";

/*
 * The passport summary panel (switch "profile-passport-summary"): what is checked and by
 * whom, what other people or records back, and what is only claimed. Pure presentation
 * of buildPassportSummary(); no hooks, safe in server trees.
 */

const TIER_ICON = {
  verified: BadgeCheck,
  evidence_backed: Paperclip,
  claimed: PenLine,
} as const;

/** Green only for completed checks (the product's one rule for verify green). */
function iconTone(row: SummaryRow) {
  if (row.items.length === 0) return "bg-surface-muted text-muted-foreground";
  if (row.id === "verified") return "bg-[#ecf8f3] text-verify";
  if (row.id === "evidence_backed") return "bg-secondary text-brand";
  return "bg-surface-muted text-text-secondary";
}

function SummaryItems({ row }: Readonly<{ row: SummaryRow }>) {
  return (
    <ul className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
      {row.items.map((item, index) => (
        <li key={item.key} className="inline-flex items-baseline gap-x-1.5">
          {item.href ? (
            // hit-area keeps a 44px target on phones without making the row taller.
            <a
              href={item.href}
              className="hit-area whitespace-nowrap font-medium text-foreground underline decoration-border-strong underline-offset-[3px] transition-colors hover:text-brand hover:decoration-brand focus-visible:rounded-sm"
            >
              {item.text}
            </a>
          ) : (
            <span className="whitespace-nowrap font-medium text-foreground">{item.text}</span>
          )}
          {/* The separator trails its item, so a wrapped list ends a line with it instead of starting one. */}
          {index < row.items.length - 1 ? (
            <span aria-hidden className="text-border-strong">
              ·
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function PassportSummaryPanel({
  summary,
  variant = "inline",
  headingId,
  heading = "Passport summary",
  verifiedAction,
  footer,
  className,
}: Readonly<{
  summary: PassportSummary;
  /** "inline" inside a header card; "card" as its own card (the desktop rail). */
  variant?: "inline" | "card";
  /** Unique per page: the panel can render twice (phone header and desktop rail). */
  headingId: string;
  heading?: string;
  /** Shown under an empty Verified row, for the owner only (for example "Request a check"). */
  verifiedAction?: ReactNode;
  /** A closing line under the rows. */
  footer?: ReactNode;
  className?: string;
}>) {
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        variant === "card"
          ? "rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)]"
          : "rounded-lg border border-border bg-[color-mix(in_srgb,var(--surface-muted)_55%,white)] p-3 sm:p-3.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={headingId} className="type-micro text-foreground">
          {heading}
        </h2>
        <Link
          href={`${TRUST_PATH}#records`}
          className="hit-area text-xs font-medium text-brand underline-offset-4 hover:underline focus-visible:underline"
        >
          How labels work
        </Link>
      </div>
      <ul className="mt-2.5 divide-y divide-border">
        {summary.rows.map((row) => {
          const Icon = TIER_ICON[row.id];
          return (
            <li key={row.id} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
              <span aria-hidden className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full", iconTone(row))}>
                <Icon className="size-3.5" strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1 text-sm leading-6">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold text-foreground">{row.label}</span>
                  {row.count != null ? (
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatCount(row.count)}
                      <span className="sr-only">{row.count === 1 ? " item" : " items"}</span>
                    </span>
                  ) : null}
                </p>
                {row.items.length > 0 ? (
                  <SummaryItems row={row} />
                ) : (
                  <p className="text-muted-foreground">{row.empty}</p>
                )}
                {row.source ? <p className="type-meta mt-0.5">{row.source}</p> : null}
                {row.partial ? <p className="type-meta">More may exist: part of this row could not be loaded.</p> : null}
                {row.id === "verified" && row.items.length === 0 && !summary.demo && verifiedAction ? (
                  <div className="mt-1">{verifiedAction}</div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {summary.missing.length > 0 ? (
        <p role="note" className="mt-3 flex items-start gap-2 border-t border-border pt-2.5 text-xs leading-5 text-text-secondary">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" strokeWidth={1.75} aria-hidden />
          <span>
            <span className="font-medium text-foreground">Incomplete summary.</span> Figures for {humanList(summary.missing)} could
            not be loaded right now, so totals that depend on them are left out.
          </span>
        </p>
      ) : null}
      {footer}
    </section>
  );
}
