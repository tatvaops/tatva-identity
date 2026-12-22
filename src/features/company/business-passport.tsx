import { CircleAlert, CircleCheck, CircleDashed, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { businessPassportAnchor, expiryText, ledgerSummaryLine, verificationLedger } from "@/features/company/company-record";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import { credentialStateLabel, organisationTypeLabel } from "@/lib/domain/org-config";
import type { OrgCredential, Organisation, VerificationState } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

function stateTone(state: VerificationState) {
  if (state === "verified") return { variant: "verify" as const, Icon: CircleCheck, icon: "text-verify" };
  if (state === "expired" || state === "revoked") return { variant: "warning" as const, Icon: CircleAlert, icon: "text-warning" };
  return { variant: "outline" as const, Icon: Clock, icon: "text-muted-foreground" };
}

const LISTED_NOTE = "Listed by the organisation, not yet submitted for verification.";

export function OrganisationMetricStrip({
  metrics,
  partial = false,
}: {
  metrics: { id: string; label: string; value: string }[];
  /** True when a read behind these figures failed: the strip says so instead of looking complete. */
  partial?: boolean;
}) {
  if (metrics.length === 0 && !partial) return null;
  return (
    <div className="rounded-lg border border-border bg-white px-4 py-4 sm:px-5 sm:py-4">
      {metrics.length > 0 ? (
        <dl aria-label="Organisation record" className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:flex lg:flex-wrap lg:gap-x-12">
          {metrics.map((metric) => (
            <div key={metric.id} className="min-w-0">
              <dt className="type-micro">{metric.label}</dt>
              <dd className="mt-1 text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">{metric.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {partial ? (
        <SectionUnavailable
          quiet
          what={metrics.length > 0 ? "some of this record, so these figures are incomplete" : "the record summary"}
          className={metrics.length > 0 ? "mt-3 border-t border-border pt-3" : undefined}
        />
      ) : null}
    </div>
  );
}

/**
 * Verification ledger. Leads with what is on record (verified, pending, expired or
 * revoked: every submitted state stays visible) and folds the standard checks nobody
 * has submitted into one quiet, expandable line. Records the organisation has listed but
 * not submitted are named there, and never counted as on record.
 */
export function BusinessPassport({
  org,
  credentials,
  unavailable = false,
}: {
  org: Organisation;
  credentials: OrgCredential[];
  /** The credentials read failed: say so instead of listing every check as not submitted. */
  unavailable?: boolean;
}) {
  const headingId = businessPassportAnchor(org.id);
  const ledger = verificationLedger(credentials);
  const notOnRecord = ledger.notSubmitted.length + ledger.listedOther.length;
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-white" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <p className="type-micro text-brand">Verification ledger</p>
          <h2 id={headingId} className="type-section mt-1 scroll-mt-24">
            Business passport
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            <span className="capitalize">{organisationTypeLabel(org.type)}</span> verification states. Documents are never public.
          </p>
        </div>
        {unavailable ? null : <p className="text-sm text-text-secondary">{ledgerSummaryLine(ledger)}</p>}
      </div>
      {unavailable ? (
        <div className="border-t border-border p-3 sm:p-4">
          <SectionUnavailable what="verification states" className="border-0 p-0 shadow-none sm:px-0" />
        </div>
      ) : (
        <>
          {ledger.onRecord.length > 0 ? (
            <ul className="divide-y divide-border border-t border-border">
              {ledger.onRecord.map((row) => {
                const tone = stateTone(row.state);
                const lapsed = row.state === "expired" || row.state === "revoked";
                const detail = [expiryText(row.expiryLabel, row.state), row.explanation].filter(Boolean).join(" · ");
                return (
                  <li
                    key={row.key}
                    className={cn("flex min-w-0 items-start gap-3 px-4 py-3 sm:px-5", lapsed && "bg-warning/5")}
                  >
                    <tone.Icon className={cn("mt-0.5 size-4 shrink-0", tone.icon)} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <p className="min-w-0 break-words text-sm font-medium text-foreground">{row.label}</p>
                        <Badge variant={tone.variant} className="capitalize">
                          {credentialStateLabel(row.state)}
                        </Badge>
                      </div>
                      {detail ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{detail}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {notOnRecord > 0 ? (
            <details className="group border-t border-border">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm text-text-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5 [&::-webkit-details-marker]:hidden">
                <span className="inline-flex min-w-0 items-center gap-2">
                  <CircleDashed className="size-4 shrink-0 text-border-strong" aria-hidden />
                  <span>
                    {ledger.notSubmitted.length > 0 ? (
                      <>
                        {ledger.notSubmitted.length} standard {ledger.notSubmitted.length === 1 ? "check" : "checks"} not
                        submitted
                      </>
                    ) : (
                      "Listed, not yet submitted"
                    )}
                    {ledger.notSubmitted.length > 0 && ledger.listed > 0 ? ` · ${ledger.listed} listed by the organisation` : null}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-medium text-brand group-open:hidden">Show</span>
                <span className="hidden shrink-0 text-xs font-medium text-brand group-open:inline">Hide</span>
              </summary>
              <ul className="grid gap-x-6 gap-y-2.5 border-t border-border bg-surface-muted/40 px-4 py-3.5 sm:grid-cols-2 sm:px-5">
                {ledger.notSubmitted.map((category) => (
                  <li key={category.id} className="min-w-0">
                    <p className="text-sm font-medium text-text-secondary">{category.label}</p>
                    <p className="text-xs leading-5 text-muted-foreground">{category.explanation}</p>
                    {category.listedAs.map((name, index) => (
                      <p key={`${name}-${index}`} className="mt-0.5 break-words text-xs leading-5 text-text-secondary">
                        {name.toLowerCase() === category.label.toLowerCase() ? (
                          LISTED_NOTE
                        ) : (
                          <>
                            <span className="font-medium">{name}</span>: {LISTED_NOTE.toLowerCase()}
                          </>
                        )}
                      </p>
                    ))}
                  </li>
                ))}
                {ledger.listedOther.map((record) => (
                  <li key={record.key} className="min-w-0">
                    <p className="break-words text-sm font-medium text-text-secondary">{record.label}</p>
                    <p className="text-xs leading-5 text-muted-foreground">{LISTED_NOTE}</p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
    </section>
  );
}
