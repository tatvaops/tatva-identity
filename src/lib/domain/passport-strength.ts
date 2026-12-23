import { passportEditHref, passportSectionHref } from "@/lib/domain/passport-links";
import type { PublicProfile, SkillVerificationLevel } from "@/lib/types/identity";

export type PassportItemStatus = "verified" | "present" | "not_provided";

/** The one edit that completes a missing item: the button text, the window it opens and why it matters. */
export type PassportItemAction = { label: string; href: string; why: string };

export type PassportComponent = {
  id: string;
  label: string;
  /** Counts toward the progress reading. */
  complete: boolean;
  /**
   * The strongest fact about the item: a completed check, something added, or nothing. A verified
   * item can still be incomplete (an identity check with no photo), so progress reads `complete`.
   */
  status: PassportItemStatus;
  detail: string;
  /** Set only while the item is incomplete. */
  action?: PassportItemAction;
};

export type PassportStrength = {
  completeness: number;
  components: PassportComponent[];
};

/** Items that never count toward the progress reading: they are worth adding, not missing. */
export const PASSPORT_OPTIONAL_ITEMS: ReadonlySet<string> = new Set(["education", "references"]);

/**
 * Skill levels that record a check by someone other than the member: the ones behind the "Skill
 * verified" label on /passport. A peer endorsement is an opinion, not a check, so it is not one.
 */
export const CHECKED_SKILL_LEVELS: ReadonlySet<SkillVerificationLevel> = new Set([
  "employer_verified",
  "certification_verified",
  "tatva_verified",
]);

const ACTIONS = {
  photo: {
    label: "Add a photo",
    href: passportEditHref("photo"),
    why: "A clear photo of your face lets site teams and clients know it is you.",
  },
  name: { label: "Add your name", href: passportEditHref("about"), why: "People recognise a passport by the name on it." },
  nameAndPhoto: {
    label: "Add your name and photo",
    href: passportEditHref("about"),
    why: "People recognise a passport by the name and photo on it.",
  },
  headline: { label: "Add a headline", href: passportEditHref("about"), why: "One line under your name on the work you do." },
  location: {
    label: "Add your work city",
    href: passportEditHref("availability"),
    why: "Openings and searches are filtered by where people work.",
  },
  employment: { label: "Add a role", href: passportEditHref("experience"), why: "Where you work or worked, and what you did there." },
  skills: { label: "Add a skill", href: passportEditHref("skill"), why: "The trade or skill people search for when they need someone." },
  projects: {
    label: "Add a project",
    href: passportEditHref("project"),
    why: "Projects you opt into are the public proof on your passport.",
  },
  credentials: {
    label: "Add a credential",
    href: passportEditHref("certification"),
    why: "A licence or certificate, labelled as what you submitted until it is checked.",
  },
  education: { label: "Add education", href: passportEditHref("education"), why: "Optional. Courses and on-the-job training count." },
  references: {
    label: "Ask for a reference",
    href: passportSectionHref("references"),
    why: "Optional. A colleague's words about work they saw you do.",
  },
} satisfies Record<string, PassportItemAction>;

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A check counts only against rows that were read, like employer confirmations against roles. */
const checkedAmong = (verified: number | undefined, listed: number) => Math.min(verified ?? 0, listed) > 0;

