import Link from "next/link";
import { BadgeCheck, CircleAlert, ShieldQuestion } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { verificationLedger } from "@/features/company/company-record";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import { lapsedCredentialCount, verifiedTrustBadges } from "@/lib/domain/company-ui-profile";
import { noChecksLabel } from "@/lib/domain/demo";
import type { OrgCredential } from "@/lib/types/identity";

/**
 * Feature "company-trust-badges": named trust labels in the company hero, one per
 * verified business credential (GST verified, Registered business, PAN verified...).
 * Built only from verification states on file; lapsed credentials are called out.
 */
export function CompanyTrustBadges({
  organisationId,
  credentials,
  ledgerHref,
  ledgerLabel,
  unavailable = false,
}: {
  organisationId: string;
  credentials: OrgCredential[];
  /** Where the ledger summary points, e.g. the business passport section or public passport. */
  ledgerHref?: string;
  /** Link text when `ledgerHref` leads somewhere other than the ledger, e.g. "Credentials". */
  ledgerLabel?: string;
  /** The credentials read failed: never claim "no verified credential" on a failed read. */
  unavailable?: boolean;
}) {
  if (unavailable) {
    return (
      <div className="min-w-0">
        <p className="type-micro text-muted-foreground">Trust labels</p>
        <SectionUnavailable quiet what="verification status" className="mt-2" />
      </div>
    );
  }
  const badges = verifiedTrustBadges(credentials);
  const lapsed = lapsedCredentialCount(credentials);
  const ledger = verificationLedger(credentials);
  // The hero stays short: the count of standard checks on record, or just the link's target.
  // Verified and lapsed credentials are spelled out as labels right below.
  const summary =
    ledger.standardOnRecord > 0
      ? `${ledger.standardOnRecord} of ${ledger.standardTotal} business checks on record`
      : "Verification ledger";

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="type-micro text-muted-foreground">Trust labels</p>
        {ledgerHref ? (
          <Link
            href={ledgerHref}
            className="inline-flex min-h-11 items-center text-xs font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          >
            {ledgerLabel ?? summary}
          </Link>
        ) : (
          <p className="text-xs text-muted-foreground">{summary}</p>
        )}
      </div>
      <ul className="mt-2 flex flex-wrap items-center gap-2" aria-label="Verified business credentials">
        {badges.map((badge, index) => (
          <li
            key={badge.key}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:fill-mode-both motion-safe:duration-300"
            style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
          >
            <Badge variant="verify" className="px-2 py-1 text-xs">
              <BadgeCheck className="size-3.5" aria-hidden />
              {badge.label}
            </Badge>
          </li>
        ))}
        {badges.length === 0 ? (
          <li className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldQuestion className="size-3.5" aria-hidden />
            {noChecksLabel(organisationId, "No verified business credential yet")}
          </li>
        ) : null}
        {lapsed > 0 ? (
          <li>
            <Badge variant="warning" className="px-2 py-1 text-xs">
              <CircleAlert className="size-3.5" aria-hidden />
              {lapsed === 1 ? "1 credential lapsed" : `${lapsed} credentials lapsed`}
            </Badge>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
