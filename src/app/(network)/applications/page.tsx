import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Send } from "lucide-react";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { ApplicationsInbox } from "@/features/jobs/applications-inbox";
import { ApplicationsTracker, type ApplicationTrackerRow } from "@/features/jobs/applications-view";
import { GigsForYou, JobsForYou } from "@/features/jobs/for-you/openings-for-you";
import { Count, SignInGate, UtilityHead, plural } from "@/features/search/utility-kit";
import { getAuthContext } from "@/lib/data/query";
import { APPLICATIONS_TRACKER_FEATURE, applicationTrackerGroup } from "@/lib/domain/application-lifecycle";
import { isGigOccupation } from "@/lib/domain/identiti-routes";
import { isFeatureEnabled } from "@/lib/features/flags";
import { loadApplicationTracker, type ApplicationTrackerLoad } from "./tracker-data";

export const metadata: Metadata = { title: "Your applications" };

/** The row shape of the earlier inbox (posting-applications-tracker off). */
function inboxRow(row: ApplicationTrackerRow) {
  const unavailable = row.opening === "gone" || row.opening === "failed";
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    createdAt: row.createdAt,
    title: row.title,
    href: row.href,
    meta: unavailable
      ? [row.opening === "failed" ? "This opening could not be loaded just now" : "This opening is no longer available"]
      : row.facts,
    closed: row.opening === "closed",
  };
}

/** Which list could not be read, worded for the notice. */
function failureTitle(failed: ApplicationTrackerLoad["failed"]) {
  if (failed.jobs && failed.gigs) return "Your applications could not be loaded";
  return failed.jobs ? "Your job applications could not be loaded" : "Your gig applications could not be loaded";
}

/**
 * A failed read is never drawn as "no applications": the notice says which list
 * is missing, and no count or empty state is built from a partial list.
 */
function ReadNotice({ load }: Readonly<{ load: ApplicationTrackerLoad }>) {
  const failed = load.failed.jobs || load.failed.gigs;
  if (load.configured && !failed) return null;
  return (
    <QueryNotice
      configured={load.configured}
      error={failed ? load.error : null}
      variant="inline"
      title={failureTitle(load.failed)}
    />
  );
}

function NoApplications({ tracker }: Readonly<{ tracker: boolean }>) {
  return (
    <EmptyState
      title="No applications yet"
      body={
        tracker
          ? "You have not applied to a job or gig from this account. When you do, each stage the employer records shows here."
          : "You have not applied to a job or gig from this account. When you do, its status shows here."
      }
      action={
        <>
          <Button asChild variant={tracker ? "default" : "outline"} size="touch">
            <Link href="/jobs">Browse jobs</Link>
          </Button>
          <Button asChild variant="outline" size="touch">
            <Link href="/gigs">Browse gigs</Link>
          </Button>
        </>
      }
    />
  );
}

type PageState = Readonly<{ load: ApplicationTrackerLoad; complete: boolean; empty: boolean }>;

/**
 * posting-applications-tracker on: compact head, In progress and Closed groups, the
 * employer on every card. With no applications yet, openings that fit the member's
 * passport follow the empty state (gigs for gig workers, roles for everyone else).
 */
function TrackerPage({ load, complete, empty, gigWorker }: PageState & Readonly<{ gigWorker: boolean }>) {
  const { rows } = load;
  const active = rows.filter(
    (row) =>
      applicationTrackerGroup({
        status: row.status,
        openingClosed: row.opening === "closed",
        openingGone: row.opening === "gone",
      }) === "active",
  ).length;
  let summary: string | null = null;
  if (!complete) summary = "Jobs and gigs you applied to, with the stage each employer recorded.";
  else if (rows.length > 0) {
    summary =
      active > 0
        ? `${active.toLocaleString("en-IN")} in progress. Employers update the stage here.`
        : "Nothing in progress right now.";
  }
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl">
      <header className="mb-4 flex min-w-0 flex-col gap-3 sm:mb-5 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[1.5rem] font-medium leading-[1.12] tracking-[-0.025em] text-foreground sm:text-[2rem]">
            Your applications
          </h1>
          {summary ? <p className="mt-1 text-sm leading-6 tabular-nums text-text-secondary">{summary}</p> : null}
        </div>
        {empty ? null : (
          <Button asChild variant="outline" size="touch" className="self-start sm:self-auto">
            <Link href="/jobs">Browse jobs</Link>
          </Button>
        )}
      </header>
      <ReadNotice load={load} />
      {empty ? (
        <>
          <NoApplications tracker />
          {/* Streams in after the empty state. Renders nothing when its own switch is off, without a passport, or when its read fails. */}
          <div className="mt-6 empty:hidden sm:mt-8">
            <Suspense fallback={null}>{gigWorker ? <GigsForYou /> : <JobsForYou />}</Suspense>
          </div>
        </>
      ) : null}
      {rows.length > 0 ? <ApplicationsTracker rows={rows} /> : null}
    </div>
  );
}

/** posting-applications-tracker off: the earlier head and inbox, with failed reads reported. */
function InboxPage({ load, complete, empty }: PageState) {
  const rows = load.rows.map(inboxRow);
  const jobCount = rows.filter((row) => row.kind === "job").length;
  const gigCount = rows.length - jobCount;
  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl">
      <UtilityHead
        eyebrow="Applications"
        title="Your applications"
        body={
          complete && rows.length > 0 ? (
            <>
              <Count value={jobCount} /> {plural(jobCount, "job")} and <Count value={gigCount} /> {plural(gigCount, "gig")}{" "}
              you applied to, with the status each organisation last recorded.
            </>
          ) : (
            "Jobs and gigs you apply to land here with the status the organisation recorded."
          )
        }
        action={
          <Button asChild variant={empty ? "default" : "outline"} className="h-11 px-5 sm:h-10">
            <Link href="/jobs">Browse jobs</Link>
          </Button>
        }
      />
      <ReadNotice load={load} />
      {empty ? <NoApplications tracker={false} /> : null}
      {rows.length > 0 ? <ApplicationsInbox rows={rows} /> : null}
    </div>
  );
}

export default async function ApplicationsPage() {
  const [session, tracker] = await Promise.all([getAuthContext(), isFeatureEnabled(APPLICATIONS_TRACKER_FEATURE)]);
  // The proxy already sends signed-out visitors to sign-in; this is the page's own check.
  if (!session.userId) {
    return (
      <SignInGate
        eyebrow="Applications"
        title="Your applications"
        body="Every job and gig you applied to, with the status the organisation recorded."
        next="/applications"
        icon={Send}
        points={[
          "Where each application stands: applied, reviewed, shortlisted, interview or selected",
          "The date you applied and a link back to the opening",
          "Withdraw an application while it is still open",
        ]}
        browse={{ href: "/jobs", label: "Browse jobs" }}
      />
    );
  }
  const load = await loadApplicationTracker(session.userId, { employers: tracker });
  // Counts and the empty state only when both lists were read.
  const complete = load.configured && !load.failed.jobs && !load.failed.gigs;
  const empty = complete && load.rows.length === 0;
  return tracker ? (
    <TrackerPage
      load={load}
      complete={complete}
      empty={empty}
      gigWorker={isGigOccupation(session.profile?.occupationMode)}
    />
  ) : (
    <InboxPage load={load} complete={complete} empty={empty} />
  );
}
