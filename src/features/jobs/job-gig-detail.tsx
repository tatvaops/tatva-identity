"use client";

import { DemoBadge } from "@/components/identity/demo-badge";
import { useRouter } from "next/navigation";
import { useTransition, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  Briefcase,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Clock,
  EyeOff,
  Hammer,
  Hourglass,
  MapPin,
  Navigation,
  Users,
  Wallet,
} from "lucide-react";
import { SafeMediaImg } from "@/components/identity/media-photo";
import { OrgMonogram } from "@/components/identity/visuals";
import {
  GigRow,
  JobRow,
  OPENING_CARD,
  OPENING_PATTERN,
  OpeningList,
  PostedByCard,
  type OpeningOrg,
} from "@/features/jobs/opening-ui";
import { MASTHEAD_TITLE } from "@/features/identiti/directory-masthead";
import { StickyApplyBar } from "@/features/jobs/sticky-apply-bar";
import { publicMediaUrl } from "@/lib/media/public-url";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useSession } from "@/components/providers/session-provider";
import { applyToGig, applyToJob } from "@/lib/actions/network";
import { closeGigPost, closeJobPost, reopenGigPost, reopenJobPost } from "@/lib/actions/opportunity";
import type { ActionResult } from "@/lib/actions/shared";
import { SaveButton } from "@/components/identity/save-button";
import {
  HIRING_PIPELINE_FEATURE,
  applicantStatusLabel,
  applicationStageSummary,
  normalizeApplicationStatus,
  type ApplicationStageCounts,
} from "@/lib/domain/application-lifecycle";
import { ShareJobButton } from "@/features/jobs/share-job-button";
import type { AlertEntryState } from "@/features/jobs/alerts/alert-entry";
import { AlertMeButton } from "@/features/jobs/alerts/alert-sheet";
import { alertInviteLine, alertLabel, OPENING_ALERTS_PATH } from "@/lib/domain/opening-alerts";
import { OpeningFitNote } from "@/features/jobs/opening-fit-note";
import { RememberOpening } from "@/features/jobs/recent-openings";
import { ReportEntityButton } from "@/components/identity/safety-actions";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { gigFacts, jobFacts, keepTimesWhole, openingPosterable } from "@/lib/domain/opening-facts";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import { postedAgo } from "@/lib/domain/posted-ago";
import { cn } from "@/lib/utils";
import { sharedLabels, type OpeningComparison } from "@/lib/domain/opening-fit";
import type { GigPost, JobPost, NetworkProject, Organisation } from "@/lib/types/identity";

/** 44px tap targets on phones, compact on larger screens. */
const TAP = "h-11 sm:h-10";

type ListingState = "open" | "closed" | "full" | "applied";

function listingState(input: { closedAt: string | null; seats?: number | null; appliedStatus: string | null }): ListingState {
  if (input.appliedStatus && input.appliedStatus !== "withdrawn") return "applied";
  if (input.closedAt) return "closed";
  if (input.seats === 0) return "full";
  return "open";
}

/**
 * Where the listing itself stands, whoever is looking: an applicant to a gig
 * whose seats are all taken sees "All seats filled", not "Open".
 */
function StatusBadge({ closed, full = false }: { closed: boolean; full?: boolean }) {
  if (closed) return <Badge variant="muted">Closed</Badge>;
  if (full) return <Badge variant="warning">All seats filled</Badge>;
  return <Badge variant="success">Open</Badge>;
}

/**
 * The viewer’s own application on the opening header, in the applicant’s words
 * ("Not taken forward", not "Rejected"): brand while it moves, success once
 * selected, neutral once it has ended.
 */
function AppliedBadge({ status }: { status: string }) {
  const current = normalizeApplicationStatus(status);
  let variant: "brand" | "success" | "neutral" = "brand";
  if (current === "accepted") variant = "success";
  else if (current === "rejected" || current === "withdrawn") variant = "neutral";
  return <Badge variant={variant}>{applicantStatusLabel(status)}</Badge>;
}

/** One honest sentence describing where this listing stands for the viewer. */
function StatusLine({
  state,
  noun,
  appliedStatus,
  className,
}: {
  state: ListingState;
  noun: "job" | "gig";
  appliedStatus: string | null;
  className?: string;
}) {
  if (state === "applied" && appliedStatus) {
    // The stage is said once: a new application ("Applied") is just "You applied". The card's heading already says "Your application".
    const submitted = normalizeApplicationStatus(appliedStatus) === "submitted";
    return (
      <p className={cn("text-sm leading-6 text-text-secondary", className)}>
        {submitted ? (
          "You applied."
        ) : (
          <>
            Status: <span className="font-medium text-foreground">{applicantStatusLabel(appliedStatus)}</span>.
          </>
        )}{" "}
        <Link
          href="/applications"
          className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          Track it in Applications
        </Link>
      </p>
    );
  }
  if (state === "closed") {
    return (
      <p className={cn("text-sm leading-6 text-text-secondary", className)}>
        This {noun} is closed and is not accepting new applications.
      </p>
    );
  }
  if (state === "full") {
    return (
      <p className={cn("text-sm leading-6 text-text-secondary", className)}>
        Every seat on this gig is filled, so it is not accepting new applications.
      </p>
    );
  }
  return null;
}