export function calculatePassportStrength(input: {
  identityVerified: boolean;
  /** The operator-recorded employment check (profiles.employment_verified). It names no organisation. */
  employmentVerified: boolean;
  skillCount: number;
  publicCredentialCount: number;
  projectCount: number;
  recommendationCount: number;
  hasName?: boolean;
  hasPhoto?: boolean;
  hasHeadline?: boolean;
  hasLocation?: boolean;
  experienceCount?: number;
  educationCount?: number;
  /** Roles an organisation confirmed (source organisation_verified). Only these read "employer confirmed". */
  employerConfirmedCount?: number;
  // The checks behind the Skill, Trade, Credential and Project verified labels on /passport. Each marks
  // its section verified; a caller that leaves them out gets "added" there, never a guessed check.
  /** Listed skills at a CHECKED_SKILL_LEVELS level. */
  verifiedSkillCount?: number;
  /** The trade check (profiles.trade_verified). It confirms the primary trade, so it counts for skills. */
  tradeVerified?: boolean;
  /** Public credentials in the verified state. */
  verifiedCredentialCount?: number;
  /** Opted-in projects marked verified. */
  verifiedProjectCount?: number;
}): PassportStrength {
  const item = (complete: boolean, verified: boolean): PassportItemStatus =>
    verified ? "verified" : complete ? "present" : "not_provided";
  const named = input.hasName !== false;
  const photo = Boolean(input.hasPhoto);
  const headline = Boolean(input.hasHeadline);
  const location = Boolean(input.hasLocation);
  const experienceCount = input.experienceCount ?? 0;
  const educationCount = input.educationCount ?? 0;
  const employerConfirmed = Math.max(0, Math.min(input.employerConfirmedCount ?? 0, experienceCount));
  const skillsChecked = checkedAmong(input.verifiedSkillCount, input.skillCount) || Boolean(input.tradeVerified);
  const credentialsChecked = checkedAmong(input.verifiedCredentialCount, input.publicCredentialCount);
  const projectsChecked = checkedAmong(input.verifiedProjectCount, input.projectCount);
  const identityComplete = named && photo;
  const employmentComplete = experienceCount > 0 || input.employmentVerified;
  const components: PassportComponent[] = [
    {
      id: "identity",
      label: "Identity",
      complete: identityComplete,
      status: item(identityComplete, input.identityVerified),
      detail: identityDetail({ verified: input.identityVerified, named, photo }),
      action: identityAction(named, photo),
    },
    {
      id: "headline",
      label: "Headline",
      complete: headline,
      status: item(headline, false),
      detail: headline ? "Added" : "Missing",
      action: headline ? undefined : ACTIONS.headline,
    },
    {
      id: "location",
      label: "Location",
      complete: location,
      status: item(location, false),
      detail: location ? "Added" : "Missing",
      action: location ? undefined : ACTIONS.location,
    },
    {
      id: "employment",
      label: "Experience",
      complete: employmentComplete,
      status: item(experienceCount > 0, input.employmentVerified || employerConfirmed > 0),
      detail: employmentDetail({ roles: experienceCount, checked: input.employmentVerified, employerConfirmed }),
      action: employmentComplete ? undefined : ACTIONS.employment,
    },
    {
      id: "skills",
      label: "Skills",
      complete: input.skillCount > 0,
      status: item(input.skillCount > 0, skillsChecked),
      detail: input.skillCount > 0 ? `${input.skillCount} listed` : "Missing",
      action: input.skillCount > 0 ? undefined : ACTIONS.skills,
    },
    {
      id: "projects",
      label: "Projects",
      complete: input.projectCount > 0,
      status: item(input.projectCount > 0, projectsChecked),
      detail: input.projectCount > 0 ? `${input.projectCount} opted in` : "Missing",
      action: input.projectCount > 0 ? undefined : ACTIONS.projects,
    },
    {
      id: "credentials",
      label: "Credentials",
      complete: input.publicCredentialCount > 0,
      status: item(input.publicCredentialCount > 0, credentialsChecked),
      detail: input.publicCredentialCount > 0 ? `${input.publicCredentialCount} public` : "Missing",
      action: input.publicCredentialCount > 0 ? undefined : ACTIONS.credentials,
    },
    {
      id: "education",
      label: "Education / training",
      complete: educationCount > 0,
      status: item(educationCount > 0, false),
      detail: educationCount > 0 ? count(educationCount, "record") : "Optional",
      action: educationCount > 0 ? undefined : ACTIONS.education,
    },
    {
      id: "references",
      label: "References",
      complete: input.recommendationCount >= 1,
      status: item(input.recommendationCount > 0, false),
      detail: input.recommendationCount > 0 ? count(input.recommendationCount, "reference") : "Optional",
      action: input.recommendationCount > 0 ? undefined : ACTIONS.references,
    },
  ];
  return { completeness: passportProgress(components).percent, components };
}

