"use client";

import { DemoBadge } from "@/components/identity/demo-badge";
import { useRouter } from "next/navigation";
import { useTransition, useState, type ReactNode } from "react";
import Link from "next/link";
import { Briefcase, Clock, MapPin, Wallet } from "lucide-react";
import { CompanyCard, JobCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useSession } from "@/components/providers/session-provider";
import { applyToGig, applyToJob } from "@/lib/actions/network";
import { closeGigPost, closeJobPost, reopenGigPost, reopenJobPost } from "@/lib/actions/opportunity";
import { SaveButton } from "@/components/identity/save-button";
import { applicationStatusLabel } from "@/lib/domain/application-lifecycle";
import { ShareJobButton } from "@/features/jobs/share-job-button";
import { OpeningFitNote } from "@/features/jobs/opening-fit-note";
import { RememberOpening } from "@/features/jobs/recent-openings";
import { ReportEntityButton } from "@/components/identity/safety-actions";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import { postedAgo } from "@/lib/domain/posted-ago";
import { cn } from "@/lib/utils";
import { sharedLabels, type OpeningComparison } from "@/lib/domain/opening-fit";
import type { GigPost, JobPost, Organisation } from "@/lib/types/identity";

/** 44px tap targets on phones, compact on larger screens. */
const TAP = "h-11 sm:h-10";

type ListingState = "open" | "closed" | "full" | "applied";

function listingState(input: { closedAt: string | null; seats?: number | null; appliedStatus: string | null }): ListingState {
  if (input.appliedStatus && input.appliedStatus !== "withdrawn") return "applied";
  if (input.closedAt) return "closed";
  if (input.seats === 0) return "full";
  return "open";
}

function StatusBadge({ state, closed }: { state: ListingState; closed: boolean }) {
  if (closed) return <Badge variant="muted">Closed</Badge>;
  if (state === "full") return <Badge variant="warning">All seats filled</Badge>;
  return <Badge variant="success">Open</Badge>;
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
    return (
      <p className={cn("text-sm leading-6 text-text-secondary", className)}>
        You applied · <span className="font-medium text-foreground">{applicationStatusLabel(appliedStatus)}</span>.{" "}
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

/**
 * Fixed action bar for phones. Sits directly above the shell's bottom navigation
 * (min-h-14 + safe area) so the primary action is always reachable.
 */
function MobileActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 border-t border-border bg-white/95 px-3 py-2.5 backdrop-blur-md lg:hidden">
      <div className="mx-auto flex max-w-xl items-center gap-3">{children}</div>
    </div>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-1 basis-32 items-start gap-2 bg-white px-2.5 py-2 sm:basis-36 sm:px-3.5 sm:py-2.5">
      <span className="mt-0.5 text-muted-foreground [&_svg]:size-3.5 sm:[&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="type-micro">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-semibold text-foreground">{value}</dd>
      </div>
    </div>
  );
}

function ProseSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{title}</h2>
      <div className="mt-2 text-[15px] leading-7 text-foreground">{children}</div>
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
}) {
  const { userId } = useSession();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const state = listingState({ closedAt: job.closedAt, appliedStatus });
  const applyLabel = job.easyApply ? "Easy apply" : "Apply";
  const signInHref = `/auth/sign-in?next=/jobs/${job.id}`;
  const apply = () =>
    start(async () => {
      const result = await applyToJob(job.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });

  const factRows: ({ icon: ReactNode; label: string; value: string } | null)[] = [
    job.city ? { icon: <MapPin />, label: "Location", value: job.city } : null,
    { icon: <Briefcase />, label: "Type", value: employmentTypeLabel(job.employmentType) },
    job.experienceLabel ? { icon: <Clock />, label: "Experience", value: job.experienceLabel } : null,
    job.salaryLabel ? { icon: <Wallet />, label: "Compensation", value: job.salaryLabel } : null,
  ];
  const facts = factRows.filter((row): row is { icon: ReactNode; label: string; value: string } => row !== null);

  const panel = (
    <div className="space-y-3 rounded-lg border border-border bg-white p-3.5 sm:space-y-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="type-card">{panelTitle(state)}</h2>
        {job.easyApply && !job.closedAt ? <Badge variant="outline">Easy apply</Badge> : null}
      </div>
      {state === "open" ? (
        <p className="text-sm leading-6 text-text-secondary">
          {userId
            ? "The employer sees your public IDENTITI passport when you apply."
            : "Sign in with your IDENTITI passport to apply."}
        </p>
      ) : (
        <StatusLine state={state} noun="job" appliedStatus={appliedStatus} />
      )}
      <ApplyButton
        state={state}
        signedIn={Boolean(userId)}
        pending={pending}
        label={applyLabel}
        signInHref={signInHref}
        onApply={apply}
        className="hidden lg:inline-flex"
      />
      <div className="flex flex-wrap gap-2 [&>*]:flex-1">
        {userId ? <SaveButton kind="job" id={job.id} saved={saved} className={TAP} /> : null}
        <ShareJobButton jobId={job.id} className={TAP} />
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
            <Button
              variant="outline"
              className={cn(TAP, "col-span-2")}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await closeJobPost(job.id);
                  if (!result.ok) setError(result.error);
                  else router.refresh();
                })
              }
            >
              Close job
            </Button>
          ) : (
            <Button
              variant="outline"
              className={cn(TAP, "col-span-2")}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await reopenJobPost(job.id);
                  if (!result.ok) setError(result.error);
                  else router.refresh();
                })
              }
            >
              Reopen job
            </Button>
          )}
        </ManageTools>
      ) : null}
      <ErrorLine error={error} className="hidden lg:block" />
    </div>
  );

  const posted = postedAgo(job.createdAt);
  const employerHref = organisation ? brandPublicHref(organisation.passportKind, organisation.slug) : null;

  return (
    <div className={cn(state === "open" && "pb-24 lg:pb-0")}>
      <RememberOpening id={job.id} title={job.title} href={`/jobs/${job.id}`} kind="job" place={job.city} />
      <section className="relative mb-5 overflow-hidden rounded-[20px] bg-[#0b1224] px-5 py-7 text-white shadow-[0_24px_60px_-36px_rgba(11,18,36,0.9)] sm:px-8 sm:py-8">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(36,55,212,0.5),transparent_58%)]"
          aria-hidden
        />
        <div className="relative">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/55">
            {employerHref && organisation ? (
              <Link href={employerHref} className="hover:text-white">
                {organisation.name}
              </Link>
            ) : (
              "Open role"
            )}
          </p>
          <h1 className="mt-2 max-w-3xl break-words font-display text-[clamp(1.9rem,3.6vw,2.85rem)] font-medium leading-[1.02] tracking-[-0.035em]">
            {job.title}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-7 text-white/72">
            {[posted, job.city, employmentTypeLabel(job.employmentType)].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <DemoBadge id={job.id} />
            <StatusBadge state={state} closed={Boolean(job.closedAt)} />
            {state === "applied" && appliedStatus ? (
              <Badge variant="primary">{applicationStatusLabel(appliedStatus)}</Badge>
            ) : null}
            {job.salaryLabel ? (
              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#0b1224]">{job.salaryLabel}</span>
            ) : null}
            {job.experienceLabel ? (
              <span className="rounded-full border border-white/30 px-2.5 py-1 text-xs text-white">{job.experienceLabel}</span>
            ) : null}
            {job.easyApply && !job.closedAt ? (
              <span className="rounded-full border border-white/30 px-2.5 py-1 text-xs text-white">Easy apply</span>
            ) : null}
          </div>
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="min-w-0 space-y-6 rounded-[20px] border border-border bg-white p-5 sm:p-6">
          {facts.length > 0 ? (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
              {facts.map((fact) => (
                <Fact key={fact.label} icon={fact.icon} label={fact.label} value={fact.value} />
              ))}
            </dl>
          ) : null}
          <OpeningFitNote comparison={comparison} noun="role" />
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
              <ul className="flex flex-wrap gap-1.5">
                {job.skills.map((skill) => {
                  const onPassport = comparison.sharedLabels.includes(skill);
                  return (
                    <li key={skill}>
                      <Link
                        href={`/search?q=${encodeURIComponent(skill)}&type=jobs`}
                        className={cn(
                          "inline-flex min-h-11 items-center rounded-md border bg-white px-2.5 py-1 text-sm text-foreground underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-8",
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
          {job.salaryLabel && (
            <ProseSection title="Compensation">
              <p>{job.salaryLabel}</p>
            </ProseSection>
          )}
          {organisation ? (
            <section className="border-t border-border pt-6 lg:hidden">
              <h2 className="type-section">Posted by</h2>
              <DirectoryList className="mt-3">
                <DirectoryListItem>
                  <CompanyCard org={organisation} />
                </DirectoryListItem>
              </DirectoryList>
            </section>
          ) : null}
          {similar.length > 0 ? (
            <section className="border-t border-border pt-6">
              <h2 className="type-section">Other open roles</h2>
              {similarSharesSkills ? (
                <p className="mt-1 text-sm leading-6 text-text-secondary">
                  Listed first when they name a skill this role also names. This is not a match score.
                </p>
              ) : null}
              <DirectoryList className="mt-3">
                {similar.map((j) => (
                  <DirectoryListItem key={j.id}>
                    <JobCard
                      job={j}
                      organisationName={organisationNames[j.organisationId]}
                      sharedSkills={sharedLabels(passportSkills, j.skills)}
                    />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </section>
          ) : null}
        </article>
        <aside className="min-w-0" aria-label="Apply">
          <div className="space-y-3 lg:sticky lg:top-24">
            {panel}
            {organisation ? (
              <div className="hidden lg:block">
                <p className="type-micro mb-2">Posted by</p>
                <DirectoryList>
                  <DirectoryListItem>
                    <CompanyCard org={organisation} />
                  </DirectoryListItem>
                </DirectoryList>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      {state === "open" ? (
        <MobileActionBar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{job.title}</p>
              <p className="truncate text-xs text-muted-foreground">{organisation?.name ?? "Open role"}</p>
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
        </MobileActionBar>
      ) : null}
      {error ? (
        <div className="fixed inset-x-3 bottom-[calc(7.75rem+env(safe-area-inset-bottom))] z-30 rounded-lg border border-border bg-white px-3 py-2 shadow-[var(--shadow-md)] lg:hidden">
          <ErrorLine error={error} />
        </div>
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
}: {
  gig: GigPost;
  organisation: Organisation | null;
  saved?: boolean;
  canManage?: boolean;
  appliedStatus?: string | null;
  comparison?: OpeningComparison;
}) {
  const { userId } = useSession();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const state = listingState({ closedAt: gig.closedAt, seats: gig.seats, appliedStatus });
  const signInHref = `/auth/sign-in?next=/gigs/${gig.id}`;
  const apply = () =>
    start(async () => {
      const result = await applyToGig(gig.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  const facts = [
    gig.startLabel ? { label: "When", value: gig.startLabel } : null,
    gig.shiftLabel ? { label: "Shift", value: gig.shiftLabel } : null,
    gig.duration ? { label: "Duration", value: gig.duration.replaceAll("_", " ") } : null,
    gig.siteName ? { label: "Location", value: gig.siteName } : null,
    gig.distanceKm != null ? { label: "Distance", value: `${gig.distanceKm} km` } : null,
    gig.payLabel ? { label: "Pay", value: gig.payLabel } : null,
    gig.seats != null ? { label: "Seats", value: String(gig.seats) } : null,
    gig.trade ? { label: "Trade", value: gig.trade } : null,
  ].filter((row): row is { label: string; value: string } => row !== null);
  const headline = [gig.startLabel, gig.shiftLabel, gig.payLabel].filter(Boolean) as string[];

  const panel = (
    <div className="space-y-3 rounded-lg border border-border bg-white p-3.5 sm:space-y-3.5 sm:p-4">
      <h2 className="type-card">{panelTitle(state)}</h2>
      {gig.payLabel ? (
        <div>
          <p className="type-micro">Pay</p>
          <p className="mt-1 text-lg font-semibold tracking-tight text-foreground sm:text-xl">{gig.payLabel}</p>
        </div>
      ) : null}
      {state === "open" ? (
        <p className="text-sm leading-6 text-text-secondary">
          {userId
            ? "The organisation sees your public IDENTITI passport when you apply."
            : "Sign in with your IDENTITI passport to apply."}
        </p>
      ) : (
        <StatusLine state={state} noun="gig" appliedStatus={appliedStatus} />
      )}
      <ApplyButton
        state={state}
        signedIn={Boolean(userId)}
        pending={pending}
        label="Apply"
        signInHref={signInHref}
        onApply={apply}
        className="hidden lg:inline-flex"
      />
      {userId ? (
        <div className="flex [&>*]:flex-1">
          <SaveButton kind="gig" id={gig.id} saved={saved} className={TAP} />
        </div>
      ) : null}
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
            <Button
              variant="outline"
              className={cn(TAP, "col-span-2")}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await closeGigPost(gig.id);
                  if (!result.ok) setError(result.error);
                  else router.refresh();
                })
              }
            >
              Close gig
            </Button>
          ) : (
            <Button
              variant="outline"
              className={cn(TAP, "col-span-2")}
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await reopenGigPost(gig.id);
                  if (!result.ok) setError(result.error);
                  else router.refresh();
                })
              }
            >
              Reopen gig
            </Button>
          )}
        </ManageTools>
      ) : null}
      <ErrorLine error={error} className="hidden lg:block" />
    </div>
  );

  const posted = postedAgo(gig.createdAt);
  const employerHref = organisation ? brandPublicHref(organisation.passportKind, organisation.slug) : null;

  return (
    <div className={cn(state === "open" && "pb-24 lg:pb-0")}>
      <RememberOpening id={gig.id} title={gig.title} href={`/gigs/${gig.id}`} kind="gig" place={gig.siteName} />
      <section className="relative mb-5 overflow-hidden rounded-[20px] bg-[#0b1224] px-5 py-7 text-white shadow-[0_24px_60px_-36px_rgba(11,18,36,0.9)] sm:px-8 sm:py-8">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(36,55,212,0.5),transparent_58%)]"
          aria-hidden
        />
        <div className="relative">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/55">
            {employerHref && organisation ? (
              <Link href={employerHref} className="hover:text-white">
                {organisation.name}
              </Link>
            ) : (
              "Open gig"
            )}
          </p>
          <h1 className="mt-2 max-w-3xl break-words font-display text-[clamp(1.9rem,3.6vw,2.85rem)] font-medium leading-[1.02] tracking-[-0.035em]">
            {gig.title}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-7 text-white/72">
            {[posted, gig.trade, gig.siteName].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <DemoBadge id={gig.id} />
            <StatusBadge state={state} closed={Boolean(gig.closedAt)} />
            {state === "applied" && appliedStatus ? (
              <Badge variant="primary">{applicationStatusLabel(appliedStatus)}</Badge>
            ) : null}
            {gig.payLabel ? (
              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#0b1224]">{gig.payLabel}</span>
            ) : null}
            {headline.filter((item) => item !== gig.payLabel).map((item) => (
              <span key={item} className="rounded-full border border-white/30 px-2.5 py-1 text-xs text-white">
                {item}
              </span>
            ))}
          </div>
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="min-w-0 space-y-6 rounded-[20px] border border-border bg-white p-5 sm:p-6">
          {facts.length > 0 ? (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
              {facts.map((fact) => (
                <div key={fact.label} className="min-w-0 bg-white px-3 py-3">
                  <dt className="type-micro">{fact.label}</dt>
                  <dd className="mt-1 break-words text-sm font-semibold text-foreground">{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <OpeningFitNote comparison={comparison} noun="gig" />
          <ProseSection title="Details">
            {gig.description ? (
              <p className="whitespace-pre-line break-words">{gig.description}</p>
            ) : (
              <p className="text-muted-foreground">The organisation has not added details beyond the facts above.</p>
            )}
          </ProseSection>
        </article>
        <aside className="min-w-0" aria-label="Apply">
          <div className="lg:sticky lg:top-24">{panel}</div>
        </aside>
      </div>

      {state === "open" ? (
        <MobileActionBar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{gig.payLabel ?? gig.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[gig.startLabel, gig.siteName].filter(Boolean).join(" · ") || organisation?.name || "Open gig"}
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
        </MobileActionBar>
      ) : null}
      {error ? (
        <div className="fixed inset-x-3 bottom-[calc(7.75rem+env(safe-area-inset-bottom))] z-30 rounded-lg border border-border bg-white px-3 py-2 shadow-[var(--shadow-md)] lg:hidden">
          <ErrorLine error={error} />
        </div>
      ) : null}
    </div>
  );
}
