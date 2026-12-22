import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Bell } from "lucide-react";
import type { AlertMeState } from "@/features/jobs/alerts/alert-sheet";
import { getMyOpeningAlerts, loadAlertSuggestions, openingAlertsReady } from "@/lib/data/opening-alerts";
import { getAuthContext } from "@/lib/data/query";
import {
  alertLabel,
  findSameAlert,
  MAX_OPENING_ALERTS,
  OPENING_ALERTS_PATH,
  type OpeningAlertDraft,
  type OpeningAlertKind,
} from "@/lib/domain/opening-alerts";
import { cn } from "@/lib/utils";

/*
 * Server side of the "Alert me" controls on the boards, For you and closed
 * listings. Nothing shows until the operator switch is on and the table
 * exists, and nothing when a read fails: the page then looks exactly as it did
 * before, with no button and no error banner.
 */

export type AlertEntryState = {
  state: AlertMeState;
  draft: OpeningAlertDraft;
  suggestions: { work: string[]; places: string[] };
  signInHref: string;
  /** The saved alert that already covers this search, for "Alerts are on for ...". */
  savedLabel: string | null;
};

/** Sign in, then back to `next`: the page the control sits on, with its filters. */
function signInThenBack(next: string): string {
  return `/auth/sign-in?next=${encodeURIComponent(next)}`;
}

/**
 * What an "Alert me" control should show for this search, or null when alerts
 * are off, the table is missing or the member's alerts could not be read.
 */
export async function alertEntryState(
  kind: OpeningAlertKind,
  draft: OpeningAlertDraft | null,
  next: string,
): Promise<AlertEntryState | null> {
  try {
    if (!(await openingAlertsReady())) return null;
    const blank: OpeningAlertDraft = draft ?? { kind, keyword: null, place: null, employmentType: null };
    const session = await getAuthContext();
    if (!session.userId) {
      return { state: "signed-out", draft: blank, suggestions: { work: [], places: [] }, signInHref: signInThenBack(next), savedLabel: null };
    }
    const [mine, suggestions] = await Promise.all([getMyOpeningAlerts(), loadAlertSuggestions()]);
    if (!mine || mine.error) return null;
    const saved = draft ? findSameAlert(mine.alerts, draft) : null;
    let state: AlertMeState = "new";
    if (saved) state = "saved";
    else if (mine.alerts.length >= MAX_OPENING_ALERTS) state = "full";
    return { state, draft: blank, suggestions, signInHref: signInThenBack(next), savedLabel: saved ? alertLabel(saved) : null };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/** Quiet "Job alerts" link for a board's masthead, for signed-in members once alerts are ready. */
export async function JobAlertsLink({ className }: Readonly<{ className?: string }>) {
  try {
    if (!(await openingAlertsReady())) return null;
    const session = await getAuthContext();
    if (!session.userId) return null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
  return (
    <Link
      href={OPENING_ALERTS_PATH}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-text-secondary underline-offset-4 transition-colors duration-150 hover:text-brand hover:underline focus-visible:underline focus-visible:outline-none motion-reduce:transition-none sm:min-h-9",
        className,
      )}
    >
      <Bell aria-hidden className="size-4" />
      Job alerts
    </Link>
  );
}
