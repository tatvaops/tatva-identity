import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BellRing } from "lucide-react";
import { QueryNotice } from "@/components/states/empty-state";
import { NewAlertCard, NoAlertsYet, OpeningAlertList, type AlertCardData } from "@/features/jobs/alerts/alerts-view";
import { GigRow, JobRow, OpeningList } from "@/features/jobs/opening-ui";
import { SignInGate, UtilityHead } from "@/features/search/utility-kit";
import {
  getMyOpeningAlerts,
  lastAlertMatches,
  listRecentAlertMatches,
  loadAlertSuggestions,
  openingAlertsReady,
  openNowForAlerts,
  type AlertListingItem,
  type AlertMatch,
} from "@/lib/data/opening-alerts";
import { loadViewerOpening, prefersGigWork } from "@/lib/data/opening-context";
import { getAuthContext } from "@/lib/data/query";
import {
  alertDraftKeys,
  alertLabel,
  alertScopeLabel,
  alertStartLabel,
  MAX_OPENING_ALERTS,
  OPENING_ALERTS_PATH,
  type OpeningAlert,
  type OpeningAlertDraft,
} from "@/lib/domain/opening-alerts";
import { postedAgo } from "@/lib/domain/posted-ago";

/** Until alerts are switched on and their table exists the page is a 404, and its tab title says so too. */
export async function generateMetadata(): Promise<Metadata> {
  const title = (await openingAlertsReady()) ? "Job alerts" : "Page not found";
  return { title, robots: { index: false, follow: false } };
}

const DAY_MONTH = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** The server's clock for this request, read once so every "ago" on the page agrees. */
function requestClock(): number {
  return Date.now();
}

function ago(iso: string, now: number): string {
  return (postedAgo(iso, now) ?? "").toLowerCase();
}

function draftOf(alert: OpeningAlert): OpeningAlertDraft {
  return { kind: alert.kind, keyword: alert.keyword, place: alert.place, employmentType: alert.employmentType };
}

function listingRow(item: AlertListingItem, now: number, reason?: string, status?: string | null) {
  if (item.kind === "job") {
    return (
      <JobRow
        key={`job:${item.job.id}`}
        job={item.job}
        organisation={item.organisation}
        now={now}
        reason={reason}
        reasonLead="Alert match:"
        status={status}
      />
    );
  }
  return (
    <GigRow
      key={`gig:${item.gig.id}`}
      gig={item.gig}
      organisation={item.organisation}
      now={now}
      reason={reason}
      reasonLead="Alert match:"
      status={status}
    />
  );
}

function matchReason(match: AlertMatch, labels: ReadonlyMap<string, string>, now: number): string {
  const label = match.alertId ? labels.get(match.alertId) : undefined;
  const what = label ? `Matched “${label}”` : "Matched one of your alerts";
  const when = ago(match.matchedAt, now);
  const parts = [what, when, match.notified ? null : "waited here past the daily limit"].filter(Boolean);
  return parts.join(" · ");
}

function SectionHead({ id, title, aside }: Readonly<{ id: string; title: string; aside?: string }>) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 id={id} className="type-section text-foreground">
        {title}
      </h2>
      {aside ? <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{aside}</span> : null}
    </div>
  );
}

