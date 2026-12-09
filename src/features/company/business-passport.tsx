import { CircleAlert, CircleCheck, CircleDashed, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  BUSINESS_CREDENTIAL_CATEGORIES,
  credentialStateLabel,
  organisationTypeLabel,
} from "@/lib/domain/org-config";
import type { OrgCredential, Organisation, VerificationState } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

type CredentialState = VerificationState | "not_submitted";

function stateTone(state: CredentialState) {
  if (state === "verified") return { variant: "verify" as const, Icon: CircleCheck, icon: "text-verify" };
  if (state === "expired" || state === "revoked") return { variant: "warning" as const, Icon: CircleAlert, icon: "text-warning" };
  if (state === "not_submitted") return { variant: "muted" as const, Icon: CircleDashed, icon: "text-border-strong" };
  return { variant: "outline" as const, Icon: Clock, icon: "text-muted-foreground" };
}

export function OrganisationMetricStrip({ metrics }: { metrics: { id: string; label: string; value: string }[] }) {
  if (metrics.length === 0) return null;
  return (
    <dl
      aria-label="Organisation record"
      className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-lg border border-border bg-white px-4 py-4 sm:grid-cols-3 sm:px-5 sm:py-4 lg:flex lg:flex-wrap lg:gap-x-12"
    >
      {metrics.map((metric) => (
        <div key={metric.id} className="min-w-0">
          <dt className="type-micro">{metric.label}</dt>
          <dd className="mt-1 text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">{metric.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BusinessPassport({
  org,
  credentials,
}: {
  org: Organisation;
  credentials: OrgCredential[];
}) {
  const byCategory = new Map(credentials.map((c) => [c.category.toLowerCase(), c]));
  const verifiedCount = BUSINESS_CREDENTIAL_CATEGORIES.filter(
    (category) => byCategory.get(category.id)?.verificationState === "verified",
  ).length;
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-white" aria-labelledby={`business-passport-${org.id}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <p className="type-micro text-brand">Verification ledger</p>
          <h2 id={`business-passport-${org.id}`} className="type-section mt-1">
            Business passport
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            <span className="capitalize">{organisationTypeLabel(org.type)}</span> verification states. Documents are never public.
          </p>
        </div>
        <p className="text-sm text-text-secondary">
          <span className="font-semibold text-foreground tabular-nums">{verifiedCount}</span> of {BUSINESS_CREDENTIAL_CATEGORIES.length} checks verified
        </p>
      </div>
      <ul className="divide-y divide-border">
        {BUSINESS_CREDENTIAL_CATEGORIES.map((category) => {
          const record = byCategory.get(category.id);
          const state = (record?.verificationState ?? "not_submitted") as CredentialState;
          const tone = stateTone(state);
          return (
            <li
              key={category.id}
              className={cn(
                "flex min-w-0 items-start gap-3 px-4 py-3 sm:px-5",
                state === "expired" && "bg-warning/5",
              )}
            >
              <tone.Icon className={cn("mt-0.5 size-4 shrink-0", tone.icon)} aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="text-sm font-medium text-foreground">{record?.name ?? category.label}</p>
                  <Badge variant={tone.variant} className="capitalize">
                    {credentialStateLabel(state)}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{category.explanation}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
