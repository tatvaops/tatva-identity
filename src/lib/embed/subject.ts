import { DEMO_RECORD_ID_LIKE, isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { initialsFromName, titleInitials } from "@/lib/domain/passport-strength";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { applyProfilePrivacy, publicViewer } from "@/lib/domain/visibility";
import type { Organisation, PublicProfile } from "@/lib/types/identity";

/**
 * What an embeddable badge or card may say about a person or organisation.
 *
 * Everything here is what an anonymous visitor may already see on the public
 * page. Verification labels come only from true flags on the record: a record
 * with none gets BADGE_UNVERIFIED_LINE, which makes no verification claim.
 */

/** Shown when no verification is on the record. Never implies verification. */
export const BADGE_UNVERIFIED_LINE = "Profile on IDENTITI";

export const PERSON_VERIFICATION_LABELS = {
  identity: "Identity verified",
  employment: "Employment verified",
  trade: "Trade verified",
} as const;

export const COMPANY_VERIFICATION_LABELS = {
  gst: "GST verified",
  kyc: "KYC verified",
} as const;

export type EmbedSubject = {
  kind: "person" | "company";
  id: string;
  /** Handle (person) or slug (company): the last segment of the badge and embed URLs. */
  key: string;
  name: string;
  /** Headline or tagline. Null when the record has none. */
  role: string | null;
  /** City, only when the record shows its location publicly. */
  city: string | null;
  /** Stored avatar or logo path or URL. Null means: render the monogram. */
  imagePath: string | null;
  /** Labels of verifications that are true on the record, in display order. */
  verifications: string[];
  /** Demonstration (seed) record: every surface must label it. */
  demo: boolean;
  /** Canonical site-relative public page. */
  path: string;
};

const DEMO_ID_MARKER = DEMO_RECORD_ID_LIKE.replace(/%/g, "").toLowerCase();

/**
 * Demonstration record, by either seed convention. isDemoRecordId covers the
 * first demo network; the larger network seed (ids such as
 * b2100000-0000-4000-8000-00000000001f, with a hex counter) is only caught by
 * the "-0000-4000-8000-" marker the operator lists already filter on. A badge
 * leaves the site, so it takes the wider rule: a live random id matching the
 * marker is vanishingly unlikely, and the cost would only be a "Demo" label.
 */
export function isEmbedDemoRecord(id: string | null | undefined): boolean {
  if (!id) return false;
  return isDemoRecordId(id) || (id.length === 36 && id.toLowerCase().includes(DEMO_ID_MARKER));
}

/** Only a literal `true` counts: null, undefined, "true" and 1 are not verified. */
function isTrue(value: unknown): boolean {
  return value === true;
}

export function personVerifications(flags: {
  identityVerified?: unknown;
  employmentVerified?: unknown;
  tradeVerified?: unknown;
}): string[] {
  const labels: string[] = [];
  if (isTrue(flags.identityVerified)) labels.push(PERSON_VERIFICATION_LABELS.identity);
  if (isTrue(flags.employmentVerified)) labels.push(PERSON_VERIFICATION_LABELS.employment);
  if (isTrue(flags.tradeVerified)) labels.push(PERSON_VERIFICATION_LABELS.trade);
  return labels;
}

export function companyVerifications(flags: { gstVerified?: unknown; kycVerified?: unknown }): string[] {
  const labels: string[] = [];
  if (isTrue(flags.gstVerified)) labels.push(COMPANY_VERIFICATION_LABELS.gst);
  if (isTrue(flags.kycVerified)) labels.push(COMPANY_VERIFICATION_LABELS.kyc);
  return labels;
}

function clean(value: string | null | undefined): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text : null;
}

export function embedPersonFromProfile(profile: PublicProfile): EmbedSubject {
  // The anonymous read already applies the audiences; this keeps the rule even
  // if a caller passes a profile loaded with a signed-in session.
  const visible = applyProfilePrivacy(profile, publicViewer());
  return {
    kind: "person",
    id: visible.id,
    key: visible.handle,
    name: clean(visible.fullName) ?? visible.handle,
    role: clean(visible.headline) ?? professionalTitleLabel(visible.professionalTitle),
    city: clean(visible.city),
    imagePath: clean(visible.avatarPath),
    verifications: personVerifications(visible),
    demo: isEmbedDemoRecord(visible.id),
    path: personPublicHref(visible.handle, visible.occupationMode),
  };
}

export function embedCompanyFromOrganisation(
  org: Pick<Organisation, "id" | "slug" | "name" | "tagline" | "industry" | "city" | "logoPath" | "passportKind">,
  flags: { gstVerified?: unknown; kycVerified?: unknown } = {},
): EmbedSubject {
  return {
    kind: "company",
    id: org.id,
    key: org.slug,
    name: clean(org.name) ?? org.slug,
    role: clean(org.tagline) ?? clean(org.industry),
    city: clean(org.city),
    imagePath: clean(org.logoPath),
    verifications: companyVerifications(flags),
    demo: isEmbedDemoRecord(org.id),
    path: brandPublicHref(org.passportKind, org.slug),
  };
}

/** The one-line status under the name: the true verifications, or the neutral line. */
export function badgeStatusLine(verifications: readonly string[]): string {
  return verifications.length > 0 ? verifications.join(" · ") : BADGE_UNVERIFIED_LINE;
}

/** Compact status for the small badge: the first verification plus a count of the rest. */
export function badgeCompactStatus(verifications: readonly string[]): string {
  if (verifications.length === 0) return BADGE_UNVERIFIED_LINE;
  const rest = verifications.length - 1;
  return rest > 0 ? `${verifications[0]} +${rest}` : verifications[0]!;
}

/** Accessible name of a badge or card. Says "verified" only when something is. */
export function badgeAccessibleLabel(subject: Pick<EmbedSubject, "name" | "verifications" | "demo">): string {
  const base =
    subject.verifications.length > 0
      ? `${subject.name} on IDENTITI: ${subject.verifications.join(", ")}`
      : `${subject.name}: ${BADGE_UNVERIFIED_LINE}`;
  return subject.demo ? `${base} (Demo record)` : base;
}

/**
 * Up to two initials for the monogram fallback: the same letters as the record's tile on the
 * site. A company takes its first two words, a person the first and last name.
 */
export function monogram(name: string, kind: EmbedSubject["kind"] = "person"): string {
  return (kind === "company" ? titleInitials(name) : initialsFromName(name)) || "?";
}