/**
 * Under a closed or full listing's message: an alert for the next one like it
 * ("Get alerts for new Mason gigs in Pune"), or that the alert is already on.
 * At the limit of 5 alerts it stays out of the way.
 */
function NextOneAlert({ entry, kind }: { entry: AlertEntryState; kind: ListingNoun }) {
  if (entry.state === "full") return null;
  if (entry.state === "saved") {
    return (
      <p className="flex flex-wrap items-center gap-x-2 text-[13px] leading-5 text-text-secondary">
        <span className="inline-flex min-w-0 items-center gap-1.5 py-1">
          <BellRing aria-hidden className="size-4 shrink-0 text-brand" />
          <span className="min-w-0">
            Alerts are on for <span className="font-medium text-foreground">{entry.savedLabel ?? alertLabel(entry.draft)}</span>
          </span>
        </span>
        <Link
          href={OPENING_ALERTS_PATH}
          className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
        >
          Manage alerts
        </Link>
      </p>
    );
  }
  return (
    <div className="rounded-lg border border-brand/10 bg-[color-mix(in_srgb,var(--brand)_4%,white)] p-3">
      <p className="flex items-start gap-1.5 text-[13px] leading-5 text-text-secondary">
        <Bell aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
        <span className="min-w-0">{alertInviteLine(entry.draft, kind)}</span>
      </p>
      <AlertMeButton
        state={entry.state}
        draft={entry.draft}
        suggestions={entry.suggestions}
        signInHref={entry.signInHref}
        className={cn(TAP, "mt-2.5 w-full")}
      />
    </div>
  );
}

function ApplyButton({
  state,
  signedIn,
  pending,
  label,
  signInHref,
  onApply,
  className,
}: {
  state: ListingState;
  signedIn: boolean;
  pending: boolean;
  label: string;
  signInHref: string;
  onApply: () => void;
  className?: string;
}) {
  if (state !== "open") return null;
  if (!signedIn) {
    return (
      <Button className={cn(TAP, "w-full", className)} asChild>
        <Link href={signInHref}>Sign in to apply</Link>
      </Button>
    );
  }
  return (
    <Button className={cn(TAP, "w-full", className)} disabled={pending} aria-busy={pending} onClick={onApply}>
      {pending ? "Submitting…" : label}
    </Button>
  );
}

function panelTitle(state: ListingState) {
  if (state === "applied") return "Your application";
  if (state === "closed") return "Applications closed";
  if (state === "full") return "Seats filled";
  return "Apply";
}

function ErrorLine({ error, className }: { error: string | null; className?: string }) {
  if (!error) return null;
  return (
    <p className={cn("text-sm text-destructive", className)} role="alert">
      {error}
    </p>
  );
}

/** The inline apply card below the header (phones and tablets) and a marker after the content. They tell the sticky bar when to stay away. */
const INLINE_APPLY_ID = "opening-apply";
const PAGE_END_ID = "opening-end";

type FactItem = { icon: ReactNode; label: string; value: string };

/**
 * Column span that lets the last fact fill what is left of its row, so the grid
 * never ends in an empty cell: two columns below md, four from md up.
 */
function lastFactSpan(count: number) {
  const phone = count % 2 === 1 ? "col-span-2" : "col-span-1";
  const left = count % 4;
  const wide = left === 0 ? "md:col-span-1" : left === 1 ? "md:col-span-4" : left === 2 ? "md:col-span-3" : "md:col-span-2";
  return `${phone} ${wide}`;
}

function Fact({ icon, label, value, className }: FactItem & { className?: string }) {
  return (
    <div
      className={cn(
        "-mb-px -mr-px flex min-w-0 items-start gap-2.5 border-b border-r border-border px-4 py-3 sm:px-5 sm:py-3.5",
        className,
      )}
    >
      <span className="mt-0.5 text-muted-foreground [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-[13px] leading-5 text-muted-foreground">{label}</dt>
        {/* Balanced, with each time kept whole, so a wrapped value reads "Night, 8 pm / to 4 am" and never leaves one word on a line. */}
        <dd className="break-words text-balance text-sm font-semibold tabular-nums text-foreground">{keepTimesWhole(value)}</dd>
      </div>
    </div>
  );
}

/**
 * Header card: the organisation's real cover photo when the record has one
 * (otherwise a quiet grid, never text on art), its logo, the title and the key
 * facts grid.
 */
