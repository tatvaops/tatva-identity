import type { PassportComponent } from "@/lib/domain/passport-strength";
import type { Experience } from "@/lib/types/identity";

/**
 * Pure decisions for the public passport: what the Employment section says and
 * which sections a visitor sees. Kept free of React so every branch is tested.
 *
 * Two rules drive it:
 * 1. A failed read is never shown as "nothing here". It is its own state.
 * 2. A visitor is not shown a wall of "nothing yet" boxes. Empty sections are
 *    left out; anything with real content (including expired or revoked
 *    credentials, which are content) stays.
 */

export type PassportSectionId =
  | "about"
  | "identity"
  | "employment"
  | "skills"
  | "projects"
  | "credentials"
  | "education"
  | "references"
  | "availability";

export const PASSPORT_SECTION_LABEL: Record<PassportSectionId, string> = {
  about: "About",
  identity: "Identity",
  employment: "Employment",
  skills: "Skills",
  projects: "Projects",
  credentials: "Credentials",
  education: "Education",
  references: "References",
  availability: "Availability",
};

export type EmploymentSummary =
  /** Roles to list. `onlyVerified` means self-declared roles were left out in favour of confirmed ones. */
  | { kind: "roles"; roles: Experience[]; onlyVerified: boolean; profileVerified: boolean }
  /** The profile carries a completed employment check but no role can be listed for this viewer. */
  | { kind: "verified_only" }
  /** The roles could not be read. Says nothing about whether any exist. */
  | { kind: "unavailable"; profileVerified: boolean }
  | { kind: "empty" };

/**
 * The Employment section and the "Employment verified" label must agree. The
 * label comes from the profile flag; the list comes from experience rows. When
 * the flag is set and no row can be shown, the section states the check
 * rather than claiming there is no employment.
 */
export function employmentSummary(input: {
  employmentVerified: boolean;
  /** Roles this viewer may see (already empty when the owner keeps them private). */
  experiences: Experience[];
  /** The role read failed for a viewer who is allowed to see roles. */
  failed: boolean;
}): EmploymentSummary {
  if (input.failed) return { kind: "unavailable", profileVerified: input.employmentVerified };
  const verified = input.experiences.filter((e) => e.source === "organisation_verified");
  if (verified.length > 0) {
    return { kind: "roles", roles: verified, onlyVerified: true, profileVerified: input.employmentVerified };
  }
  if (input.experiences.length > 0) {
    return { kind: "roles", roles: input.experiences, onlyVerified: false, profileVerified: input.employmentVerified };
  }
  return input.employmentVerified ? { kind: "verified_only" } : { kind: "empty" };
}

/** Employment counts as checked when the profile flag is set or an organisation confirmed a listed role. */
export function employmentChecked(employmentVerified: boolean, summary: EmploymentSummary): boolean {
  if (employmentVerified) return true;
  return summary.kind === "roles" && summary.onlyVerified;
}

export type PassportSectionState = "shown" | "empty" | "unavailable";

export type PassportSectionPlan = { id: PassportSectionId; label: string; state: PassportSectionState };

export type PassportSectionInput = {
  identityVerified: boolean;
  hasAbout: boolean;
  /** The header already says that no verification is complete (no labels to show). */
  headerStatesUnverified: boolean;
  employment: EmploymentSummary;
  /** A current organisation that may be named to this viewer. */
  hasEmployer: boolean;
  skillCount: number;
  projectCount: number;
  credentialCount: number;
  educationCount: number;
  referenceCount: number;
  /** The owner lets this viewer see availability. */
  availabilityVisible: boolean;
  /** Availability says something beyond the default "not looking". */
  availabilityInformative: boolean;
  failed: Partial<Record<"skills" | "projects" | "credentials" | "education" | "references", boolean>>;
};

/**
 * One state per section, in page order. "empty" sections are left off the
 * page; "unavailable" ones render a short notice so a failed read is never
 * mistaken for an empty passport.
 */
export function planPassportSections(input: PassportSectionInput): PassportSectionPlan[] {
  const listed = (count: number, failed: boolean | undefined): PassportSectionState =>
    failed ? "unavailable" : count > 0 ? "shown" : "empty";

  // The person's own summary has its own section: the Identity section states a check, nothing else.
  const identity: PassportSectionState = input.identityVerified || !input.headerStatesUnverified ? "shown" : "empty";

  const employment: PassportSectionState =
    input.employment.kind === "unavailable"
      ? "unavailable"
      : input.employment.kind === "empty"
        ? input.hasEmployer
          ? "shown"
          : "empty"
        : "shown";

  const states: Record<PassportSectionId, PassportSectionState> = {
    about: input.hasAbout ? "shown" : "empty",
    identity,
    employment,
    skills: listed(input.skillCount, input.failed.skills),
    projects: listed(input.projectCount, input.failed.projects),
    credentials: listed(input.credentialCount, input.failed.credentials),
    education: listed(input.educationCount, input.failed.education),
    references: listed(input.referenceCount, input.failed.references),
    availability: input.availabilityVisible && input.availabilityInformative ? "shown" : "empty",
  };

  return (Object.keys(PASSPORT_SECTION_LABEL) as PassportSectionId[]).map((id) => ({
    id,
    label: PASSPORT_SECTION_LABEL[id],
    state: states[id],
  }));
}

