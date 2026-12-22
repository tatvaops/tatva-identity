/**
 * Pure helpers for the passport workspace, document vault and public passport
 * UI. No I/O, no invented numbers: everything is derived from fields the app
 * already loads (credential dates and states, experience sources, document
 * labels and upload dates).
 */

import { AVAILABILITY_COPY } from "@/lib/domain/availability";
import { passportEditHref } from "@/lib/domain/passport-links";
import { resolvePassportSection } from "@/lib/domain/passport-workspace";
import type {
  AvailabilityStatus,
  Experience,
  ProfileCertification,
  ProfileSkill,
} from "@/lib/types/identity";

const DAY_MS = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Credential expiry                                                   */
/* ------------------------------------------------------------------ */

export const EXPIRY_WARNING_DAYS = 90;

export type CredentialExpiry =
  | { kind: "no_expiry" }
  | { kind: "invalid_date" }
  | { kind: "expired"; daysAgo: number }
  | { kind: "expiring"; daysLeft: number }
  | { kind: "valid"; daysLeft: number };

/** Parses YYYY-MM-DD (or any ISO string) to a UTC midnight timestamp. */
function utcDay(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (match) return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
}

function todayUtc(now: Date) {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

export function credentialExpiry(
  expiryDate: string | null | undefined,
  now: Date = new Date(),
  warningDays: number = EXPIRY_WARNING_DAYS,
): CredentialExpiry {
  if (!expiryDate) return { kind: "no_expiry" };
  const day = utcDay(expiryDate);
  if (day === null) return { kind: "invalid_date" };
  const diff = Math.round((day - todayUtc(now)) / DAY_MS);
  if (diff < 0) return { kind: "expired", daysAgo: -diff };
  if (diff <= warningDays) return { kind: "expiring", daysLeft: diff };
  return { kind: "valid", daysLeft: diff };
}

export function expiryPhrase(expiry: CredentialExpiry): string | null {
  switch (expiry.kind) {
    case "expired":
      return expiry.daysAgo === 0 ? "Expired today" : `Expired ${expiry.daysAgo} ${expiry.daysAgo === 1 ? "day" : "days"} ago`;
    case "expiring":
      if (expiry.daysLeft === 0) return "Expires today";
      return `Expires in ${expiry.daysLeft} ${expiry.daysLeft === 1 ? "day" : "days"}`;
    case "valid":
      return null;
    default:
      return null;
  }
}

export type ExpiryAlert = {
  credential: ProfileCertification;
  expiry: Extract<CredentialExpiry, { kind: "expired" } | { kind: "expiring" }>;
};

/**
 * Credentials that are past their expiry date or inside the warning window.
 * Revoked credentials are left out: renewing them is not the owner's fix.
 * Expired first (longest ago first), then soonest to expire.
 */
export function credentialExpiryAlerts(
  credentials: ProfileCertification[],
  now: Date = new Date(),
  warningDays: number = EXPIRY_WARNING_DAYS,
): ExpiryAlert[] {
  const alerts: ExpiryAlert[] = [];
  for (const credential of credentials) {
    if (credential.verificationState === "revoked") continue;
    const expiry = credentialExpiry(credential.expiryDate, now, warningDays);
    if (expiry.kind === "expired" || expiry.kind === "expiring") alerts.push({ credential, expiry });
  }
  return alerts.sort((a, b) => {
    if (a.expiry.kind !== b.expiry.kind) return a.expiry.kind === "expired" ? -1 : 1;
    if (a.expiry.kind === "expired" && b.expiry.kind === "expired") return b.expiry.daysAgo - a.expiry.daysAgo;
    if (a.expiry.kind === "expiring" && b.expiry.kind === "expiring") return a.expiry.daysLeft - b.expiry.daysLeft;
    return 0;
  });
}

/* ------------------------------------------------------------------ */
/* Verification tracker                                                */
/* ------------------------------------------------------------------ */

export type TrackStepState = "done" | "current" | "todo";

export type TrackStep = { id: string; label: string; detail: string; state: TrackStepState };

export type VerificationTrack = {
  id: "identity" | "employment" | "credentials" | "skills";
  title: string;
  status: "verified" | "in_review" | "started" | "not_started";
  steps: TrackStep[];
  fix: { label: string; href: string } | null;
  note: string | null;
};

const plural = (count: number, one: string, many: string = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function stepsFrom(defs: Array<{ id: string; label: string; detail: string; done: boolean }>): TrackStep[] {
  let currentAssigned = false;
  return defs.map((def) => {
    if (def.done) return { ...def, state: "done" as const };
    if (!currentAssigned) {
      currentAssigned = true;
      return { id: def.id, label: def.label, detail: def.detail, state: "current" as const };
    }
    return { id: def.id, label: def.label, detail: def.detail, state: "todo" as const };
  });
}

function vaultDetail(docs: number | null, identityVerified: boolean): string {
  if (docs === null) return "Open the vault to check your files";
  if (docs > 0) return plural(docs, "file") + " on file";
  return identityVerified ? "Not needed. Identity is already verified" : "No files yet";
}

/** What a check step says while it is not complete. A pending request is said; an unread list is not. */
function checkDetail(done: boolean, pending: boolean, doneText: string): string {
  if (done) return doneText;
  return pending ? "Requested · waiting for review" : "No check recorded yet";
}

function rolesDetail(roles: number, orgConfirmed: number): string {
  if (roles === 0) return "No roles yet";
  return orgConfirmed > 0 ? `${plural(roles, "role")} · ${orgConfirmed} confirmed by an organisation` : plural(roles, "role");
}

export function verificationTracks(input: {
  identityVerified: boolean;
  /** The operator-recorded employment check (profiles.employment_verified). It names no organisation. */
  employmentVerified: boolean;
  documentCount: number | null;
  experiences: Pick<Experience, "source">[];
  certifications: Pick<ProfileCertification, "verificationState">[];
  skills: Pick<ProfileSkill, "verificationLevel">[];
  /**
   * Kinds of check the person asked for that wait for review ("identity", "employment").
   * Optional: without it nothing is said about requests.
   */
  pendingChecks?: readonly string[];
}): VerificationTrack[] {
  const docs = input.documentCount;
  const identityDocs = docs !== null && docs > 0;
  const pending = new Set(input.pendingChecks ?? []);
  const identityPending = !input.identityVerified && pending.has("identity");
  const identity: VerificationTrack = {
    id: "identity",
    title: "Identity",
    // The vault is general purpose (certificates, drawings, KYC files), so a
    // file in it is not evidence that an identity check has begun.
    status: input.identityVerified ? "verified" : identityPending ? "in_review" : "not_started",
    steps: stepsFrom([
      {
        id: "documents",
        label: "Files in private vault",
        detail: vaultDetail(docs, input.identityVerified),
        done: identityDocs || input.identityVerified,
      },
      {
        id: "checked",
        label: "Identity check completed",
        detail: checkDetail(input.identityVerified, identityPending, "Verified. Document numbers stay private"),
        done: input.identityVerified,
      },
    ]),
    fix: input.identityVerified ? null : { label: identityDocs ? "Review documents" : "Upload a document", href: "/passport/documents" },
    note: null,
  };

  // The employment step is the operator check. It names no organisation, so it is never called an
  // employer confirmation; roles an organisation confirmed are counted on the roles step instead.
  const roles = input.experiences.length;
  const orgConfirmed = input.experiences.filter((e) => e.source === "organisation_verified").length;
  const employmentPending = !input.employmentVerified && pending.has("employment");
  let employmentFix: VerificationTrack["fix"] = null;
  if (roles === 0) employmentFix = { label: "Add a role", href: passportEditHref("experience") };
  else if (!input.employmentVerified && !employmentPending) employmentFix = { label: "Request a check", href: passportEditHref("verification") };
  const employment: VerificationTrack = {
    id: "employment",
    title: "Employment",
    status: input.employmentVerified ? "verified" : employmentPending ? "in_review" : roles > 0 ? "started" : "not_started",
    steps: stepsFrom([
      {
        id: "roles",
        label: "Roles added",
        detail: rolesDetail(roles, orgConfirmed),
        done: roles > 0,
      },
      {
        id: "checked",
        label: "Employment check by Tatva",
        detail: checkDetail(input.employmentVerified, employmentPending, "Complete. It does not name an organisation"),
        done: input.employmentVerified,
      },
    ]),
    fix: employmentFix,
    note: null,
  };

  const certs = input.certifications;
  const verifiedCerts = certs.filter((c) => c.verificationState === "verified").length;
  const pendingCerts = certs.filter((c) => c.verificationState === "pending").length;
  const lapsedCerts = certs.filter((c) => c.verificationState === "expired" || c.verificationState === "revoked").length;
  const credentials: VerificationTrack = {
    id: "credentials",
    title: "Credentials",
    status: verifiedCerts > 0 ? "verified" : pendingCerts > 0 ? "in_review" : certs.length > 0 ? "started" : "not_started",
    steps: stepsFrom([
      {
        id: "added",
        label: "Credentials added",
        detail: certs.length > 0 ? plural(certs.length, "credential") : "None yet",
        done: certs.length > 0,
      },
      {
        id: "review",
        label: "Submitted for review",
        detail: pendingCerts > 0 ? `${pendingCerts} pending review` : "Nothing pending",
        done: pendingCerts > 0 || verifiedCerts > 0,
      },
      {
        id: "verified",
        label: "Verified",
        detail: verifiedCerts > 0 ? `${verifiedCerts} verified` : "None verified yet",
        done: verifiedCerts > 0,
      },
    ]),
    fix: certs.length === 0 ? { label: "Add a credential", href: passportEditHref("certification") } : null,
    note: lapsedCerts > 0 ? `${plural(lapsedCerts, "credential")} expired or revoked` : null,
  };

  // A peer endorsement is not a recorded verification check, so it never
  // moves the track to "verified".
  const verifiedSkills = input.skills.filter(
    (s) =>
      s.verificationLevel === "employer_verified" ||
      s.verificationLevel === "certification_verified" ||
      s.verificationLevel === "tatva_verified",
  ).length;
  const endorsedSkills = input.skills.filter((s) => s.verificationLevel === "community_endorsed").length;
  const skills: VerificationTrack = {
    id: "skills",
    title: "Skills",
    status: verifiedSkills > 0 ? "verified" : input.skills.length > 0 ? "started" : "not_started",
    steps: stepsFrom([
      {
        id: "listed",
        label: "Skills listed",
        detail: input.skills.length > 0 ? plural(input.skills.length, "skill") : "None yet",
        done: input.skills.length > 0,
      },
      {
        id: "backed",
        label: "Verified by an employer, certificate or Tatva",
        detail:
          verifiedSkills > 0 || endorsedSkills > 0
            ? `${endorsedSkills} endorsed, ${verifiedSkills} verified`
            : input.skills.length > 0
              ? "All self declared"
              : "None verified yet",
        done: verifiedSkills > 0,
      },
    ]),
    fix: input.skills.length === 0 ? { label: "Add a skill", href: passportEditHref("skill") } : null,
    note: null,
  };

  return [identity, employment, credentials, skills];
}

/* ------------------------------------------------------------------ */
/* The member's own passport page: sections                            */
/* ------------------------------------------------------------------ */

/** Sections of the member's own passport page, in the order the switcher lists them. */
export const PASSPORT_ME_SECTIONS = [
  "employment",
  "skills",
  "evidence",
  "projects",
  "credentials",
  "references",
  "education",
  "services",
  "availability",
  "checks",
  "documents",
] as const;

export type PassportMeSection = (typeof PASSPORT_ME_SECTIONS)[number];

/** The overview ("identity") or one section. Checks exists only on this page, so it is resolved here. */
export function resolveMeSection(section?: string | null): "identity" | PassportMeSection {
  const raw = section?.trim();
  if (raw === "checks" || raw === "verification") return "checks";
  return resolvePassportSection(raw) as "identity" | PassportMeSection;
}

export const PASSPORT_ME_SECTION_LABEL: Record<PassportMeSection, string> = {
  employment: "Employment",
  skills: "Skills",
  evidence: "Work photos & evidence",
  projects: "Projects",
  credentials: "Credentials",
  references: "References",
  education: "Education",
  services: "Services",
  availability: "Availability",
  checks: "Checks",
  documents: "Documents",
};

/** What an empty section invites, and where that opens: the add window itself where there is one. */
const SECTION_ADD: Record<PassportMeSection, { label: string; href: string }> = {
  employment: { label: "Add a role", href: passportEditHref("experience") },
  skills: { label: "Add a skill", href: passportEditHref("skill") },
  evidence: { label: "Add a work photo", href: passportEditHref("evidence") },
  projects: { label: "Add a project", href: passportEditHref("project") },
  credentials: { label: "Add a credential", href: passportEditHref("certification") },
  references: { label: "Ask for one", href: "/passport?section=references" },
  education: { label: "Add training", href: passportEditHref("education") },
  services: { label: "Add a service", href: passportEditHref("service") },
  availability: { label: "Set availability", href: passportEditHref("availability") },
  checks: { label: "Request a check", href: "/passport?section=checks" },
  documents: { label: "Upload a file", href: "/passport/documents" },
};

export type SectionTone = "verified" | "warning" | "brand" | "neutral";

export type SectionSummary = {
  id: PassportMeSection;
  label: string;
  /** What is listed, counted from loaded rows ("2 roles"). Null when empty or not read. */
  count: string | null;
  /** One state worth seeing at a glance ("1 expired"), or null. */
  state: { text: string; tone: SectionTone } | null;
  /** Nothing listed yet: the tile offers `add` instead of a count. */
  empty: boolean;
  /** The read failed: no count and no invitation, since either would be a guess. */
  unavailable: boolean;
  /** The invitation an empty section shows ("Add a role"). */
  add: string;
  href: string;
};

/** Counts for the section switcher. Null means the read failed, never "none". */
export type SectionCounts = {
  roles: { total: number; employerConfirmed: number } | null;
  skills: { total: number; verified: number } | null;
  /** Photos, site skills and evidence items, and how many of them a check confirmed. */
  evidence: { photos: number; siteSkills: number; items: number; verified: number } | null;
  projects: { total: number; verified: number } | null;
  credentials: { total: number; expired: number; expiring: number; verified: number } | null;
  references: number | null;
  education: number | null;
  services: number | null;
  availability: string;
  /** Verification areas with a completed check, out of `total`, and requests waiting for review. */
  checks: { complete: number; total: number; inReview: number };
  /** Files in the private vault; null when the count was not read (then no number is shown). */
  documents: number | null;
};

function evidenceCount(evidence: NonNullable<SectionCounts["evidence"]>): string | null {
  const parts = [
    evidence.photos > 0 ? plural(evidence.photos, "photo") : null,
    evidence.siteSkills > 0 ? plural(evidence.siteSkills, "site skill") : null,
    evidence.items > 0 ? plural(evidence.items, "item") : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.slice(0, 2).join(" · ") : null;
}

function credentialState(credentials: NonNullable<SectionCounts["credentials"]>): SectionSummary["state"] {
  if (credentials.expired > 0) return { text: `${credentials.expired} expired`, tone: "warning" };
  if (credentials.expiring > 0) return { text: `${credentials.expiring} expiring soon`, tone: "warning" };
  if (credentials.verified > 0) return { text: `${credentials.verified} verified`, tone: "verified" };
  return null;
}

function verifiedState(verified: number): SectionSummary["state"] {
  return verified > 0 ? { text: `${verified} verified`, tone: "verified" } : null;
}

/** One summary per section, from rows the page already loaded. Nothing is estimated. */
export function passportSectionSummaries(counts: SectionCounts): SectionSummary[] {
  const make = (
    id: PassportMeSection,
    read: { count: string | null; state?: SectionSummary["state"] } | null,
  ): SectionSummary => {
    const unavailable = read === null;
    const empty = !unavailable && read.count === null;
    return {
      id,
      label: PASSPORT_ME_SECTION_LABEL[id],
      count: read?.count ?? null,
      state: read?.state ?? null,
      empty,
      unavailable,
      add: SECTION_ADD[id].label,
      href: empty ? SECTION_ADD[id].href : id === "documents" ? "/passport/documents" : `/passport?section=${id}`,
    };
  };
  const counted = (value: number | null, one: string) =>
    value === null ? null : { count: value > 0 ? plural(value, one) : null };
  const { roles, skills, evidence, projects, credentials, checks } = counts;
  const availability = AVAILABILITY_COPY[counts.availability as AvailabilityStatus]?.label ?? "Not set";
  return [
    make(
      "employment",
      roles && {
        count: roles.total > 0 ? plural(roles.total, "role") : null,
        state: roles.employerConfirmed > 0 ? { text: `${roles.employerConfirmed} employer confirmed`, tone: "verified" } : null,
      },
    ),
    make("skills", skills && { count: skills.total > 0 ? plural(skills.total, "skill") : null, state: verifiedState(skills.verified) }),
    make(
      "evidence",
      evidence && {
        count: evidenceCount(evidence),
        state: evidence.verified > 0 ? verifiedState(evidence.verified) : evidenceCount(evidence) ? { text: "Claimed", tone: "neutral" } : null,
      },
    ),
    make("projects", projects && { count: projects.total > 0 ? plural(projects.total, "project") : null, state: verifiedState(projects.verified) }),
    make(
      "credentials",
      credentials && { count: credentials.total > 0 ? plural(credentials.total, "credential") : null, state: credentialState(credentials) },
    ),
    make("references", counted(counts.references, "reference")),
    make("education", counted(counts.education, "record")),
    make("services", counted(counts.services, "service")),
    make("availability", { count: availability }),
    make("checks", {
      count: checks.complete > 0 || checks.inReview > 0 ? `${checks.complete} of ${checks.total} complete` : null,
      state: checks.inReview > 0 ? { text: `${checks.inReview} in review`, tone: "brand" } : null,
    }),
    make("documents", {
      // An unread count shows no number, and never "none".
      count: counts.documents === null ? "Private files" : counts.documents > 0 ? plural(counts.documents, "private file") : null,
    }),
  ];
}

/** Expired and soon-to-expire counts for the credential summary, from the dates the member entered. */
export function credentialAlertCounts(credentials: ProfileCertification[], now: Date = new Date()) {
  const alerts = credentialExpiryAlerts(credentials, now);
  const expired = alerts.filter((alert) => alert.expiry.kind === "expired").length;
  return { expired, expiring: alerts.length - expired };
}

/* ------------------------------------------------------------------ */
/* Document vault                                                      */
/* ------------------------------------------------------------------ */

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type VaultFileKind = "pdf" | "image" | "other";

export function vaultFileKind(contentType: string): VaultFileKind {
  if (contentType === "application/pdf") return "pdf";
  if (contentType.startsWith("image/")) return "image";
  return "other";
}

/** A readable label suggestion from a file name: "trade_cert-2024.pdf" becomes "Trade cert 2024". */
export function labelFromFilename(name: string): string {
  const base = name.replace(/\.[a-z0-9]{1,5}$/i, "");
  const words = base.replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  if (!words) return "";
  const sentence = words.charAt(0).toUpperCase() + words.slice(1);
  return sentence.slice(0, 80);
}

export type VaultSort = "newest" | "oldest" | "name";

export const VAULT_SORT_LABEL: Record<VaultSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  name: "Name A–Z",
};

export function isVaultSort(value: string): value is VaultSort {
  return value === "newest" || value === "oldest" || value === "name";
}

function time(value: string) {
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export function filterSortDocuments<T extends { label: string; createdAt: string }>(
  documents: T[],
  query: string,
  sort: VaultSort,
): T[] {
  const needle = query.trim().toLowerCase();
  const terms = needle ? needle.split(/\s+/) : [];
  const matched = terms.length
    ? documents.filter((doc) => {
        const hay = doc.label.toLowerCase();
        return terms.every((term) => hay.includes(term));
      })
    : documents.slice();
  return matched.sort((a, b) => {
    if (sort === "name") return a.label.localeCompare(b.label, undefined, { sensitivity: "base", numeric: true });
    const diff = time(a.createdAt) - time(b.createdAt);
    return sort === "oldest" ? diff : -diff;
  });
}

/* ------------------------------------------------------------------ */
/* Share + requests                                                    */
/* ------------------------------------------------------------------ */

export function passportShareIntents(url: string, name: string) {
  const text = `${name}'s professional passport`;
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text}: ${url}`)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    email: `mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(`${text}:\n${url}`)}`,
  };
}

/** True when the timestamp is within the last `days` days (and not in the future by more than a minute). */
export function isWithinDays(value: string, days: number, now: Date = new Date()): boolean {
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return false;
  const age = now.getTime() - t;
  return age >= -60_000 && age <= days * DAY_MS;
}
