import Link from "next/link";
import { ArrowUpRight, CalendarClock, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  credentialExpiry,
  credentialExpiryAlerts,
  EXPIRY_WARNING_DAYS,
  expiryPhrase,
} from "@/lib/domain/passport-ui-helpers";
import { cn } from "@/lib/utils";
import type { ProfileCertification } from "@/lib/types/identity";

/** Feature key: passport-credential-expiry-alerts */
export const PASSPORT_CREDENTIAL_EXPIRY_ALERTS_KEY = "passport-credential-expiry-alerts";

/**
 * Warns the owner about credentials that have expired or expire within the
 * warning window, computed from the expiry dates they entered. Renders nothing
 * when every credential is in date.
 */
export function CredentialExpiryAlerts({
  credentials,
  linkToSection = true,
  now = new Date(),
}: Readonly<{
  credentials: ProfileCertification[];
  linkToSection?: boolean;
  now?: Date;
}>) {
  const alerts = credentialExpiryAlerts(credentials, now);
  if (alerts.length === 0) return null;
  const expired = alerts.filter((a) => a.expiry.kind === "expired").length;
  const expiring = alerts.length - expired;
  const shown = alerts.slice(0, 4);
  const headline = [
    expired > 0 ? `${expired} expired` : null,
    expiring > 0 ? `${expiring} expiring within ${EXPIRY_WARNING_DAYS} days` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section
      aria-labelledby="credential-expiry-heading"
      className={cn(
        "rounded-lg border p-3.5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300 sm:p-4",
        expired > 0 ? "border-warning/30 bg-[#fbf3e8]/70" : "border-border bg-white",
      )}
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-md",
            expired > 0 ? "bg-white text-warning" : "bg-surface-muted text-muted-foreground",
          )}
          aria-hidden
        >
          {expired > 0 ? <TriangleAlert className="size-4" /> : <CalendarClock className="size-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="credential-expiry-heading" className="type-card">
            Credential renewals
          </h2>
          <p className="mt-0.5 text-sm leading-6 text-text-secondary">{headline}. Based on the expiry dates you entered.</p>
          <ul className="mt-2.5 divide-y divide-border/70 rounded-md border border-border bg-white">
            {shown.map(({ credential, expiry }) => (
              <li key={credential.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-foreground">{credential.name}</p>
                  {credential.issuer ? <p className="text-xs text-muted-foreground">{credential.issuer}</p> : null}
                </div>
                <Badge variant={expiry.kind === "expired" ? "danger" : "warning"} className="shrink-0">
                  <time dateTime={credential.expiryDate ?? undefined}>{expiryPhrase(expiry)}</time>
                </Badge>
              </li>
            ))}
          </ul>
          {alerts.length > shown.length ? (
            <p className="mt-1.5 text-xs text-muted-foreground">And {alerts.length - shown.length} more.</p>
          ) : null}
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Renewed? Add the new credential with its new dates, then remove the old one.
          </p>
          {linkToSection ? (
            <Link
              href="/passport?section=credentials"
              className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
            >
              Review credentials
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Small inline chip for a single credential row. Nothing when the credential is in date or has no expiry. */
export function CredentialExpiryChip({ expiryDate, now = new Date() }: Readonly<{ expiryDate: string | null; now?: Date }>) {
  const expiry = credentialExpiry(expiryDate, now);
  const phrase = expiryPhrase(expiry);
  if (!phrase) return null;
  return (
    <Badge variant={expiry.kind === "expired" ? "danger" : "warning"}>
      <CalendarClock className="size-3" aria-hidden />
      <time dateTime={expiryDate ?? undefined}>{phrase}</time>
    </Badge>
  );
}
