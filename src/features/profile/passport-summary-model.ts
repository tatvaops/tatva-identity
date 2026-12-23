import type { ReactNode } from "react";
import { formatCount, pluralNoun } from "@/lib/domain/count-line";
import { DEMO_CHECKS_NOTE, isDemoRecordId } from "@/lib/domain/demo";
import { evidenceTrustLabel, type EvidenceTrustId } from "@/lib/domain/evidence";
import { credentialValidity, formatMonths, totalExperienceMonths } from "@/lib/domain/profile-durations";
import { humanList } from "@/features/profile/section-load";
import type { Experience, ProfileCertification, ProfileSkill, SkillVerificationLevel, VerificationState } from "@/lib/types/identity";

/**
 * Passport summary for person pages (switch "profile-passport-summary").
 *
 * Three rows on the evidence ladder the product already uses (evidence.ts, /trust):
 * - Verified: an operator, employer, site supervisor or brand checked it.
 * - Evidence-backed: something other than the member supports it (a named project record,
 *   peers' endorsements, supervisor reviews, confirmations by link). Not a check.
 * - Claimed: self declared, nothing supports it yet.
 *
 * Every figure is counted from rows the page already loaded. A source is either known (an
 * array or a number), failed (null: the read failed) or not on this page (undefined). A row
 * that draws on a failed source never shows a total, and an empty row whose source failed
 * says it is not known instead of "None yet": a failed read is never a fake zero.
 */

/** Feature key: profile-passport-summary (area profile). */
export const PROFILE_PASSPORT_SUMMARY_KEY = "profile-passport-summary";

/** The record lists a summary row can draw on. */
export type SummarySource =
  | "checks"
  | "roles"
  | "skills"
  | "credentials"
  | "projects"
  | "photos"
  | "endorsements"
  | "reviews"
  | "confirmations";

/** Row order on the page: what is checked first, what is only claimed last. */
export const SUMMARY_TIER_ORDER: readonly EvidenceTrustId[] = ["verified", "evidence_backed", "claimed"];

/** Skill levels set by someone other than the member (the same three flagsFromEvidence counts). */
const CHECKED_SKILL_LEVELS: ReadonlySet<SkillVerificationLevel> = new Set([
  "employer_verified",
  "certification_verified",
  "tatva_verified",
]);

/** Credential states that are still only the member's word. */
const CLAIMED_CREDENTIAL_STATES: ReadonlySet<VerificationState> = new Set(["self_declared", "not_submitted", "pending"]);

export type SummaryItem = Readonly<{
  /** Stable key, e.g. "identity" or "credentials". */
  key: string;
  /** "Identity check", "2 credentials". */
  text: string;
  /** How many records (or checks) the item stands for. */
  count: number;
  /** In-page link to where the records are listed, when that section is on the page. */
  href: string | null;
}>;

export type SummaryRow = Readonly<{
  id: EvidenceTrustId;
  /** "Verified", "Evidence-backed" or "Claimed", the product's own wording. */
  label: string;
  /** Total of the items, or null when a source the row draws on could not be read. */
  count: number | null;
  items: readonly SummaryItem[];
  /** Who stands behind the row ("Checked by the Tatva team and employers."). Null when the row is empty. */
  source: string | null;
  /** Shown in place of the items when there are none. Null when there are items. */
  empty: string | null;
  /** Items are shown but a source failed, so the row may be missing some. */
  partial: boolean;
}>;

export type PassportSummary = Readonly<{
  rows: readonly SummaryRow[];
  /** Human names of the sources that could not be read, for an "incomplete" note. */
  missing: readonly string[];
  /** Every row is empty and every source was read: nothing on the passport yet. */
  nothing: boolean;
  /** A demonstration record: its checks are never shown as completed. */
  demo: boolean;
}>;

type Known<T> = T | null | undefined;