function OpeningHeader({
  organisation,
  employerHref,
  eyebrowFallback,
  title,
  meta,
  badges,
  facts,
}: {
  organisation: Organisation | null;
  employerHref: string | null;
  eyebrowFallback: string;
  title: string;
  meta: (string | null | undefined)[];
  badges: ReactNode;
  facts: FactItem[];
}) {
  const cover = publicMediaUrl(organisation?.coverPath);
  const metaItems = meta.filter((item): item is string => Boolean(item));
  return (
    <header className={cn(OPENING_CARD, "overflow-hidden")}>
      <div className={cn("relative", OPENING_PATTERN, cover ? "h-28 sm:h-40" : "h-14 sm:h-16")} aria-hidden>
        {cover ? <SafeMediaImg src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
      </div>
      <div className="px-4 pb-4 sm:px-6 sm:pb-5">
        <div className="-mt-7 flex items-end justify-between gap-3">
          <OrgMonogram
            name={organisation?.name}
            src={organisation?.logoPath}
            size={56}
            className="shadow-[0_0_0_4px_white,0_1px_3px_rgba(15,23,42,0.12)]"
          />
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 pb-0.5">{badges}</div>
        </div>
        <p className="mt-3 text-[13px] font-medium leading-5 text-text-secondary">
          {employerHref && organisation ? (
            <Link
              href={employerHref}
              className="inline-flex min-h-11 items-center text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
            >
              {organisation.name}
            </Link>
          ) : (
            eyebrowFallback
          )}
        </p>
        <h1 className={cn(MASTHEAD_TITLE, "max-w-3xl sm:mt-1")}>
          {title}
        </h1>
        {metaItems.length > 0 ? (
          <p className="mt-2 text-[13px] leading-5 text-muted-foreground">{metaItems.join(" · ")}</p>
        ) : null}
      </div>
      {facts.length > 0 ? (
        <dl className="grid grid-cols-2 overflow-hidden border-t border-border md:grid-cols-4">
          {facts.map((fact, index) => (
            <Fact key={fact.label} {...fact} className={index === facts.length - 1 ? lastFactSpan(facts.length) : undefined} />
          ))}
        </dl>
      ) : null}
    </header>
  );
}

function ProseSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="px-4 py-5 sm:px-6 sm:py-6">
      <h2 className="type-section text-foreground sm:text-xl">{title}</h2>
      <div className="mt-2.5 max-w-[68ch] text-[15px] leading-7 text-foreground">{children}</div>
    </section>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span className="mt-[0.7rem] size-1.5 shrink-0 rounded-full bg-border-strong" aria-hidden />
          <span className="min-w-0 break-words">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function ManageTools({ children }: { children: ReactNode }) {
  return (
    <div className="border-t border-border pt-4">
      <p className="type-micro">Manage listing</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2">{children}</div>
    </div>
  );
}

/** What the manage panel shows to the people who run a listing. */
export type ListingManageFacts = {
  /** Applications per stage, from the live rows. Null when they could not be read: no numbers are shown then. */
  counts: ApplicationStageCounts | null;
};

type ListingNoun = "job" | "gig";

const CLOSE_COPY: Record<ListingNoun, { title: string; body: string; done: string }> = {
  job: {
    title: "Close this job?",
    body: "It comes off the jobs board and stops taking applications. Applicants keep their stage, and you can reopen it from this page.",
    done: "Job closed",
  },
  gig: {
    title: "Close this gig?",
    body: "It comes off the gigs board and stops taking applications. Applicants keep their stage, and you can reopen it from this page.",
    done: "Gig closed",
  },
};

/** Closing takes a listing off the board for every applicant, so it is confirmed first. */
function CloseListingButton({
  noun,
  close,
  className,
  variant = "outline",
}: {
  noun: ListingNoun;
  /** Runs the close; a returned string is the error to show in the dialog. */
  close: () => Promise<string | null>;
  className?: string;
  variant?: "outline" | "ghost";
}) {
  const copy = CLOSE_COPY[noun];
  return (
    <ConfirmAction
      title={copy.title}
      body={copy.body}
      confirmLabel={`Close ${noun}`}
      cancelLabel={`Keep ${noun} open`}
      pendingLabel="Closing…"
      successToast={copy.done}
      refreshOnSuccess
      onConfirm={close}
    >
      <Button type="button" variant={variant} className={className}>
        Close {noun}
      </Button>
    </ConfirmAction>
  );
}

/**
 * Shown to staff when the public cannot open the listing (the platform took it
 * down, or its organisation is hidden): the link and posters would not open for
 * anyone else, so posters are not offered.
 */
function HiddenFromPublicNote({ noun }: { noun: ListingNoun }) {
  return (
    <p className="flex gap-2 rounded-lg bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-text-secondary" role="note">
      <EyeOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span>
        Hidden from the public. Only your team can open this {noun}, so its link and posters will not open for anyone
        else.
      </span>
    </p>
  );
}

/** The live applicant count and where they stand ("Applied 1 · Shortlisted 1"). */
function ApplicantCounts({ counts }: { counts: ApplicationStageCounts }) {
  if (counts.total === 0) {
    return (
      <p className="text-sm leading-6 text-text-secondary">
        No applicants yet. People who apply with their IDENTITI passport show up here.
      </p>
    );
  }
  const summary = applicationStageSummary(counts);
  return (
    <div>
      <p className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
          {counts.total.toLocaleString("en-IN")}
        </span>
        <span className="text-sm text-text-secondary">{counts.total === 1 ? "applicant" : "applicants"}</span>
      </p>
      {summary ? <p className="mt-0.5 text-[13px] leading-5 tabular-nums text-muted-foreground">{summary}</p> : null}
    </div>
  );
}

/**
 * posting-hiring-pipeline: the panel the people who run a listing see instead
 * of Apply. Real applicant counts by stage, Review applicants as the one primary
 * action, then Edit, Share and Close (confirmed).
 */
function ManageListingPanel({
  noun,
  listingId,
  title,
  closed,
  counts,
  posterable,
  hiddenFromPublic,
  pending,
  error,
  onReopen,
  close,
}: {
  noun: ListingNoun;
  listingId: string;
  title: string;
  closed: boolean;
  counts: ApplicationStageCounts | null;
  posterable: boolean;
  hiddenFromPublic: boolean;
  pending: boolean;
  error: string | null;
  onReopen: () => void;
  close: () => Promise<string | null>;
}) {
  const base = noun === "job" ? `/jobs/${listingId}` : `/gigs/${listingId}`;
  return (
    <div className={PANEL}>
      <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">Manage listing</h2>
      {counts ? <ApplicantCounts counts={counts} /> : null}
      <Button asChild size="touch" className="w-full">
        <Link href={`${base}/applications`}>
          <Users aria-hidden />
          Review applicants
        </Link>
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="outline" size="touch">
          <Link href={`${base}/edit`}>Edit {noun}</Link>
        </Button>
        <ShareJobButton jobId={listingId} title={title} kind={noun} posterable={posterable} className="h-11 px-4 sm:h-9 sm:px-3.5" />
      </div>
      {closed ? (
        <Button type="button" variant="outline" size="touch" className="w-full" disabled={pending} aria-busy={pending || undefined} onClick={onReopen}>
          {pending ? "Reopening…" : `Reopen ${noun}`}
        </Button>
      ) : (
        <CloseListingButton noun={noun} close={close} variant="ghost" className="h-11 w-full sm:h-9" />
      )}
      {hiddenFromPublic ? <HiddenFromPublicNote noun={noun} /> : null}
      <ErrorLine error={error} />
    </div>
  );
}

/** The site project a gig is attached to, with its real cover photo when the record has one. */
function SiteProjectCard({ project }: { project: NetworkProject }) {
  const cover = publicMediaUrl(project.coverImageUrl);
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  return (
    <section className={cn(OPENING_CARD, "group relative overflow-hidden")} aria-label="Site project">
      {cover ? (
        <div className={cn("relative aspect-[16/10]", OPENING_PATTERN)}>
          <SafeMediaImg src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
        </div>
      ) : null}
      <div className="flex items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <h2 className="type-micro text-brand">Site project</h2>
          <Link
            href={`/projects/${project.slug}`}
            className="mt-1.5 block break-words text-[15px] font-semibold leading-snug text-foreground outline-none after:absolute after:inset-0 after:content-[''] group-hover:text-brand focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {project.name}
          </Link>
          {place || project.type ? (
            <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{[place, project.type].filter(Boolean).join(" · ")}</p>
          ) : null}
          <div className="mt-1 empty:hidden">
            <DemoBadge id={project.id} />
          </div>
        </div>
        <ChevronRight aria-hidden className="mt-1 size-4 shrink-0 text-border-strong group-hover:text-brand" />
      </div>
    </section>
  );
}

const PANEL = cn(OPENING_CARD, "space-y-3 p-4");
const BODY_CARD = cn(OPENING_CARD, "min-w-0 divide-y divide-border");

const EMPTY_COMPARISON: OpeningComparison = {
  signedIn: false,
  hasProfile: false,
  skillsKnown: true,
  viewerSkillCount: 0,
  listingLabelCount: 0,
  sharedLabels: [],
  sameCity: false,
};

export function JobDetail({
  job,
  organisation,
  similar,
  saved = false,
  canManage = false,
  appliedStatus = null,
  comparison = EMPTY_COMPARISON,
  similarSharesSkills = false,
  passportSkills = [],
  organisationNames = {},
  organisations = {},
  manage = null,
  publiclyVisible = null,
  now,
  alertSuggestion = null,
}: {
  job: JobPost;
  organisation: Organisation | null;
  similar: JobPost[];
  saved?: boolean;
  canManage?: boolean;
  appliedStatus?: string | null;
  comparison?: OpeningComparison;
  /** True when the related list was ordered by skills this role also names. */
  similarSharesSkills?: boolean;
  /** Skill names from the signed-in passport. Empty when signed out or unknown. */
  passportSkills?: string[];
  organisationNames?: Record<string, string>;
  /** Logo and name for the organisations behind the related roles, keyed by organisation id. */
  organisations?: Record<string, OpeningOrg>;
  /** For the people who manage this job: live applicant counts for the manage panel. */
  manage?: ListingManageFacts | null;
  /** Whether a signed-out visitor can open this job. Only checked for managers; null when unknown. */
  publiclyVisible?: boolean | null;
  /** The server's clock at render, so "Posted ... ago" reads the same on the server and at hydration. */
  now: number;
  /** For a closed job, once job alerts are ready: an alert for the next role like it. */
  alertSuggestion?: AlertEntryState | null;
}) {
  const { userId } = useSession();
  const router = useRouter();
  const pipeline = useFeature(HIRING_PIPELINE_FEATURE);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const state = listingState({ closedAt: job.closedAt, appliedStatus });
  const applyLabel = "Apply";
  const signInHref = `/auth/sign-in?next=/jobs/${job.id}`;
  // The people who run this job see the manage panel instead of Apply, Save, Report and the passport comparison.
  const managing = canManage && pipeline;
  const hiddenFromPublic = canManage && publiclyVisible === false;
  // The poster route reads as a signed-out visitor: a listing the public cannot open would download a 404.
  const posterable = openingPosterable(job, organisation?.name) && !hiddenFromPublic;
  /** Clears the last error first, so a failure never outlives a later success. */
  const run = (action: () => Promise<ActionResult>) => {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  };
  const apply = () => run(() => applyToJob(job.id));
  const reopen = () => run(() => reopenJobPost(job.id));
  const close = async () => {
    setError(null);
    const result = await closeJobPost(job.id);
    return result.ok ? null : result.error;
  };

  // Seed filler ("Demonstration band") is dropped here; only real values are printed.
  const shown = jobFacts(job);
  const factRows: (FactItem | null)[] = [
    shown.city ? { icon: <MapPin />, label: "Location", value: shown.city } : null,
    { icon: <Briefcase />, label: "Type", value: employmentTypeLabel(job.employmentType) },
    shown.experience ? { icon: <Clock />, label: "Experience", value: shown.experience } : null,
    shown.pay ? { icon: <Wallet />, label: "Pay", value: shown.pay } : null,
  ];
  const facts = factRows.filter((row): row is FactItem => row !== null);

  const panel = managing ? (
    <ManageListingPanel
      noun="job"
      listingId={job.id}
      title={job.title}
      closed={Boolean(job.closedAt)}
      counts={manage?.counts ?? null}
      posterable={posterable}
      hiddenFromPublic={hiddenFromPublic}
      pending={pending}
      error={error}
      onReopen={reopen}
      close={close}
    />
  ) : (
    <div className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">{panelTitle(state)}</h2>
      </div>
      {shown.pay ? (
        <p className="break-words text-xl font-semibold tabular-nums tracking-tight text-foreground">{shown.pay}</p>
      ) : null}
      {state === "open" ? (
        <p className="text-sm leading-6 text-text-secondary">
          {userId
            ? "The employer sees your public IDENTITI passport when you apply."
            : "Sign in with your IDENTITI passport to apply."}
        </p>
      ) : (
        <>
          <StatusLine state={state} noun="job" appliedStatus={appliedStatus} />
          {alertSuggestion && state === "closed" ? <NextOneAlert entry={alertSuggestion} kind="job" /> : null}
        </>
      )}
      <ApplyButton
        state={state}
        signedIn={Boolean(userId)}
        pending={pending}
        label={applyLabel}
        signInHref={signInHref}
        onApply={apply}
      />
      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        {userId ? <SaveButton kind="job" id={job.id} saved={saved} className={TAP} /> : null}
        <ShareJobButton jobId={job.id} title={job.title} posterable={posterable} className={TAP} />
      </div>
      {userId ? <ReportEntityButton entityKind="job" entityId={job.id} label="Report this role" /> : null}
      {canManage ? (
        <ManageTools>
          <Button variant="outline" className={TAP} asChild>
            <Link href={`/jobs/${job.id}/edit`}>Edit job</Link>
          </Button>
          <Button variant="outline" className={TAP} asChild>
            <Link href={`/jobs/${job.id}/applications`}>Applications</Link>
          </Button>
          {!job.closedAt ? (
            <CloseListingButton noun="job" close={close} className={cn(TAP, "col-span-2")} />
          ) : (
            <Button variant="outline" className={cn(TAP, "col-span-2")} disabled={pending} onClick={reopen}>
              Reopen job
            </Button>
          )}
          {hiddenFromPublic ? (
            <div className="col-span-2">
              <HiddenFromPublicNote noun="job" />
            </div>
          ) : null}
        </ManageTools>
      ) : null}
      <ErrorLine error={error} />
    </div>
  );

  const posted = postedAgo(job.createdAt, now);
  const employerHref = organisation ? brandPublicHref(organisation.passportKind, organisation.slug) : null;

  return (
    <div className="content-wrap">
      <RememberOpening id={job.id} title={job.title} href={`/jobs/${job.id}`} kind="job" place={shown.city} />
      <nav aria-label="Breadcrumb" className="mb-3">
        <Link
          href="/jobs"
          className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-text-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
        >
          <ChevronRight aria-hidden className="size-3.5 rotate-180" />
          All jobs
        </Link>
      </nav>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
        <div className="min-w-0 space-y-4">
          <OpeningHeader
            organisation={organisation}
            employerHref={employerHref}
            eyebrowFallback="Open role"
            title={job.title}
            meta={[posted ? `Posted ${posted.toLowerCase()}` : null, shown.city, employmentTypeLabel(job.employmentType)]}
            badges={
              <>
                <DemoBadge id={job.id} />
                <StatusBadge closed={Boolean(job.closedAt)} />
                {state === "applied" && appliedStatus ? (
                  <AppliedBadge status={appliedStatus} />
                ) : null}
              </>
            }
            facts={facts}
          />
          <div id={INLINE_APPLY_ID} className="scroll-mt-20 lg:hidden">
            {panel}
          </div>
          {managing ? null : <OpeningFitNote comparison={comparison} noun="role" />}
          <article className={BODY_CARD}>
            <ProseSection title="Overview">
              {job.description ? (
                <p className="whitespace-pre-line break-words">{job.description}</p>
              ) : (
                <p className="text-muted-foreground">The organisation has not added an overview yet.</p>
              )}
            </ProseSection>
            {job.responsibilities.length > 0 && (
              <ProseSection title="Responsibilities">
                <BulletList items={job.responsibilities} />
              </ProseSection>
            )}
            {job.requirements.length > 0 && (
              <ProseSection title="Requirements">
                <BulletList items={job.requirements} />
              </ProseSection>
            )}
            {job.skills.length > 0 && (
              <ProseSection title="Skills">
                <ul className="flex flex-wrap gap-2">
                  {job.skills.map((skill) => {
                    // The people who run the job are not comparing it with their own passport.
                    const onPassport = !managing && comparison.sharedLabels.includes(skill);
                    return (
                      <li key={skill}>
                        <Link
                          href={`/search?q=${encodeURIComponent(skill)}&type=jobs`}
                          className={cn(
                            "inline-flex min-h-11 items-center rounded-lg border bg-white px-3 text-sm text-foreground transition-colors duration-150 ease-out hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none lg:min-h-9",
                            onPassport ? "border-brand text-brand" : "border-border",
                          )}
                        >
                          {skill}
                          {onPassport ? <span className="sr-only">, on your passport</span> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </ProseSection>
            )}
          </article>
          {organisation ? <PostedByCard organisation={organisation} className="lg:hidden" /> : null}
          {similar.length > 0 ? (
            <section aria-labelledby="other-roles">
              <p className="type-micro mb-1 text-brand">More openings</p>
              <h2 id="other-roles" className="type-section text-foreground sm:text-xl">
                Other open roles
              </h2>
              {similarSharesSkills ? (
                <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                  Listed first when they name a skill this role also names. This is not a match score.
                </p>
              ) : null}
              <OpeningList className="mt-3">
                {similar.map((j) => (
                  <JobRow
                    key={j.id}
                    job={j}
                    organisation={organisations[j.organisationId]}
                    organisationName={organisationNames[j.organisationId]}
                    sharedSkills={sharedLabels(passportSkills, j.skills)}
                    now={now}
                  />
                ))}
              </OpeningList>
            </section>
          ) : null}
        </div>
        <aside className="hidden min-w-0 lg:block" aria-label={managing ? "Manage listing" : "Apply"}>
          <div className="space-y-4 lg:sticky lg:top-24">
            {panel}
            {organisation ? <PostedByCard organisation={organisation} /> : null}
          </div>
        </aside>
      </div>

      <div id={PAGE_END_ID} aria-hidden className="h-px" />
      {state === "open" && !managing ? (
        <StickyApplyBar inlineId={INLINE_APPLY_ID} endId={PAGE_END_ID} notice={error ? <ErrorLine error={error} /> : null}>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{job.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[organisation?.name, shown.pay].filter(Boolean).join(" · ") || "Open role"}
            </p>
          </div>
          <ApplyButton
            state={state}
            signedIn={Boolean(userId)}
            pending={pending}
            label={applyLabel}
            signInHref={signInHref}
            onApply={apply}
            className="w-auto shrink-0 px-5"
          />
        </StickyApplyBar>
      ) : null}
    </div>
  );
}

export function GigDetail({
  gig,
  organisation,
  saved = false,
  canManage = false,
  appliedStatus = null,
  comparison = EMPTY_COMPARISON,
  project = null,
  similar = [],
  organisations = {},
  manage = null,
  publiclyVisible = null,
  now,
  alertSuggestion = null,
}: {
  gig: GigPost;
  organisation: Organisation | null;
  saved?: boolean;
  canManage?: boolean;
  appliedStatus?: string | null;
  comparison?: OpeningComparison;
  /** The site project this gig is attached to, when the gig names one. */
  project?: NetworkProject | null;
  /** Other open gigs, newest first. */
  similar?: GigPost[];
  /** Logo and name for the organisations behind the other gigs, keyed by organisation id. */
  organisations?: Record<string, OpeningOrg>;
  /** For the people who manage this gig: live applicant counts for the manage panel. */
  manage?: ListingManageFacts | null;
  /** Whether a signed-out visitor can open this gig. Only checked for managers; null when unknown. */
  publiclyVisible?: boolean | null;
  /** The server's clock at render, so "Posted ... ago" reads the same on the server and at hydration. */
  now: number;
  /** For a closed or full gig, once job alerts are ready: an alert for the next gig like it. */
  alertSuggestion?: AlertEntryState | null;
}) {
  const { userId } = useSession();
  const router = useRouter();
  const pipeline = useFeature(HIRING_PIPELINE_FEATURE);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const state = listingState({ closedAt: gig.closedAt, seats: gig.seats, appliedStatus });
  const signInHref = `/auth/sign-in?next=/gigs/${gig.id}`;
  // The people who run this gig see the manage panel instead of Apply, Save, Report and the passport comparison.
  const managing = canManage && pipeline;
  const hiddenFromPublic = canManage && publiclyVisible === false;
  // The poster route reads as a signed-out visitor: a listing the public cannot open would download a 404.
  const posterable = openingPosterable(gig, organisation?.name) && !hiddenFromPublic;
  /** Clears the last error first, so a failure never outlives a later success. */
  const run = (action: () => Promise<ActionResult>) => {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  };
  const apply = () => run(() => applyToGig(gig.id));
  const reopen = () => run(() => reopenGigPost(gig.id));
  const close = async () => {
    setError(null);
    const result = await closeGigPost(gig.id);
    return result.ok ? null : result.error;
  };
  // Seed filler ("Demonstration pay label", "Next demonstration window") is dropped here.
  const shown = gigFacts(gig);
  const seatsLabel = shown.seats;
  const factRows: (FactItem | null)[] = [
    shown.pay ? { icon: <Wallet />, label: "Pay", value: shown.pay } : null,
    shown.start ? { icon: <CalendarDays />, label: "When", value: shown.start } : null,
    shown.shift ? { icon: <CalendarClock />, label: "Shift", value: shown.shift } : null,
    shown.duration ? { icon: <Hourglass />, label: "Duration", value: shown.duration } : null,
    shown.site ? { icon: <MapPin />, label: "Site", value: shown.site } : null,
    gig.distanceKm != null ? { icon: <Navigation />, label: "Distance", value: `${gig.distanceKm} km` } : null,
    seatsLabel ? { icon: <Users />, label: "Seats", value: seatsLabel } : null,
    shown.trade ? { icon: <Hammer />, label: "Trade", value: shown.trade } : null,
  ];
  const facts = factRows.filter((row): row is FactItem => row !== null);

  const panel = managing ? (
    <ManageListingPanel
      noun="gig"
      listingId={gig.id}
      title={gig.title}
      closed={Boolean(gig.closedAt)}
      counts={manage?.counts ?? null}
      posterable={posterable}
      hiddenFromPublic={hiddenFromPublic}
      pending={pending}
      error={error}
      onReopen={reopen}
      close={close}
    />
  ) : (
    <div className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-[-0.015em] text-foreground">{panelTitle(state)}</h2>
        {seatsLabel && !gig.closedAt && !shown.full ? <Badge variant="outline">{seatsLabel}</Badge> : null}
      </div>
      {shown.pay ? (
        <p className="break-words text-xl font-semibold tabular-nums tracking-tight text-foreground">{shown.pay}</p>
      ) : null}
      {state === "open" ? (
        <p className="text-sm leading-6 text-text-secondary">
          {userId
            ? "The organisation sees your public IDENTITI passport when you apply."
            : "Sign in with your IDENTITI passport to apply."}
        </p>
      ) : (
        <>
          <StatusLine state={state} noun="gig" appliedStatus={appliedStatus} />
          {alertSuggestion && (state === "closed" || state === "full") ? (
            <NextOneAlert entry={alertSuggestion} kind="gig" />
          ) : null}
        </>
      )}
      <ApplyButton
        state={state}
        signedIn={Boolean(userId)}
        pending={pending}
        label="Apply"
        signInHref={signInHref}
        onApply={apply}
      />
      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        {userId ? <SaveButton kind="gig" id={gig.id} saved={saved} className={TAP} /> : null}
        <ShareJobButton jobId={gig.id} title={gig.title} kind="gig" posterable={posterable} className={TAP} />
      </div>
      {userId ? <ReportEntityButton entityKind="gig" entityId={gig.id} label="Report this gig" /> : null}
      {canManage ? (
        <ManageTools>
          <Button variant="outline" className={TAP} asChild>
            <Link href={`/gigs/${gig.id}/edit`}>Edit gig</Link>
          </Button>
          <Button variant="outline" className={TAP} asChild>
            <Link href={`/gigs/${gig.id}/applications`}>Applications</Link>
          </Button>
          {!gig.closedAt ? (
            <CloseListingButton noun="gig" close={close} className={cn(TAP, "col-span-2")} />
          ) : (
            <Button variant="outline" className={cn(TAP, "col-span-2")} disabled={pending} onClick={reopen}>
              Reopen gig
            </Button>
          )}
          {hiddenFromPublic ? (
            <div className="col-span-2">
              <HiddenFromPublicNote noun="gig" />
            </div>
          ) : null}
        </ManageTools>
      ) : null}
      <ErrorLine error={error} />
    </div>
  );

  const posted = postedAgo(gig.createdAt, now);
  const employerHref = organisation ? brandPublicHref(organisation.passportKind, organisation.slug) : null;

  return (
    <div className="content-wrap">
      <RememberOpening id={gig.id} title={gig.title} href={`/gigs/${gig.id}`} kind="gig" place={shown.site} />
      <nav aria-label="Breadcrumb" className="mb-3">
        <Link
          href="/gigs"
          className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-text-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
        >
          <ChevronRight aria-hidden className="size-3.5 rotate-180" />
          All gigs
        </Link>
      </nav>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
        <div className="min-w-0 space-y-4">
          <OpeningHeader
            organisation={organisation}
            employerHref={employerHref}
            eyebrowFallback="Open gig"
            title={gig.title}
            meta={[posted ? `Posted ${posted.toLowerCase()}` : null, shown.trade, shown.site]}
            badges={
              <>
                <DemoBadge id={gig.id} />
                <StatusBadge closed={Boolean(gig.closedAt)} full={shown.full} />
                {state === "applied" && appliedStatus ? (
                  <AppliedBadge status={appliedStatus} />
                ) : null}
              </>
            }
            facts={facts}
          />
          <div id={INLINE_APPLY_ID} className="scroll-mt-20 lg:hidden">
            {panel}
          </div>
          {managing ? null : <OpeningFitNote comparison={comparison} noun="gig" />}
          <article className={BODY_CARD}>
            <ProseSection title="Details">
              {gig.description ? (
                <p className="whitespace-pre-line break-words">{gig.description}</p>
              ) : (
                <p className="text-muted-foreground">The organisation has not added details beyond the facts above.</p>
              )}
            </ProseSection>
          </article>
          <div className="space-y-4 lg:hidden">
            {project ? <SiteProjectCard project={project} /> : null}
            {organisation ? <PostedByCard organisation={organisation} /> : null}
          </div>
          {similar.length > 0 ? (
            <section aria-labelledby="other-gigs">
              <p className="type-micro mb-1 text-brand">More openings</p>
              <h2 id="other-gigs" className="type-section text-foreground sm:text-xl">
                Other open gigs
              </h2>
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">The most recently posted gigs on the board.</p>
              <OpeningList className="mt-3">
                {similar.map((row) => (
                  <GigRow key={row.id} gig={row} organisation={organisations[row.organisationId]} now={now} />
                ))}
              </OpeningList>
            </section>
          ) : null}
        </div>
        <aside className="hidden min-w-0 lg:block" aria-label={managing ? "Manage listing" : "Apply"}>
          <div className="space-y-4 lg:sticky lg:top-24">
            {panel}
            {project ? <SiteProjectCard project={project} /> : null}
            {organisation ? <PostedByCard organisation={organisation} /> : null}
          </div>
        </aside>
      </div>

      <div id={PAGE_END_ID} aria-hidden className="h-px" />
      {state === "open" && !managing ? (
        <StickyApplyBar inlineId={INLINE_APPLY_ID} endId={PAGE_END_ID} notice={error ? <ErrorLine error={error} /> : null}>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{gig.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[shown.pay, shown.start, shown.site].filter(Boolean).join(" · ") || organisation?.name || "Open gig"}
            </p>
          </div>
          <ApplyButton
            state={state}
            signedIn={Boolean(userId)}
            pending={pending}
            label="Apply"
            signInHref={signInHref}
            onApply={apply}
            className="w-auto shrink-0 px-5"
          />
        </StickyApplyBar>
      ) : null}
    </div>
  );
}
