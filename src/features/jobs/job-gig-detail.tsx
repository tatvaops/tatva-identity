"use client";

import { DemoBadge } from "@/components/identity/demo-badge";
import { useRouter } from "next/navigation";
import { useTransition, useState, type ReactNode } from "react";
import Link from "next/link";
import { Briefcase, CalendarDays, Clock, MapPin, Wallet } from "lucide-react";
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
    <section className="border-t border-border pt-3.5 sm:pt-5">
      <h2 className="type-section">{title}</h2>
      <div className="mt-1.5 text-[15px] leading-6 text-text-secondary sm:mt-2.5 sm:leading-7">{children}</div>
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
    { icon: <Briefcase />, label: "Type", value: job.employmentType.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()) },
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

  return (
    <div className={cn(state === "open" && "pb-24 lg:pb-0")}>
      <div className="grid gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-8 lg:gap-y-5">
        <header className="min-w-0 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 lg:col-start-1 lg:row-start-1">
          <p className="type-micro text-brand">{organisation?.name ?? "Job"}</p>
          <h1 className="type-display mt-1.5 break-words text-[1.65rem] sm:mt-2.5 sm:text-[2.35rem]">{job.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:mt-2.5">
            <DemoBadge id={job.id} />
            <StatusBadge state={state} closed={Boolean(job.closedAt)} />
            {state === "applied" && appliedStatus ? (
              <Badge variant="primary">{applicationStatusLabel(appliedStatus)}</Badge>
            ) : null}
          </div>
          {facts.length > 0 ? (
            <dl className="mt-3.5 flex flex-wrap gap-px overflow-hidden rounded-lg border border-border bg-border sm:mt-4">
              {facts.map((fact) => (
                <Fact key={fact.label} icon={fact.icon} label={fact.label} value={fact.value} />
              ))}
            </dl>
          ) : null}
          <OpeningFitNote comparison={comparison} noun="role" />
        </header>

        <aside className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-label="Apply">
          <div className="space-y-3 sm:space-y-4 lg:sticky lg:top-24">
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

        <article className="min-w-0 space-y-4 sm:space-y-5 lg:col-start-1 lg:row-start-2">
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
                    <JobCard job={j} sharedSkills={sharedLabels(passportSkills, j.skills)} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </section>
          ) : null}
        </article>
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

  return (
    <div className={cn(state === "open" && "pb-24 lg:pb-0")}>
      <div className="mx-auto grid max-w-5xl gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-8 lg:gap-y-5">
        <header className="min-w-0 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 lg:col-start-1 lg:row-start-1">
          <p className="type-micro text-brand">Gig{gig.trade ? ` · ${gig.trade}` : ""}</p>
          <h1 className="type-display mt-1.5 break-words text-[1.65rem] sm:mt-2.5 sm:text-[2.35rem]">{gig.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:mt-2.5">
            <DemoBadge id={gig.id} />
            <StatusBadge state={state} closed={Boolean(gig.closedAt)} />
            {state === "applied" && appliedStatus ? (
              <Badge variant="primary">{applicationStatusLabel(appliedStatus)}</Badge>
            ) : null}
          </div>
          {organisation ? (
            <Link
              href={`/org/${organisation.slug}`}
              className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:mt-2.5 sm:min-h-0"
            >
              {organisation.name}
            </Link>
          ) : null}
          {headline.length > 0 ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-text-secondary">
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
              {headline.join(" · ")}
            </p>
          ) : null}
          <OpeningFitNote comparison={comparison} noun="gig" />
        </header>

        <aside className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-label="Apply">
          <div className="lg:sticky lg:top-24">{panel}</div>
        </aside>

        <article className="min-w-0 space-y-4 sm:space-y-5 lg:col-start-1 lg:row-start-2">
          {facts.length > 0 && (
            <section>
              <h2 className="sr-only">Gig details</h2>
              <dl className="flex flex-wrap gap-px overflow-hidden rounded-lg border border-border bg-border">
                {facts.map((fact) => (
                  <div key={fact.label} className="min-w-0 flex-1 basis-36 bg-white px-4 py-3.5">
                    <dt className="type-micro">{fact.label}</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-foreground">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <ProseSection title="Details">
            {gig.description ? (
              <p className="whitespace-pre-line break-words">{gig.description}</p>
            ) : (
              <p className="text-muted-foreground">The organisation has not added details beyond the facts above.</p>
            )}
          </ProseSection>
        </article>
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