export type PassportSummaryInput = Readonly<{
  /** The profile id, to recognise demonstration records. */
  profileId: string;
  /** The first name, for "Self declared by Ananya." Leave out for a neutral line. */
  firstName?: string | null;
  /** Checks recorded on the profile row (operator approvals). */
  checks: Readonly<{ identity: boolean; employment: boolean; trade?: boolean }>;
  /** Organisation who records operator checks, credentials and verified projects. */
  operatorName: string;
  roles?: Known<readonly Pick<Experience, "source">[]>;
  skills?: Known<readonly Pick<ProfileSkill, "verificationLevel">[]>;
  credentials?: Known<readonly Pick<ProfileCertification, "verificationState" | "expiryDate">[]>;
  /** A demonstration project (by id) never counts on a live member's passport. */
  projects?: Known<readonly Readonly<{ id?: string; verified: boolean }>[]>;
  photos?: Known<readonly Readonly<{ supervisor_verified: boolean; brand_verified: boolean }>[]>;
  /** Peer endorsements (references on the passport page). */
  endorsements?: Known<number>;
  /** Supervisor reviews entered by operators (gig workers). */
  reviews?: Known<number>;
  /** Work confirmations by link shown on this page. */
  confirmations?: Known<number>;
  /** In-page targets for sections that render on this page, e.g. { skills: "#skills" }. */
  anchors?: Readonly<Partial<Record<SummarySource, string>>>;
  /** Noun for endorsements: "endorsement" on profiles, "reference" on the passport page. */
  endorsementNoun?: string;
  now?: Date;
}>;

const SOURCE_NAME: Record<Exclude<SummarySource, "checks">, string> = {
  roles: "work history",
  skills: "skills",
  credentials: "credentials",
  projects: "projects",
  photos: "work photos",
  endorsements: "endorsements",
  reviews: "supervisor reviews",
  confirmations: "confirmations",
};

/** Inputs that make evidenceTrustLabel return each tier, so the row labels are the product's own. */
const TIER_INPUT: Record<EvidenceTrustId, Parameters<typeof evidenceTrustLabel>[0]> = {
  verified: { operatorVerified: true },
  evidence_backed: { hasMedia: true },
  claimed: {},
};

/** Which sources each row draws on. Checks are part of the profile row and are always known. */
const ROW_SOURCES: Record<EvidenceTrustId, readonly SummarySource[]> = {
  verified: ["checks", "roles", "credentials", "projects", "skills", "photos"],
  evidence_backed: ["projects", "skills", "endorsements", "reviews", "confirmations"],
  claimed: ["roles", "skills", "credentials", "photos"],
};

/** "1 credential", "2 credentials" (Indian digit grouping). */
function counted(count: number, noun: string): string {
  return `${formatCount(count)} ${pluralNoun(count, noun)}`;
}

/** The first word of a name, or null for a blank one. */
export function firstNameOf(fullName: string | null | undefined): string | null {
  const first = (fullName ?? "").trim().split(/\s+/)[0];
  return first ? first : null;
}

/**
 * Where a credential stands today: revoked, expired (state or a passed expiry date, month or
 * day precision as credentialValidity reads it), otherwise its stored state.
 */
export function credentialStateAt(
  credential: Pick<ProfileCertification, "verificationState" | "expiryDate">,
  now: Date = new Date(),
): VerificationState {
  if (credential.verificationState === "revoked") return "revoked";
  if (credential.verificationState === "expired") return "expired";
  if (credentialValidity(credential.expiryDate, now)?.expired) return "expired";
  return credential.verificationState;
}

function failedSource(input: PassportSummaryInput, source: SummarySource): boolean {
  switch (source) {
    case "checks":
      return false;
    case "roles":
      return input.roles === null;
    case "skills":
      return input.skills === null;
    case "credentials":
      return input.credentials === null;
    case "projects":
      return input.projects === null;
    case "photos":
      return input.photos === null;
    case "endorsements":
      return input.endorsements === null;
    case "reviews":
      return input.reviews === null;
    case "confirmations":
      return input.confirmations === null;
  }
}

function wholeCount(value: Known<number>): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

