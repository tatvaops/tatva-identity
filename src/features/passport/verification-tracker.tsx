import { ArrowUpRight, Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EditorLink } from "@/features/passport/passport-me-client";
import { verificationTracks, type VerificationTrack } from "@/lib/domain/passport-ui-helpers";
import { cn } from "@/lib/utils";
import type { Experience, ProfileCertification, ProfileSkill } from "@/lib/types/identity";

/** Feature key: passport-verification-tracker */
export const PASSPORT_VERIFICATION_TRACKER_KEY = "passport-verification-tracker";

const STATUS: Record<VerificationTrack["status"], { label: string; variant: "verify" | "primary" | "outline" | "muted" }> = {
  verified: { label: "Verified", variant: "verify" },
  in_review: { label: "In review", variant: "primary" },
  started: { label: "Started", variant: "outline" },
  not_started: { label: "Not started", variant: "muted" },
};

/**
 * Step-by-step verification status for identity, employment, credentials and
 * skills. Every step is derived from stored states (verification flags,
 * experience source, credential state, skill level, files in the vault).
 */
export function VerificationTracker({
  identityVerified,
  employmentVerified,
  documentCount,
  experiences,
  certifications,
  skills,
  pendingChecks,
  className,
}: Readonly<{
  identityVerified: boolean;
  employmentVerified: boolean;
  documentCount: number | null;
  experiences: Experience[];
  certifications: ProfileCertification[];
  skills: ProfileSkill[];
  /** Kinds of check the member asked for that wait for review ("identity", "employment"). */
  pendingChecks?: readonly string[];
  className?: string;
}>) {
  const tracks = verificationTracks({
    identityVerified,
    employmentVerified,
    documentCount,
    experiences,
    certifications,
    skills,
    pendingChecks,
  });
  const verified = tracks.filter((t) => t.status === "verified").length;

  return (
    <section
      aria-labelledby="verification-tracker-heading"
      className={cn("rounded-lg border border-border bg-white p-3.5 sm:p-4", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="type-micro text-brand">Verification status</p>
          <h2 id="verification-tracker-heading" className="type-section mt-1">
            Where each check stands
          </h2>
        </div>
        <p className="type-meta text-muted-foreground">
          {verified} of {tracks.length} areas have a completed check
        </p>
      </div>
      <ol className="mt-3 grid gap-2.5 sm:grid-cols-2 sm:gap-3">
        {tracks.map((track) => (
          <li key={track.id} className="rounded-md border border-border p-3 sm:p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="type-card">{track.title}</h3>
              <Badge variant={STATUS[track.status].variant}>{STATUS[track.status].label}</Badge>
            </div>
            <ol className="mt-2.5 space-y-0" aria-label={`${track.title} steps`}>
              {track.steps.map((step, index) => {
                const last = index === track.steps.length - 1;
                return (
                  <li key={step.id} className="relative flex gap-2.5 pb-2.5 last:pb-0">
                    {!last ? (
                      <span
                        aria-hidden
                        className={cn(
                          "absolute top-6 bottom-0 left-[0.6875rem] w-px",
                          step.state === "done" ? "bg-verify/40" : "bg-border",
                        )}
                      />
                    ) : null}
                    <span
                      aria-hidden
                      className={cn(
                        "relative mt-0.5 grid size-[1.375rem] shrink-0 place-items-center rounded-full border text-[10px] font-semibold",
                        step.state === "done" && "border-verify bg-verify text-white",
                        step.state === "current" && "border-brand bg-white text-brand ring-4 ring-brand/10",
                        step.state === "todo" && "border-border bg-white text-muted-foreground",
                      )}
                    >
                      {step.state === "done" ? <Check className="size-3" strokeWidth={3} /> : index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className={cn("text-sm font-medium", step.state === "todo" ? "text-muted-foreground" : "text-foreground")}>
                        {step.label}
                        <span className="sr-only">
                          {step.state === "done" ? " (done)" : step.state === "current" ? " (next step)" : " (not yet)"}
                        </span>
                      </p>
                      <p className="text-xs leading-5 text-muted-foreground">{step.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {track.note ? <p className="mt-2 text-xs font-medium text-warning">{track.note}</p> : null}
            {track.fix ? (
              // Opens the window on this page when it is here (Request a check), else follows the link.
              <EditorLink
                href={track.fix.href}
                className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-9"
              >
                {track.fix.label}
                <ArrowUpRight className="size-3.5" aria-hidden />
              </EditorLink>
            ) : null}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Checks are completed by organisations and the Tatva team. Nothing here is marked verified until a check is recorded.
      </p>
    </section>
  );
}