export type PassportProgress = {
  /** Scored items that are complete. */
  done: number;
  /** Items that count: everything except education and references. */
  total: number;
  /** done / total as a whole percent: the figure calculatePassportStrength reports as completeness. */
  percent: number;
  /** True when every scored item is complete. */
  complete: boolean;
  /** The first incomplete scored item, in passport order (identity first). */
  next: PassportComponent | null;
  /** Every incomplete scored item, in passport order. */
  missing: PassportComponent[];
};

/**
 * The one progress reading for a passport: /passport, the member home, /insights and the
 * profile all read it from calculatePassportStrength's components. It counts `complete`, never
 * `status`: a verified identity with no photo is a check on record and a gap at the same time.
 */
export function passportProgress(input: PassportStrength | readonly PassportComponent[]): PassportProgress {
  const components = "components" in input ? input.components : input;
  const scored = components.filter((component) => !PASSPORT_OPTIONAL_ITEMS.has(component.id));
  const missing = scored.filter((component) => !component.complete);
  const done = scored.length - missing.length;
  return {
    done,
    total: scored.length,
    percent: scored.length > 0 ? Math.round((done / scored.length) * 100) : 0,
    complete: missing.length === 0,
    next: missing[0] ?? null,
    missing,
  };
}

function identityGap(named: boolean, photo: boolean): "photo" | "name" | "both" | null {
  if (named) return photo ? null : "photo";
  return photo ? "name" : "both";
}

function identityAction(named: boolean, photo: boolean): PassportItemAction | undefined {
  const gap = identityGap(named, photo);
  if (gap === "photo") return ACTIONS.photo;
  if (gap === "name") return ACTIONS.name;
  if (gap === "both") return ACTIONS.nameAndPhoto;
  return undefined;
}

const IDENTITY_GAP_WORDS = { photo: "photo missing", name: "name missing", both: "name and photo missing" } as const;

/** Says what is missing, never "present" for something that does not count yet. */
function identityDetail({ verified, named, photo }: { verified: boolean; named: boolean; photo: boolean }): string {
  const gap = identityGap(named, photo);
  if (!gap) return verified ? "Verified" : "Name and photo added";
  const missing = IDENTITY_GAP_WORDS[gap];
  return verified ? `Verified · ${missing}` : missing.charAt(0).toUpperCase() + missing.slice(1);
}

/**
 * "Employer confirmed" is kept for roles an organisation confirmed. The profile-level employment
 * check is recorded by operations and names no organisation, so it is called a check.
 */
function employmentDetail({ roles, checked, employerConfirmed }: { roles: number; checked: boolean; employerConfirmed: number }): string {
  if (checked) return roles > 0 ? `${count(roles, "role")} · employment check complete` : "Employment check complete";
  if (roles === 0) return "Missing";
  return employerConfirmed > 0 ? `${count(roles, "role")} · ${employerConfirmed} employer confirmed` : count(roles, "role");
}

export function hireLabel(mode: PublicProfile["occupationMode"]): string {
  return mode === "white_collar" ? "Recruit / Offer job" : "Hire / Offer work";
}

/** The first characters of a word, counted whole: some scripts use two code units for one letter. */
function leadingCharacters(word: string, count: number): string {
  return [...word].slice(0, count).join("");
}

/** A person's initials: the first letters of the first and last name, or two letters of a single name. */
export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return leadingCharacters(parts[0]!, 2).toUpperCase();
  return `${leadingCharacters(parts[0]!, 1)}${leadingCharacters(parts[parts.length - 1]!, 1)}`.toUpperCase();
}

/**
 * The initials of an organisation, project or title: its first two words ("Demonstration
 * contractor 35" is "DC", "L&T Interiors" is "LT"), or two letters of a single word. Empty
 * when the name has no letters or digits.
 *
 * Vowel signs and joiners belong to the letter before them. Splitting on them cut a name in an
 * Indian script in the middle of its first word.
 */
export function titleInitials(name: string): string {
  const words = name.split(/[^\p{L}\p{M}\p{N}\u200c\u200d]+/u).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return leadingCharacters(words[0]!, 2).toUpperCase();
  return `${leadingCharacters(words[0]!, 1)}${leadingCharacters(words[1]!, 1)}`.toUpperCase();
}

export function hueFromId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h + id.charCodeAt(i) * 17) % 360;
  return h;
}