/** Builds the three rows. Pure: every figure comes from the input. */
export function buildPassportSummary(input: PassportSummaryInput): PassportSummary {
  const now = input.now ?? new Date();
  const demo = isDemoRecordId(input.profileId);
  const anchors = input.anchors ?? {};
  const href = (source: SummarySource) => anchors[source] ?? null;
  const item = (key: string, text: string, count: number, source: SummarySource): SummaryItem => ({
    key,
    text,
    count,
    href: href(source),
  });

  const roles = input.roles ?? [];
  const skills = input.skills ?? [];
  const credentials = (input.credentials ?? []).map((credential) => credentialStateAt(credential, now));
  // A demonstration project is not evidence for a live member, even when they are named on it.
  const projects = (input.projects ?? []).filter((project) => demo || !isDemoRecordId(project.id));
  const photos = input.photos ?? [];

  // Demonstration records never show a completed check (the mappers already force these to
  // false; this keeps the summary honest even if a caller passes raw flags).
  const identity = !demo && input.checks.identity;
  const employment = !demo && input.checks.employment;
  const trade = !demo && Boolean(input.checks.trade);

  const confirmedRoles = demo ? 0 : roles.filter((role) => role.source === "organisation_verified").length;
  const declaredRoles = roles.length - confirmedRoles;
  const checkedSkills = demo ? 0 : skills.filter((skill) => CHECKED_SKILL_LEVELS.has(skill.verificationLevel)).length;
  const endorsedSkills = skills.filter((skill) => skill.verificationLevel === "community_endorsed").length;
  const declaredSkills = skills.length - checkedSkills - endorsedSkills;
  const verifiedCredentials = demo ? 0 : credentials.filter((state) => state === "verified").length;
  // Expired and revoked credentials are in no row: they no longer stand for anything.
  const claimedCredentials = credentials.filter((state) => CLAIMED_CREDENTIAL_STATES.has(state) || (demo && state === "verified")).length;
  const verifiedProjects = demo ? 0 : projects.filter((project) => project.verified).length;
  const recordProjects = projects.length - verifiedProjects;
  const supervisorPhotos = demo ? 0 : photos.filter((photo) => photo.supervisor_verified).length;
  const brandPhotos = demo ? 0 : photos.filter((photo) => photo.brand_verified).length;
  const checkedPhotos = demo ? 0 : photos.filter((photo) => photo.supervisor_verified || photo.brand_verified).length;
  const claimedPhotos = photos.length - checkedPhotos;
  const endorsements = wholeCount(input.endorsements);
  const reviews = wholeCount(input.reviews);
  const confirmations = wholeCount(input.confirmations);

  const verifiedItems: SummaryItem[] = [];
  if (identity) verifiedItems.push(item("identity", "Identity check", 1, "checks"));
  if (employment) verifiedItems.push(item("employment", "Employment check", 1, "checks"));
  if (trade) verifiedItems.push(item("trade", "Trade check", 1, "checks"));
  if (confirmedRoles) verifiedItems.push(item("roles", counted(confirmedRoles, "employer-confirmed role"), confirmedRoles, "roles"));
  if (verifiedCredentials) verifiedItems.push(item("credentials", counted(verifiedCredentials, "credential"), verifiedCredentials, "credentials"));
  if (verifiedProjects) verifiedItems.push(item("projects", counted(verifiedProjects, "project"), verifiedProjects, "projects"));
  if (checkedSkills) verifiedItems.push(item("skills", counted(checkedSkills, "skill"), checkedSkills, "skills"));
  if (checkedPhotos) verifiedItems.push(item("photos", counted(checkedPhotos, "work photo"), checkedPhotos, "photos"));

  const checkers: string[] = [];
  if (identity || employment || trade || verifiedCredentials || verifiedProjects) checkers.push(input.operatorName);
  if (confirmedRoles) checkers.push(confirmedRoles === 1 ? "the employer" : "employers");
  if (supervisorPhotos) checkers.push("site supervisors");
  if (brandPhotos) checkers.push("brands");

  const evidenceItems: SummaryItem[] = [];
  if (recordProjects) evidenceItems.push(item("projects", counted(recordProjects, "project"), recordProjects, "projects"));
  if (endorsedSkills) evidenceItems.push(item("skills", counted(endorsedSkills, "endorsed skill"), endorsedSkills, "skills"));
  if (endorsements) {
    evidenceItems.push(item("endorsements", counted(endorsements, input.endorsementNoun ?? "endorsement"), endorsements, "endorsements"));
  }
  if (reviews) evidenceItems.push(item("reviews", counted(reviews, "supervisor review"), reviews, "reviews"));
  if (confirmations) evidenceItems.push(item("confirmations", counted(confirmations, "work confirmation"), confirmations, "confirmations"));

  const first = input.firstName?.trim() || null;
  const backers: string[] = [];
  if (recordProjects) backers.push("named project records");
  if (endorsedSkills || endorsements || confirmations) backers.push(`people who worked with ${first ?? "them"}`);
  if (reviews) backers.push("supervisor reviews");

  const claimedItems: SummaryItem[] = [];
  if (declaredRoles) claimedItems.push(item("roles", counted(declaredRoles, "role"), declaredRoles, "roles"));
  if (declaredSkills) claimedItems.push(item("skills", counted(declaredSkills, "skill"), declaredSkills, "skills"));
  if (claimedCredentials) claimedItems.push(item("credentials", counted(claimedCredentials, "credential"), claimedCredentials, "credentials"));
  if (claimedPhotos) claimedItems.push(item("photos", counted(claimedPhotos, "work photo"), claimedPhotos, "photos"));

  const sources: Record<EvidenceTrustId, string | null> = {
    verified:
      verifiedItems.length === 0
        ? null
        : checkers.length > 0
          ? `Checked by ${humanList(checkers)}.`
          : "Each skill shows who checked it.",
    evidence_backed: evidenceItems.length === 0 ? null : `Backed by ${humanList(backers)}. Not a check.`,
    claimed: claimedItems.length === 0 ? null : first ? `Self declared by ${first}. Not checked yet.` : "Self declared. Not checked yet.",
  };
  const itemsOf: Record<EvidenceTrustId, SummaryItem[]> = {
    verified: verifiedItems,
    evidence_backed: evidenceItems,
    claimed: claimedItems,
  };

  const rows = SUMMARY_TIER_ORDER.map((id): SummaryRow => {
    const items = itemsOf[id];
    const failed = ROW_SOURCES[id].some((source) => failedSource(input, source));
    const total = items.reduce((sum, entry) => sum + entry.count, 0);
    return {
      id,
      label: evidenceTrustLabel(TIER_INPUT[id]).label,
      count: failed || total === 0 ? null : total,
      items,
      source: sources[id],
      empty: items.length > 0 ? null : failed ? "Not known right now." : id === "verified" && demo ? DEMO_CHECKS_NOTE : "None yet",
      partial: failed && items.length > 0,
    };
  });

  const missing = (Object.keys(SOURCE_NAME) as Exclude<SummarySource, "checks">[])
    .filter((source) => failedSource(input, source))
    .map((source) => (source === "endorsements" && input.endorsementNoun ? `${input.endorsementNoun}s` : SOURCE_NAME[source]));

  return {
    rows,
    missing,
    nothing: missing.length === 0 && rows.every((row) => row.items.length === 0),
    demo,
  };
}