/** Sections that take up space on the page (shown or carrying a failed-read notice). */
export function renderedSections(plan: PassportSectionPlan[]): PassportSectionPlan[] {
  return plan.filter((section) => section.state !== "empty");
}

/**
 * Checklist rows for the evidence card. Visitors only see what is present or
 * verified; the owner keeps the full list as a to-do. Rows whose source read
 * failed are dropped for everyone, since "not provided" would be a guess.
 */
export function checklistFor(
  components: PassportComponent[],
  options: { isOwner: boolean; unavailable: ReadonlySet<string> },
): PassportComponent[] {
  return components.filter((component) => {
    if (component.status === "verified") return true;
    if (options.unavailable.has(component.id)) return false;
    return options.isOwner || component.status !== "not_provided";
  });
}

export type EvidenceCardState =
  /** A read failed and no check survives it, so no summary is drawn. */
  | "unavailable"
  /** The checklist has rows to show. */
  | "checklist"
  /** No checklist rows, but the page renders sections. The card must not say the passport is empty. */
  | "no_checks"
  /** No checklist rows and no sections: the passport has nothing public yet. */
  | "nothing_public";

/**
 * What the evidence card says. The checklist has no rows for the about text,
 * availability or a current organisation, so "no checklist rows" does not mean
 * "nothing on the page". Only an empty page may be described as empty.
 *
 * A failed section read replaces the card only when no checklist row is left. Rows that
 * survive a partial read (completed checks, sections that did load) are still facts, so
 * the checklist stays; the page drops the percentage and says the read was partial.
 */
export function evidenceCardState(input: {
  anyFailed: boolean;
  checklistCount: number;
  renderedSectionCount: number;
}): EvidenceCardState {
  if (input.anyFailed && input.checklistCount === 0) return "unavailable";
  if (input.checklistCount > 0) return "checklist";
  return input.renderedSectionCount > 0 ? "no_checks" : "nothing_public";
}

/**
 * Whether "N% of sections present" may be printed on the evidence card. The share counts
 * every section, so it is a fact only when every section was read and none was held back
 * from this viewer by the owner's privacy settings. A withheld section would otherwise be
 * reported to the visitor as absent.
 */
export function showCompletenessPercent(input: {
  anyFailed: boolean;
  /** Sections the owner's privacy settings hide from this viewer. */
  withheld: Readonly<Record<string, boolean | undefined>> | undefined;
}): boolean {
  if (input.anyFailed) return false;
  return !Object.values(input.withheld ?? {}).some(Boolean);
}

/**
 * Whether an organisation has confirmed the person's current role there. The current
 * organisation on a profile is set by the person, so it is shown as "listed by the
 * profile" everywhere unless this is true.
 */
export function employerConfirmedByOrganisation(
  experiences: readonly Pick<Experience, "organisationId" | "source" | "isCurrent">[],
  organisationId: string | null | undefined,
): boolean {
  if (!organisationId) return false;
  return experiences.some(
    (role) => role.isCurrent && role.source === "organisation_verified" && role.organisationId === organisationId,
  );
}

/**
 * What may be said beside the current organisation. While the roles could not be read nothing is
 * known about a confirmation, so the page claims neither that there is one nor that there is none.
 */
export function employerLineState(input: {
  experiences: readonly Pick<Experience, "organisationId" | "source" | "isCurrent">[];
  organisationId: string | null | undefined;
  /** The role read failed for a viewer who is allowed to see roles. */
  rolesFailed: boolean;
}): "confirmed" | "self_listed" | "unknown" {
  if (input.rolesFailed) return "unknown";
  return employerConfirmedByOrganisation(input.experiences, input.organisationId) ? "confirmed" : "self_listed";
}

/**
 * Whether the current organisation line must state that the employment check
 * is a separate fact. The profile-level check records no organisation, and the
 * current organisation is set by the person (creating an organisation or
 * accepting an invitation), so the two must not read as one claim. When
 * organisation-verified roles are listed, each role names its own organisation
 * and carries its own label, so no profile-level statement sits beside the line.
 */
export function employerCheckIsSeparate(summary: EmploymentSummary): boolean {
  if (summary.kind === "verified_only") return true;
  if (summary.kind === "unavailable") return summary.profileVerified;
  if (summary.kind === "roles") return summary.profileVerified && !summary.onlyVerified;
  return false;
}
