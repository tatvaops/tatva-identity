"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import {
  Briefcase,
  Building2,
  ChevronDown,
  Ellipsis,
  EyeOff,
  Hammer,
  MessageCircle,
  Undo2,
  UserRound,
} from "lucide-react";
import { PersonCard } from "@/components/cards/entity-cards";
import { DemoBadge } from "@/components/identity/demo-badge";
import { DIRECTORY_ROW, DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { OrgMonogram } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction, ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/states/empty-state";
import { ShareJobButton } from "@/features/jobs/share-job-button";
import { startGigConversation, startJobConversation } from "@/lib/actions/messaging";
import { updateGigApplicationStatus, updateJobApplicationStatus, withdrawApplication } from "@/lib/actions/opportunity";
import {
  APPLICATION_PIPELINE,
  applicantStatusLabel,
  applicationMoveOptions,
  applicationOutcome,
  applicationStageNumber,
  applicationStageTabs,
  applicationStatusLabel,
  applicationTrackerGroup,
  canApplicantWithdraw,
  canOperatorTransition,
  confirmsApplicationMove,
  countApplicationStages,
  formatApplicationDate,
  nextApplicationStage,
  normalizeApplicationStatus,
  operatorApplicationStatuses,
  type ApplicationOutcome,
  type ApplicationStageTab,
  type ApplicationStatus,
  type ApplicationStep,
  type ApplicationViewer,
} from "@/lib/domain/application-lifecycle";
import { cn } from "@/lib/utils";
import type { OpportunityApplication } from "@/lib/types/identity";

const TAP = "h-11 sm:h-9";

/** The forward pipeline, in order. Rejected / withdrawn are end states shown separately. */
const PIPELINE = APPLICATION_PIPELINE;

type OpeningKind = "job" | "gig";

function statusVariant(status: string) {
  const current = normalizeApplicationStatus(status);
  if (current === "accepted") return "success" as const;
  if (current === "rejected" || current === "withdrawn") return "muted" as const;
  if (current === "shortlisted" || current === "interview") return "primary" as const;
  return "outline" as const;
}

/** Saves a stage change; the error to show, or null once it is saved. */
async function saveApplicationStatus(kind: OpeningKind, id: string, status: ApplicationStatus): Promise<string | null> {
  const result =
    kind === "job" ? await updateJobApplicationStatus({ id, status }) : await updateGigApplicationStatus({ id, status });
  return result.ok ? null : result.error;
}

/** Wording for the confirmation before Select or Reject, which cannot be undone. */
function finalMoveCopy(to: ApplicationStatus, name: string | null | undefined) {
  const who = name?.trim() || "this applicant";
  if (normalizeApplicationStatus(to) === "accepted") {
    return {
      title: `Select ${who}?`,
      body: "They will see Selected in their applications. This can't be undone.",
      confirmLabel: "Select applicant",
      destructive: false,
      done: "Applicant selected",
    };
  }
  return {
    title: `Reject ${who}?`,
    body: "This closes the application. This can't be undone.",
    confirmLabel: "Reject applicant",
    destructive: true,
    done: "Applicant rejected",
  };
}

/**
 * Shows where the application currently sits in the pipeline. Segments before the current
 * stage are drawn as "passed position", not as recorded events: operators can move an
 * application straight to a later stage, so we only claim the current status.
 */
function StatusTrack({ status, viewer }: { status: string; viewer: ApplicationViewer }) {
  const current = normalizeApplicationStatus(status);
  const ended = current === "rejected" || current === "withdrawn";
  const index = PIPELINE.indexOf(current);
  return (
    <div>
      <div className="flex gap-1" aria-hidden>
        {PIPELINE.map((step, i) => (
          <span
            key={step}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              ended ? "bg-border" : i <= index ? (current === "accepted" ? "bg-success" : "bg-brand") : "bg-border",
            )}
          />
        ))}
      </div>
      <ol className="mt-2 hidden grid-cols-5 gap-1 sm:grid" aria-hidden>
        {PIPELINE.map((step) => (
          <li
            key={step}
            className={cn(
              "truncate text-[11px]",
              step === current ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            {applicationStatusLabel(step)}
          </li>
        ))}
      </ol>
      <p className="sr-only">
        Current status: {viewer === "applicant" ? applicantStatusLabel(status) : applicationStatusLabel(status)}
        {ended ? "" : `, stage ${index + 1} of ${PIPELINE.length}`}.
      </p>
      {ended ? (
        // Worded for whoever is reading: an employer never reads "You withdrew this application."
        <p className="mt-2 text-xs text-muted-foreground">{applicationOutcome(status, viewer)?.sentence}</p>
      ) : null}
    </div>
  );
}

export function ApplicationsView({
  kind,
  applications,
  jobId,
  gigId,
}: {
  kind: "job" | "gig";
  applications: OpportunityApplication[];
  jobId?: string;
  gigId?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (applications.length === 0) {
    return (
      <EmptyState
        title="No applications yet"
        body={`Applicants with an IDENTITI passport show up here for this ${kind}. Review, shortlist, interview, and message from this list.`}
      />
    );
  }
  const move = (application: OpportunityApplication, status: ApplicationStatus) => {
    setError(null);
    start(async () => {
      const failure = await saveApplicationStatus(kind, application.id, status);
      if (failure) setError(failure);
      else router.refresh();
    });
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">
        {applications.length} {applications.length === 1 ? "application" : "applications"} · status changes are saved
        to the live application record.
      </p>
      <ul className="space-y-3 sm:space-y-3.5">
        {applications.map((application) => {
          const applied = formatApplicationDate(application.createdAt);
          return (
            <li key={application.id} className="overflow-hidden rounded-xl border border-border bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-16px_rgb(15_23_42/0.08)]">
              {application.profile ? (
                <DirectoryList className="rounded-none border-0 shadow-none">
                  <DirectoryListItem>
                    <PersonCard profile={application.profile} />
                  </DirectoryListItem>
                </DirectoryList>
              ) : (
                <p className="px-3.5 py-2.5 text-sm text-muted-foreground sm:px-4 sm:py-3">Applicant profile is not public.</p>
              )}
              <div className="space-y-3 border-t border-border px-3.5 py-3 sm:space-y-3.5 sm:px-5 sm:py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="type-micro">Status</span>
                    <Badge variant={statusVariant(application.status)}>{applicationStatusLabel(application.status)}</Badge>
                  </div>
                  {applied ? <p className="type-meta">Applied {applied}</p> : null}
                </div>
                <StatusTrack status={application.status} viewer="organisation" />
                <fieldset>
                  <legend className="type-micro mb-2">Move to</legend>
                  <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 lg:flex lg:flex-wrap">
                    {operatorApplicationStatuses(kind).map((status) => {
                      const isCurrent = normalizeApplicationStatus(application.status) === status;
                      const disabled = pending || !canOperatorTransition(application.status, status);
                      // Selected and Rejected end the application, so they ask first.
                      const confirm = !isCurrent && confirmsApplicationMove(status);
                      const button = (
                        <Button
                          key={status}
                          size="sm"
                          className={TAP}
                          variant={isCurrent ? "default" : "outline"}
                          aria-pressed={isCurrent}
                          disabled={disabled}
                          // The current stage is already saved: pressing it again changes nothing.
                          onClick={isCurrent || confirm ? undefined : () => move(application, status)}
                        >
                          {applicationStatusLabel(status)}
                        </Button>
                      );
                      if (!confirm) return button;
                      const copy = finalMoveCopy(status, application.profile?.fullName);
                      return (
                        <ConfirmAction
                          key={status}
                          title={copy.title}
                          body={copy.body}
                          confirmLabel={copy.confirmLabel}
                          destructive={copy.destructive}
                          pendingLabel="Saving…"
                          successToast={copy.done}
                          refreshOnSuccess
                          onConfirm={() => saveApplicationStatus(kind, application.id, status)}
                        >
                          {button}
                        </ConfirmAction>
                      );
                    })}
                  </div>
                </fieldset>
                {(kind === "job" && jobId && application.profileId) || (kind === "gig" && gigId && application.profileId) ? (
                  <div className="border-t border-border pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      className={cn(TAP, "w-full sm:w-auto")}
                      disabled={pending}
                      onClick={() => {
                        setError(null);
                        start(async () => {
                          const result =
                            kind === "job" && jobId
                              ? await startJobConversation(jobId, application.profileId)
                              : gigId
                                ? await startGigConversation(gigId, application.profileId)
                                : { ok: false as const, error: "Missing conversation target" };
                          if (!result.ok) setError(result.error);
                          else if (result.id) router.push(`/messages?c=${result.id}`);
                        });
                      }}
                    >
                      <MessageCircle aria-hidden />
                      Message applicant
                    </Button>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* posting-hiring-pipeline: the employer's applicant list                    */
/* ------------------------------------------------------------------------ */

/** Colour meanings: brand for the stages that are moving, success for Selected, neutral for the rest. */
function stageBadgeVariant(status: string) {
  const current = normalizeApplicationStatus(status);
  if (current === "accepted") return "success" as const;
  if (current === "shortlisted" || current === "interview") return "brand" as const;
  return "neutral" as const;
}

const HIDDEN_FROM_PUBLIC =
  "flex gap-2 rounded-lg bg-surface-muted px-3 py-2.5 text-[13px] leading-5 text-text-secondary";

/**
 * Compact head for the applicant list: the listing's title, the live applicant
 * count and whether it still takes applications, with View listing and Share.
 */
export function ApplicantsHead({
  kind,
  listingId,
  title,
  total,
  closed,
  posterable,
  hiddenFromPublic = false,
}: Readonly<{
  kind: OpeningKind;
  listingId: string;
  title: string;
  /** Applicants on record; null when the list could not be read (no number is shown then). */
  total: number | null;
  closed: boolean;
  posterable: boolean;
  /** The public cannot open the listing (the platform took it down, or its organisation is hidden). */
  hiddenFromPublic?: boolean;
}>) {
  const listingHref = kind === "job" ? `/jobs/${listingId}` : `/gigs/${listingId}`;
  const noun = kind === "job" ? "Job" : "Gig";
  const people = total === 1 ? "applicant" : "applicants";
  const summary = [
    total === null ? null : `${total.toLocaleString("en-IN")} ${people}`,
    closed ? `${noun} closed` : `${noun} open`,
  ].filter(Boolean);
  return (
    <header className="mb-3 border-b border-border pb-4 sm:mb-4 sm:pb-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[1.5rem] font-medium leading-[1.12] tracking-[-0.025em] text-foreground sm:text-[2rem]">
            <span className="sr-only">Applicants for </span>
            {title}
          </h1>
          <p className="mt-1 text-sm tabular-nums text-text-secondary">{summary.join(" · ")}</p>
        </div>
        <div className="flex shrink-0 gap-2 max-sm:[&>*]:flex-1">
          <Button asChild variant="outline" size="touch">
            <Link href={listingHref}>View listing</Link>
          </Button>
          <ShareJobButton jobId={listingId} title={title} kind={kind} posterable={posterable} className="h-11 px-4 sm:h-9 sm:px-3.5" />
        </div>
      </div>
      {hiddenFromPublic ? (
        <p className={cn(HIDDEN_FROM_PUBLIC, "mt-3")} role="note">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            Hidden from the public. Only your team can open this {kind}, so its link and posters will not open for anyone
            else.
          </span>
        </p>
      ) : null}
    </header>
  );
}

const STAGE_CHIP =
  "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-9 sm:px-3";

function FilterChip({
  active,
  count,
  onClick,
  className,
  children,
}: Readonly<{ active: boolean; count: number; onClick: () => void; className?: string; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        STAGE_CHIP,
        active
          ? "border-foreground bg-foreground font-medium text-white"
          : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
        className,
      )}
    >
      {children}
      <span className={cn("text-xs tabular-nums", active ? "text-white/75" : "text-muted-foreground")}>{count}</span>
    </button>
  );
}

/** Sticky stage tabs with live counts. Empty stages stay out of the way on phones. */
function StageTabs({
  tabs,
  value,
  onChange,
}: Readonly<{ tabs: ApplicationStageTab[]; value: ApplicationStageTab["key"]; onChange: (key: ApplicationStageTab["key"]) => void }>) {
  return (
    <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 mb-3 border-b border-border/70 bg-background/95 px-4 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-background/85 md:mx-0 md:px-0">
      <div
        role="group"
        aria-label="Filter applicants by stage"
        className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const active = tab.key === value;
          return (
            <FilterChip
              key={tab.key}
              active={active}
              count={tab.count}
              onClick={() => onChange(tab.key)}
              className={tab.key !== "all" && tab.count === 0 && !active ? "max-sm:hidden" : undefined}
            >
              {tab.label}
            </FilterChip>
          );
        })}
      </div>
    </div>
  );
}

/** A row for an applicant whose profile cannot be shown: private now, or not readable just now. */
function UnavailableApplicant({ trailing }: Readonly<{ trailing: ReactNode }>) {
  return (
    <div className={cn(DIRECTORY_ROW, "hover:bg-transparent active:bg-transparent")}>
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-muted text-muted-foreground"
      >
        <UserRound className="size-5" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold leading-snug tracking-[-0.015em] text-foreground">Applicant</p>
        <p className="mt-0.5 text-sm leading-5 text-text-secondary">Profile not available to show</p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">{trailing}</div>
    </div>
  );
}

/** "Final" beside a move that ends the application; read out as a separate phrase. */
function FinalHint() {
  return (
    <>
      <span className="sr-only">, final</span>
      <span aria-hidden className="ml-auto pl-3 text-xs text-muted-foreground">
        Final
      </span>
    </>
  );
}

function MoveMenu({
  who,
  moves,
  disabled,
  onMove,
}: Readonly<{ who: string; moves: ApplicationStep[]; disabled: boolean; onMove: (step: ApplicationStep) => void }>) {
  const reject = moves.find((step) => step.status === "rejected");
  const others = moves.filter((step) => step.status !== "rejected");
  return (
    // Not modal, so the confirmation can take focus as the menu closes.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="touch" className="shrink-0" disabled={disabled}>
          {"Move to"}
          <span className="sr-only">{`, ${who}`}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Move to stage</DropdownMenuLabel>
        {others.map((step) => (
          <DropdownMenuItem key={step.status} onSelect={() => onMove(step)}>
            {step.label}
            {step.final ? <FinalHint /> : null}
          </DropdownMenuItem>
        ))}
        {reject ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive data-[highlighted]:text-destructive"
              onSelect={() => onMove(reject)}
            >
              Reject
              <FinalHint />
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ApplicantRow({
  application,
  status,
  busy,
  disabled,
  error,
  onMove,
  onMessage,
}: Readonly<{
  application: OpportunityApplication;
  /** The stage to show: the saved one, or the one just moved to while the page refreshes. */
  status: string;
  busy: "move" | "message" | null;
  disabled: boolean;
  error: string | null;
  onMove: (step: ApplicationStep) => void;
  onMessage: () => void;
}>) {
  const who = application.profile?.fullName?.trim() || "this applicant";
  const outcome = applicationOutcome(status, "organisation");
  const next = nextApplicationStage(status);
  const moves = applicationMoveOptions(status);
  const applied = formatApplicationDate(application.createdAt);
  const badge = (
    <Badge variant={stageBadgeVariant(status)} size="md">
      {applicationStatusLabel(status)}
    </Badge>
  );
  const stageActions = Boolean(next) || moves.length > 0;
  return (
    <li className="min-w-0">
      {application.profile ? (
        // Hiring context: the stage sits where Connect would be; connecting is not the job here.
        <PersonCard profile={application.profile} trailing={badge} />
      ) : (
        <UnavailableApplicant trailing={badge} />
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 pb-3.5 sm:px-4 sm:pl-[4.625rem]">
        <div className="mr-auto min-w-0">
          {applied ? <p className="type-meta">Applied {applied}</p> : null}
          {outcome ? <p className="text-[13px] leading-5 text-text-secondary">{outcome.sentence}</p> : null}
        </div>
        <div className={cn("flex items-center gap-2", stageActions && "w-full sm:w-auto")}>
          {next ? (
            <Button
              type="button"
              size="touch"
              className="min-w-0 flex-1 sm:flex-none"
              disabled={disabled}
              aria-busy={busy === "move" || undefined}
              onClick={() => onMove(next)}
            >
              {busy === "move" ? "Saving…" : next.label}
            </Button>
          ) : null}
          {moves.length > 0 ? <MoveMenu who={who} moves={moves} disabled={disabled} onMove={onMove} /> : null}
          <Button
            type="button"
            variant="outline"
            size="touch"
            className={cn("shrink-0", stageActions && "max-sm:w-11 max-sm:px-0")}
            disabled={disabled}
            aria-busy={busy === "message" || undefined}
            onClick={onMessage}
          >
            <MessageCircle aria-hidden />
            <span className={cn(stageActions && "max-sm:sr-only")}>Message</span>
            <span className="sr-only"> {who}</span>
          </Button>
        </div>
      </div>
      {error ? (
        <p className="px-3.5 pb-3 text-sm text-destructive sm:px-4 sm:pl-[4.625rem]" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

type FinalMove = { application: OpportunityApplication; step: ApplicationStep };

/**
 * posting-hiring-pipeline: applicants for one job or gig with stage tabs and
 * real counts, one primary next step per person, a Move to menu for jumps, and
 * a confirmation before Select or Reject (neither can be undone).
 */
export function HiringPipeline({
  kind,
  listingId,
  applications,
}: Readonly<{ kind: OpeningKind; listingId: string; applications: OpportunityApplication[] }>) {
  const router = useRouter();
  const [stage, setStage] = useState<ApplicationStageTab["key"]>("all");
  const [busy, setBusy] = useState<{ id: string; action: "move" | "message" } | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  // A stage just saved, shown until the refreshed page carries it (keyed by application id).
  const [moved, setMoved] = useState<Record<string, { from: string; to: ApplicationStatus }>>({});
  const [confirming, setConfirming] = useState<FinalMove | null>(null);
  // The last move asked about, so the dialog's words stay put while it closes.
  const [asked, setAsked] = useState<FinalMove | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [confirmPending, startConfirm] = useTransition();

  // Fresh rows from the server replace a kept stage once they have moved on from it,
  // so a later move by a teammate back to that stage is never hidden.
  const [seen, setSeen] = useState(applications);
  if (seen !== applications) {
    setSeen(applications);
    setMoved((current) => {
      const next: typeof current = {};
      for (const application of applications) {
        const local = current[application.id];
        if (local && local.from === application.status) next[application.id] = local;
      }
      return next;
    });
  }

  const rows = useMemo(
    () =>
      applications.map((application) => {
        const local = moved[application.id];
        return { application, status: local && local.from === application.status ? local.to : application.status };
      }),
    [applications, moved],
  );
  const counts = useMemo(() => countApplicationStages(rows.map((row) => row.status)), [rows]);
  const tabs = applicationStageTabs(counts);
  const visible = stage === "all" ? rows : rows.filter((row) => normalizeApplicationStatus(row.status) === stage);
  const stageLabel = tabs.find((tab) => tab.key === stage)?.label ?? "All";

  if (applications.length === 0) {
    return (
      <EmptyState
        title="No applicants yet"
        body={`When someone applies to this ${kind} with their IDENTITI passport, they show up here with their stage.`}
      />
    );
  }

  /**
   * Keeps the new stage on screen until the refreshed rows carry it. Keyed to the
   * saved stage the row had when it was moved, so two quick moves never flash back.
   */
  function settle(application: OpportunityApplication, to: ApplicationStatus) {
    setMoved((current) => ({ ...current, [application.id]: { from: application.status, to } }));
  }

  function move(application: OpportunityApplication, step: ApplicationStep) {
    if (step.final) {
      setConfirmError(null);
      setAsked({ application, step });
      setConfirming({ application, step });
      return;
    }
    setRowError(null);
    setBusy({ id: application.id, action: "move" });
    start(async () => {
      const failure = await saveApplicationStatus(kind, application.id, step.status);
      if (failure) {
        setRowError({ id: application.id, message: failure });
        return;
      }
      settle(application, step.status);
      toast.success(`Moved to ${applicationStatusLabel(step.status)}`);
      router.refresh();
    });
  }

  function confirmFinal() {
    const current = confirming;
    if (!current) return;
    setConfirmError(null);
    startConfirm(async () => {
      const failure = await saveApplicationStatus(kind, current.application.id, current.step.status);
      if (failure) {
        setConfirmError(failure);
        return;
      }
      settle(current.application, current.step.status);
      setConfirming(null);
      toast.success(finalMoveCopy(current.step.status, null).done);
      router.refresh();
    });
  }

  function message(application: OpportunityApplication) {
    setRowError(null);
    setBusy({ id: application.id, action: "message" });
    start(async () => {
      const result =
        kind === "job"
          ? await startJobConversation(listingId, application.profileId)
          : await startGigConversation(listingId, application.profileId);
      if (!result.ok) setRowError({ id: application.id, message: result.error });
      else if (result.id) router.push(`/messages?c=${result.id}`);
    });
  }

  const copy = asked ? finalMoveCopy(asked.step.status, asked.application.profile?.fullName) : null;

  return (
    <div className="min-w-0">
      <StageTabs tabs={tabs} value={stage} onChange={setStage} />
      <p className="sr-only" role="status" aria-live="polite">
        {stage === "all" ? "" : `Showing ${visible.length} of ${counts.total} applicants: ${stageLabel}.`}
      </p>
      {visible.length === 0 ? (
        <EmptyState
          title="No one at this stage"
          body="Applicants show here once you move them to this stage."
          action={
            <button
              type="button"
              onClick={() => setStage("all")}
              className="inline-flex min-h-11 items-center rounded-sm text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-0"
            >
              Show all applicants
            </button>
          }
        />
      ) : (
        <ul className="surface-card divide-y divide-border overflow-hidden" aria-label="Applicants">
          {visible.map(({ application, status }) => (
            <ApplicantRow
              key={application.id}
              application={application}
              status={status}
              busy={pending && busy?.id === application.id ? busy.action : null}
              disabled={pending || confirmPending}
              error={rowError?.id === application.id ? rowError.message : null}
              onMove={(step) => move(application, step)}
              onMessage={() => message(application)}
            />
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
        title={copy?.title ?? ""}
        body={copy?.body}
        confirmLabel={copy?.confirmLabel ?? "Confirm"}
        destructive={copy?.destructive ?? false}
        pending={confirmPending}
        pendingLabel="Saving…"
        error={confirmError}
        onConfirm={confirmFinal}
      />
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* The applicant's own list                                                  */
/* ------------------------------------------------------------------------ */

export function MyApplicationsTable({
  rows,
}: {
  rows: {
    id: string;
    kind: "job" | "gig";
    title: string;
    href: string;
    status: string;
    createdAt: string;
    /** Facts from the opening itself (city, type, pay label). */
    meta?: string[];
    /** The opening has closed. */
    closed?: boolean;
  }[];
}) {
  return (
    <div className="space-y-3">
      <ul aria-label="Your applications" className="space-y-2.5">
        {rows.map((row) => {
          const applied = formatApplicationDate(row.createdAt);
          const Icon = row.kind === "job" ? Briefcase : Hammer;
          const facts = [row.kind === "job" ? "Job" : "Gig", ...(row.meta ?? [])];
          return (
            <li
              key={row.id}
              className="min-w-0 rounded-xl border border-border bg-white p-3.5 shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-16px_rgb(15_23_42/0.08)] sm:p-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-[color-mix(in_srgb,var(--brand)_7%,white)] text-brand"
                  aria-hidden
                >
                  <Icon className="size-[18px]" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                    <Link
                      className="min-w-0 break-words rounded-sm text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      href={row.href}
                    >
                      {row.title}
                    </Link>
                    <Badge variant={statusVariant(row.status)}>{applicantStatusLabel(row.status)}</Badge>
                  </div>
                  <p className="mt-0.5 break-words text-[13px] text-muted-foreground">{facts.join(" · ")}</p>
                  <p className="mt-0.5 text-[13px] tabular-nums text-muted-foreground">
                    {applied ? `Applied ${applied}` : "Applied"}
                    {row.closed ? " · Opening closed" : ""}
                  </p>
                </div>
              </div>
              <div className="mt-3">
                <StatusTrack status={row.status} viewer="applicant" />
              </div>
              {canApplicantWithdraw(row.status) ? (
                <div className="mt-3 flex justify-end border-t border-border pt-3">
                  <ConfirmAction
                    title={`Withdraw from ${row.title}?`}
                    body="The employer will see it as withdrawn. This can't be undone."
                    confirmLabel="Withdraw application"
                    cancelLabel="Keep application"
                    destructive
                    pendingLabel="Withdrawing…"
                    successToast="Application withdrawn"
                    refreshOnSuccess
                    onConfirm={async () => {
                      const result = await withdrawApplication(row.kind, row.id);
                      return result.ok ? null : result.error;
                    }}
                  >
                    <Button size="sm" variant="outline" className={cn(TAP, "w-full sm:w-auto")}>
                      Withdraw application
                    </Button>
                  </ConfirmAction>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* posting-applications-tracker: the applicant's grouped tracker             */
/* ------------------------------------------------------------------------ */

/** One application in the applicant's tracker, built on the server from real rows. */
export type ApplicationTrackerRow = {
  id: string;
  kind: OpeningKind;
  status: string;
  createdAt: string;
  /** The opening's id, for its Demo label; null when the opening cannot be shown. */
  openingId: string | null;
  /** The opening's title; "Job" or "Gig" when the opening cannot be shown. */
  title: string;
  /** The opening's page; the board when the opening cannot be shown. */
  href: string;
  /** Printable facts of the opening (place, type, pay). Empty when it cannot be shown. */
  facts: string[];
  /**
   * open: still taking applications. closed: closed to new applicants. gone: removed or
   * hidden. failed: could not be read just now (nothing is claimed about it).
   */
  opening: "open" | "closed" | "gone" | "failed";
  /** The organisation behind the opening, when it could be read. */
  employer: { name: string; logoPath: string | null; href: string; messageHref: string } | null;
};

function openingNote(row: ApplicationTrackerRow, ended: boolean) {
  if (row.opening === "gone") return "This opening is no longer available.";
  if (row.opening === "failed") return "This opening could not be loaded just now.";
  if (row.opening === "closed" && !ended) return "Opening closed to new applicants. The employer can still update your application.";
  return null;
}

/** The five stages with their names under the bar at every width; the current one in bold. */
function StageStepper({ status }: Readonly<{ status: string }>) {
  const current = normalizeApplicationStatus(status);
  const stage = applicationStageNumber(status) ?? 0;
  return (
    <div>
      <p className="text-[13px] leading-5 tabular-nums text-text-secondary">
        <span className="font-semibold text-foreground">{applicantStatusLabel(status)}</span>
        {stage > 0 ? ` · Stage ${stage} of ${PIPELINE.length}` : null}
      </p>
      <ol className="mt-2 grid grid-cols-5 gap-0.5 sm:gap-1" aria-label="Application stages">
        {PIPELINE.map((step, index) => {
          const reached = index < stage;
          const isCurrent = step === current;
          let tone = reached ? "text-text-secondary" : "text-muted-foreground";
          if (isCurrent) tone = "font-semibold text-foreground";
          return (
            <li key={step} className="min-w-0" aria-current={isCurrent ? "step" : undefined}>
              <span aria-hidden className={cn("block h-1.5 rounded-full", reached ? "bg-brand" : "bg-border")} />
              <span className={cn("mt-1.5 block truncate text-[11px] leading-4 tracking-[-0.005em]", tone)}>
                {applicantStatusLabel(step)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** An ended application: one sentence with its tone (Selected in success, the rest muted). */
function OutcomeLine({ outcome }: Readonly<{ outcome: ApplicationOutcome }>) {
  return (
    <p
      className={cn(
        "flex items-center gap-2 text-sm font-medium leading-6",
        outcome.tone === "success" ? "text-foreground" : "text-text-secondary",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          outcome.tone === "success" ? "bg-success ring-[3px] ring-success/15" : "bg-border-strong",
        )}
      />
      {outcome.sentence}
    </p>
  );
}

function TrackerMenu({
  row,
  canWithdraw,
  onWithdraw,
}: Readonly<{ row: ApplicationTrackerRow; canWithdraw: boolean; onWithdraw: () => void }>) {
  return (
    // Not modal, so the confirmation can take focus as the menu closes.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-mr-1.5 -mt-1.5 size-11 shrink-0 rounded-full sm:size-9"
          aria-label={`More actions for ${row.title}`}
        >
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {row.employer ? (
          <DropdownMenuItem asChild>
            <Link href={row.employer.href}>
              <Building2 aria-hidden />
              View employer
            </Link>
          </DropdownMenuItem>
        ) : null}
        {row.employer && canWithdraw ? <DropdownMenuSeparator /> : null}
        {canWithdraw ? (
          <DropdownMenuItem className="text-destructive data-[highlighted]:text-destructive" onSelect={onWithdraw}>
            <Undo2 aria-hidden />
            Withdraw application
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const TRACKER_TITLE =
  "line-clamp-2 break-words text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground";

function TrackerCard({
  row,
  status,
  onWithdraw,
}: Readonly<{ row: ApplicationTrackerRow; status: string; onWithdraw: () => void }>) {
  const outcome = applicationOutcome(status, "applicant");
  const applied = formatApplicationDate(row.createdAt);
  const viewable = row.opening === "open" || row.opening === "closed";
  const canWithdraw = canApplicantWithdraw(status);
  const note = openingNote(row, Boolean(outcome));
  const facts = [row.kind === "job" ? "Job" : "Gig", ...row.facts];
  const Icon = row.kind === "job" ? Briefcase : Hammer;
  const messageable = viewable && row.employer !== null && normalizeApplicationStatus(status) !== "withdrawn";
  return (
    <li className="surface-card min-w-0 p-3.5 sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        {row.employer ? (
          <OrgMonogram name={row.employer.name} src={row.employer.logoPath} size={44} />
        ) : (
          <span
            className="grid size-11 shrink-0 place-items-center rounded-lg border border-border bg-[color-mix(in_srgb,var(--brand)_7%,white)] text-brand"
            aria-hidden
          >
            <Icon className="size-[18px]" strokeWidth={1.75} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {row.employer ? (
            <p className="truncate text-[13px] font-medium leading-5 text-text-secondary">{row.employer.name}</p>
          ) : null}
          {viewable ? (
            <Link
              href={row.href}
              className={cn(
                TRACKER_TITLE,
                "rounded-sm underline-offset-4 hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              )}
            >
              {row.title}
            </Link>
          ) : (
            <p className={TRACKER_TITLE}>{row.title}</p>
          )}
          <p className="mt-0.5 break-words text-[13px] leading-5 text-muted-foreground">{facts.join(" · ")}</p>
          <div className="mt-1 empty:hidden">
            <DemoBadge id={row.openingId} />
          </div>
        </div>
        {row.employer || canWithdraw ? <TrackerMenu row={row} canWithdraw={canWithdraw} onWithdraw={onWithdraw} /> : null}
      </div>
      <div className="mt-3.5">{outcome ? <OutcomeLine outcome={outcome} /> : <StageStepper status={status} />}</div>
      <p className="mt-2.5 text-[13px] leading-5 tabular-nums text-muted-foreground">
        {applied ? `Applied ${applied}` : "Applied"}
      </p>
      {note ? <p className="mt-0.5 text-[13px] leading-5 text-text-secondary">{note}</p> : null}
      {viewable ? (
        <div className="mt-3 flex gap-2 border-t border-border pt-3 max-sm:[&>*]:flex-1">
          <Button asChild variant="outline" size="touch">
            <Link href={row.href}>View {row.kind}</Link>
          </Button>
          {messageable && row.employer ? (
            <Button asChild variant="outline" size="touch">
              {/* No prefetch: opening this link starts or finds the conversation. */}
              <Link href={row.employer.messageHref} prefetch={false}>
                <MessageCircle aria-hidden />
                Message employer
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function TrackerSection({
  id,
  title,
  rows,
  statusOf,
  onWithdraw,
}: Readonly<{
  id: string;
  title: string;
  rows: ApplicationTrackerRow[];
  statusOf: (row: ApplicationTrackerRow) => string;
  onWithdraw: (row: ApplicationTrackerRow) => void;
}>) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="mb-2.5 flex items-baseline gap-2 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
        {title}
        <span className="text-[13px] font-normal tabular-nums text-muted-foreground">{rows.length}</span>
      </h2>
      <ul className="space-y-2.5">
        {rows.map((row) => (
          <TrackerCard key={row.id} row={row} status={statusOf(row)} onWithdraw={() => onWithdraw(row)} />
        ))}
      </ul>
    </section>
  );
}

/**
 * posting-applications-tracker: the member's applications in two groups, In
 * progress and Closed, with the employer's name and logo, a labelled stage
 * stepper at every width, and Withdraw in a menu behind a confirmation.
 */
export function ApplicationsTracker({ rows }: Readonly<{ rows: ApplicationTrackerRow[] }>) {
  const router = useRouter();
  const [kind, setKind] = useState<"all" | OpeningKind>("all");
  // Withdrawn here, shown until the refreshed page carries it: id -> the status it was withdrawn from.
  const [withdrawn, setWithdrawn] = useState<Record<string, string>>({});
  const [withdrawing, setWithdrawing] = useState<ApplicationTrackerRow | null>(null);
  // The last application asked about, so the dialog's words stay put while it closes.
  const [asked, setAsked] = useState<ApplicationTrackerRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const statusOf = (row: ApplicationTrackerRow) => (withdrawn[row.id] === row.status ? "withdrawn" : row.status);
  const jobs = rows.filter((row) => row.kind === "job").length;
  const gigs = rows.length - jobs;
  const visible = kind === "all" ? rows : rows.filter((row) => row.kind === kind);
  const grouped = (group: "active" | "closed") =>
    visible.filter(
      (row) =>
        applicationTrackerGroup({
          status: statusOf(row),
          openingClosed: row.opening === "closed",
          openingGone: row.opening === "gone",
        }) === group,
    );
  const active = grouped("active");
  const closed = grouped("closed");

  function askWithdraw(row: ApplicationTrackerRow) {
    setError(null);
    setAsked(row);
    setWithdrawing(row);
  }

  function confirmWithdraw() {
    const row = withdrawing;
    if (!row) return;
    setError(null);
    start(async () => {
      const result = await withdrawApplication(row.kind, row.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setWithdrawn((current) => ({ ...current, [row.id]: row.status }));
      setWithdrawing(null);
      toast.success("Application withdrawn");
      router.refresh();
    });
  }

  return (
    <div className="min-w-0 space-y-5">
      {jobs > 0 && gigs > 0 ? (
        <div
          className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
          role="group"
          aria-label="Show jobs or gigs"
        >
          <div className="flex min-w-max items-center gap-1.5">
            <FilterChip active={kind === "all"} count={rows.length} onClick={() => setKind("all")}>
              All
            </FilterChip>
            <FilterChip active={kind === "job"} count={jobs} onClick={() => setKind("job")}>
              Jobs
            </FilterChip>
            <FilterChip active={kind === "gig"} count={gigs} onClick={() => setKind("gig")}>
              Gigs
            </FilterChip>
          </div>
        </div>
      ) : null}
      {active.length > 0 ? (
        <TrackerSection id="applications-active" title="In progress" rows={active} statusOf={statusOf} onWithdraw={askWithdraw} />
      ) : null}
      {closed.length > 0 ? (
        <TrackerSection id="applications-closed" title="Closed" rows={closed} statusOf={statusOf} onWithdraw={askWithdraw} />
      ) : null}
      <ConfirmDialog
        open={withdrawing !== null}
        onOpenChange={(open) => {
          if (!open) setWithdrawing(null);
        }}
        title={`Withdraw from ${asked?.title ?? "this opening"}?`}
        body="The employer will see it as withdrawn. This can't be undone."
        confirmLabel="Withdraw application"
        cancelLabel="Keep application"
        destructive
        pending={pending}
        pendingLabel="Withdrawing…"
        error={error}
        onConfirm={confirmWithdraw}
      />
    </div>
  );
}