export type ExperienceFact = Readonly<{
  /** "5 yrs 11 mos in listed roles" or "12 yrs experience (self declared)". */
  text: string;
  /** Worked out from the dated roles on the page, or only the number the member typed. */
  basis: "roles" | "stated";
}>;

/**
 * Experience for the header. Dated roles win: their total with overlaps counted once
 * (profile-durations.ts). Without dated roles, the number the member typed, labelled as
 * self declared. Null when neither is known.
 */
export function experienceFact(input: {
  roles?: Known<readonly Pick<Experience, "startDate" | "endDate" | "isCurrent">[]>;
  statedYears?: number | null;
  now?: Date;
}): ExperienceFact | null {
  const months = input.roles && input.roles.length > 0 ? totalExperienceMonths([...input.roles], input.now ?? new Date()) : 0;
  const span = formatMonths(months);
  if (span) return { text: `${span} in listed roles`, basis: "roles" };
  const stated = input.statedYears;
  if (typeof stated !== "number" || !Number.isFinite(stated) || stated <= 0) return null;
  const years = Math.round(stated * 10) / 10;
  return { text: `${years} ${years === 1 ? "yr" : "yrs"} experience (self declared)`, basis: "stated" };
}

/** An extra "At a glance" row a page can add (for example a reply time). Rows without a value are dropped. */
export type GlanceRow = Readonly<{ label: string; value: ReactNode | null | undefined | false }>;

export type PageSectionLink = Readonly<{ id: string; label: string }>;

/** The "On this page" list: sections that render, in page order, each id once. */
export function sectionLinks(sections: readonly Readonly<{ id: string; label: string; show: boolean }>[]): PageSectionLink[] {
  const seen = new Set<string>();
  const links: PageSectionLink[] = [];
  for (const section of sections) {
    if (!section.show || seen.has(section.id)) continue;
    seen.add(section.id);
    links.push({ id: section.id, label: section.label });
  }
  return links;
}