export default async function JobAlertsPage() {
  if (!(await openingAlertsReady())) notFound();
  const session = await getAuthContext();
  if (!session.userId) {
    return (
      <SignInGate
        eyebrow="Jobs and gigs"
        title="Job alerts"
        body="Save the work you want and where. When a new job or gig matches, it lands in your notifications."
        next={OPENING_ALERTS_PATH}
        icon={BellRing}
        points={[
          "Save up to 5 job and gig alerts",
          "Get a notification when a new opening matches",
          "Pause or delete an alert any time",
        ]}
        browse={{ href: "/gigs", label: "Browse gigs" }}
      />
    );
  }

  const now = requestClock();
  const [mine, recent, suggestions, viewer] = await Promise.all([
    getMyOpeningAlerts(),
    listRecentAlertMatches(),
    loadAlertSuggestions(),
    loadViewerOpening(),
  ]);
  if (!mine) notFound();
  const alerts = mine.alerts;
  const [last, openNow] = await Promise.all([
    lastAlertMatches(alerts.map((alert) => alert.id)),
    mine.error ? Promise.resolve(null) : openNowForAlerts(alerts),
  ]);

  const labels = new Map(alerts.map((alert) => [alert.id, alertLabel(alert)]));
  const cards: AlertCardData[] = alerts.map((alert) => {
    const lastAt = last.byAlert.get(alert.id);
    let lastLine: string | null;
    if (lastAt) lastLine = `Last match ${ago(lastAt, now)}`;
    else lastLine = last.error ? null : "No matches yet";
    const open = openNow?.get(alert.id) ?? [];
    return {
      id: alert.id,
      draft: draftOf(alert),
      paused: alert.paused,
      label: alertLabel(alert),
      meta: [alertScopeLabel(alert), `Created ${DAY_MONTH.format(new Date(alert.createdAt))}`, lastLine].filter(Boolean).join(" · "),
      openNow: open.length > 0 ? <OpeningList>{open.map((item) => listingRow(item, now))}</OpeningList> : null,
      openNowCount: open.length,
    };
  });

  // One-tap starts for an empty page: the member's own trades, in their city when it is a valid place.
  const prefersGigs = prefersGigWork(viewer);
  const starts = suggestions.work
    .slice(0, 3)
    .map((work) => {
      const draft: OpeningAlertDraft = {
        kind: prefersGigs ? "gig" : "any",
        keyword: work,
        place: suggestions.places[0] ?? null,
        employmentType: null,
      };
      return alertDraftKeys(draft) ? { label: alertStartLabel(draft), draft } : null;
    })
    .filter((start): start is { label: string; draft: OpeningAlertDraft } => start !== null);

  const blank: OpeningAlertDraft = { kind: prefersGigs ? "gig" : "any", keyword: null, place: null, employmentType: null };
  const empty = !mine.error && alerts.length === 0;

  let yourAlerts: ReactNode;
  if (mine.error) yourAlerts = <QueryNotice configured error="Your alerts could not be loaded. Try again in a moment." />;
  else if (empty) yourAlerts = <NoAlertsYet starts={starts} />;
  else yourAlerts = <OpeningAlertList alerts={cards} />;

  let recentMatches: ReactNode;
  if (!recent || recent.error) {
    recentMatches = <QueryNotice configured error="Your recent matches could not be loaded. Try again in a moment." />;
  } else if (recent.matches.length === 0) {
    recentMatches = (
      <p className="rounded-xl border border-dashed border-border-strong px-4 py-3 text-[13px] leading-5 text-text-secondary">
        No matches yet. New openings that match an alert show up here and in your notifications.
      </p>
    );
  } else {
    recentMatches = (
      <OpeningList>
        {recent.matches.map((match) =>
          listingRow(match.listing, now, matchReason(match, labels, now), match.closed ? "Closed" : null),
        )}
      </OpeningList>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <UtilityHead
        eyebrow="Jobs and gigs"
        title="Job alerts"
        body="Save the work you want and where. When a new job or gig matches, it lands in your notifications."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-8">
          <section aria-labelledby="your-alerts-heading">
            <SectionHead
              id="your-alerts-heading"
              title="Your alerts"
              aside={mine.error ? undefined : `${alerts.length} of ${MAX_OPENING_ALERTS}`}
            />
            {yourAlerts}
          </section>

          <section aria-labelledby="recent-matches-heading">
            <SectionHead id="recent-matches-heading" title="Recent matches" />
            <p className="-mt-2 mb-3 text-[13px] leading-5 text-text-secondary">
              At most 5 alert notifications a day. Extra matches wait here.
            </p>
            {recentMatches}
          </section>
        </div>
        {/* Phones: the form comes first while there is nothing else to see. */}
        <aside className={empty ? "max-lg:order-first lg:sticky lg:top-20" : "lg:sticky lg:top-20"}>
          <NewAlertCard initial={blank} suggestions={suggestions} count={alerts.length} />
        </aside>
      </div>
    </div>
  );
}
