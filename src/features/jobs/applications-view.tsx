"use client";

import { useRouter } from "next/navigation";
import { useTransition, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { MessageCircle } from "lucide-react";
import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { startGigConversation, startJobConversation } from "@/lib/actions/messaging";
import { updateGigApplicationStatus, updateJobApplicationStatus, withdrawApplication } from "@/lib/actions/opportunity";
import {
  applicationStatusLabel,
  canApplicantWithdraw,
  canOperatorTransition,
  normalizeApplicationStatus,
  operatorApplicationStatuses,
  type ApplicationStatus,
} from "@/lib/domain/application-lifecycle";
import { cn } from "@/lib/utils";
import type { OpportunityApplication } from "@/lib/types/identity";

const TAP = "h-11 sm:h-9";

/** The forward pipeline, in order. Rejected / withdrawn are end states shown separately. */
const PIPELINE: ApplicationStatus[] = ["submitted", "reviewing", "shortlisted", "interview", "accepted"];

function statusVariant(status: string) {
  const current = normalizeApplicationStatus(status);
  if (current === "accepted") return "success" as const;
  if (current === "rejected" || current === "withdrawn") return "muted" as const;
  if (current === "shortlisted" || current === "interview") return "primary" as const;
  return "outline" as const;
}

function safeDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : format(date, "d MMM yyyy");
}

/**
 * Shows where the application currently sits in the pipeline. Segments before the current
 * stage are drawn as "passed position", not as recorded events: operators can move an
 * application straight to a later stage, so we only claim the current status.
 */
function StatusTrack({ status }: { status: string }) {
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
        Current status: {applicationStatusLabel(status)}
        {ended ? "" : `, stage ${index + 1} of ${PIPELINE.length}`}.
      </p>
      {ended ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {current === "withdrawn" ? "You withdrew this application." : "This application was not taken forward."}
        </p>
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
        body={`People who apply to this ${kind} with their IDENTITI passport appear here. You can then move them through review, shortlist and interview, and message them directly.`}
      />
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">
        {applications.length} {applications.length === 1 ? "application" : "applications"} · status changes are saved
        to the live application record.
      </p>
      <ul className="space-y-4">
        {applications.map((application) => (
          <li key={application.id} className="overflow-hidden rounded-lg border border-border bg-white">
            {application.profile ? (
              <DirectoryList className="rounded-none border-0">
                <DirectoryListItem>
                  <PersonCard profile={application.profile} />
                </DirectoryListItem>
              </DirectoryList>
            ) : (
              <p className="px-4 py-3 text-sm text-muted-foreground">Applicant profile is not public.</p>
            )}
            <div className="space-y-4 border-t border-border px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="type-micro">Status</span>
                  <Badge variant={statusVariant(application.status)}>{applicationStatusLabel(application.status)}</Badge>
                </div>
                {safeDate(application.createdAt) ? (
                  <p className="type-meta">Applied {safeDate(application.createdAt)}</p>
                ) : null}
              </div>
              <StatusTrack status={application.status} />
              <fieldset>
                <legend className="type-micro mb-2">Move to</legend>
                <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 lg:flex lg:flex-wrap">
                  {operatorApplicationStatuses(kind).map((status) => {
                    const isCurrent = normalizeApplicationStatus(application.status) === status;
                    return (
                      <Button
                        key={status}
                        size="sm"
                        className={TAP}
                        variant={isCurrent ? "default" : "outline"}
                        aria-pressed={isCurrent}
                        disabled={pending || !canOperatorTransition(application.status, status)}
                        onClick={() =>
                          start(async () => {
                            const result =
                              kind === "job"
                                ? await updateJobApplicationStatus({ id: application.id, status })
                                : await updateGigApplicationStatus({ id: application.id, status });
                            if (!result.ok) setError(result.error);
                            else router.refresh();
                          })
                        }
                      >
                        {applicationStatusLabel(status)}
                      </Button>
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
                    onClick={() =>
                      start(async () => {
                        const result =
                          kind === "job" && jobId
                            ? await startJobConversation(jobId, application.profileId)
                            : gigId
                              ? await startGigConversation(gigId, application.profileId)
                              : { ok: false as const, error: "Missing conversation target" };
                        if (!result.ok) setError(result.error);
                        else if (result.id) router.push(`/messages?c=${result.id}`);
                      })
                    }
                  >
                    <MessageCircle aria-hidden />
                    Message applicant
                  </Button>
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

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
  }[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <ul className="space-y-3" aria-label="Your applications">
        {rows.map((row) => {
          const applied = safeDate(row.createdAt);
          return (
            <li key={row.id} className="overflow-hidden rounded-lg border border-border bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <p className="type-micro">{row.kind === "job" ? "Job" : "Gig"}</p>
                    <Link
                      className="type-card mt-1 block break-words text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:underline focus-visible:outline-none"
                      href={row.href}
                    >
                      {row.title}
                    </Link>
                    {applied ? <p className="type-meta mt-1">Applied {applied}</p> : null}
                  </div>
                  <Badge variant={statusVariant(row.status)}>{applicationStatusLabel(row.status)}</Badge>
                </div>
                <div className="mt-4">
                  <StatusTrack status={row.status} />
                </div>
                {canApplicantWithdraw(row.status) ? (
                  <div className="mt-4 flex justify-end border-t border-border pt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      className={cn(TAP, "w-full sm:w-auto")}
                      disabled={pending}
                      aria-busy={pending && busyId === row.id}
                      onClick={() => {
                        setBusyId(row.id);
                        start(async () => {
                          const result = await withdrawApplication(row.kind, row.id);
                          if (!result.ok) setError(result.error);
                          else router.refresh();
                        });
                      }}
                    >
                      {pending && busyId === row.id ? "Withdrawing…" : "Withdraw application"}
                    </Button>
                  </div>
                ) : null}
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
