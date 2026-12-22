import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { availabilitySchema } from "@/lib/domain/profile-schemas";
import type {
  certificationSchema,
  educationSchema,
  experienceSchema,
  profileServiceSchema,
  skillFactSchema,
  skillSchema,
  workPhotoDetailsSchema,
} from "@/lib/domain/profile-schemas";
import type {
  Experience,
  ProfileCertification,
  ProfileEducation,
  ProfileService,
  ProfileSkill,
} from "@/lib/types/identity";

/**
 * Every `profiles` column the member-facing app writes for the signed-in
 * person. tests/db/profile-owner-writes.test.ts proves each one is writable by
 * the owner (and actually persists) under both default-grant regimes, so a
 * missing grant is caught by the gate rather than in production.
 *
 * Verification flags, moderation, rates visibility and onboarding bookkeeping
 * done by operators are deliberately absent: the app never sends them.
 */
export const PROFILE_OWNER_WRITABLE_COLUMNS = [
  // About / identity
  "handle",
  "full_name",
  "headline",
  "about",
  "website",
  "professional_title",
  "specialisation",
  "occupation_mode",
  "avatar_path",
  "cover_path",
  "current_organisation_id",
  // Location and work preferences
  "city",
  "state",
  "locality",
  "languages",
  "preferred_work_locations",
  "willing_to_relocate",
  "willing_to_travel",
  "arrangement",
  // Availability (rates and notice period stay private to the owner)
  "availability_status",
  "preferred_roles",
  "daily_rate_inr",
  "monthly_salary_inr",
  "notice_period",
  // Privacy
  "email_visible_to",
  "about_visible_to",
  "location_visible_to",
  "availability_visible_to",
  "connections_visible_to",
  "activity_visible_to",
  "projects_visible_to",
  "experience_visible_to",
  // Notifications
  "notify_connections",
  "notify_messages",
  "notify_applications",
  "notify_social",
  "notify_organisation",
  // Onboarding
  "onboarding_step",
  "onboarding_completed_at",
] as const;

export type ProfileOwnerColumn = (typeof PROFILE_OWNER_WRITABLE_COLUMNS)[number];
export type ProfileUpdates = Partial<Record<ProfileOwnerColumn, unknown>>;

const WRITABLE = new Set<string>(PROFILE_OWNER_WRITABLE_COLUMNS);

const COLUMN_LABELS: Partial<Record<ProfileOwnerColumn, string>> = {
  availability_visible_to: "availability visibility",
  connections_visible_to: "connections visibility",
  activity_visible_to: "activity visibility",
  projects_visible_to: "projects visibility",
  experience_visible_to: "experience visibility",
  about_visible_to: "about visibility",
  location_visible_to: "location visibility",
  email_visible_to: "email visibility",
  notify_connections: "connection notifications",
  notify_messages: "message notifications",
  notify_applications: "application notifications",
  notify_social: "social notifications",
  notify_organisation: "organisation notifications",
  onboarding_step: "onboarding progress",
  onboarding_completed_at: "onboarding progress",
  daily_rate_inr: "daily rate",
  monthly_salary_inr: "monthly salary",
};

/** A short, human list of settings for an error message (no SQL vocabulary). */
export function describeProfileColumns(columns: readonly string[]): string {
  const labels = [
    ...new Set(columns.map((column) => COLUMN_LABELS[column as ProfileOwnerColumn] ?? column.replaceAll("_", " "))),
  ];
  if (labels.length <= 3) return labels.join(", ");
  return `${labels.slice(0, 2).join(", ")} and ${labels.length - 2} more settings`;
}

/** The message shown when a write was refused; nothing was saved in that case. */
export function unsavedProfileMessage(columns: readonly string[]): string {
  return `Not saved: ${describeProfileColumns(columns)}. Nothing was changed. Try again later.`;
}

/** Errors that mean the database refused or does not know one of the columns. */
export function isMissingProfileColumnError(message?: string | null) {
  if (!message) return false;
  return /schema cache|permission denied|column |undefined column|does not exist|PGRST204/i.test(message);
}

/** The column PostgREST or Postgres named in the error, if it named one we sent. */
export function columnNamedInError(message: string | null | undefined, sent: readonly string[]): string[] {
  if (!message) return [];
  return sent.filter((column) => new RegExp(`(^|[^a-z_])${column}([^a-z_]|$)`, "i").test(message));
}

export function unknownProfileColumns(updates: Record<string, unknown>): string[] {
  return Object.keys(updates).filter((key) => !WRITABLE.has(key));
}

export type ProfileWriteResult = { error: { message: string; columns: string[]; code?: string } | null };

/**
 * Writes the signed-in person's own profile row, all or nothing.
 *
 * - Columns the app does not legitimately write are refused before any request.
 * - A refused or unknown column fails the whole write (Postgres applies an
 *   UPDATE atomically) and the error names the settings that were not saved.
 *   There is no partial retry: a privacy or notification change must never be
 *   reported as saved when it was not.
 * - An update that matched no row (RLS filtered it, or the row is missing)
 *   is an error too, not a silent success.
 */
export async function updateOwnProfile(
  supabase: SupabaseClient,
  userId: string,
  updates: ProfileUpdates | Record<string, unknown>,
): Promise<ProfileWriteResult> {
  const columns = Object.keys(updates);
  if (columns.length === 0) return { error: null };
  const unknown = unknownProfileColumns(updates);
  if (unknown.length > 0) {
    return { error: { message: unsavedProfileMessage(unknown), columns: unknown } };
  }
  const { data, error } = await supabase.from("profiles").update(updates).eq("id", userId).select("id");
  if (error) {
    if (isMissingProfileColumnError(error.message)) {
      const named = columnNamedInError(error.message, columns);
      const failed = named.length > 0 ? named : columns;
      return { error: { message: unsavedProfileMessage(failed), columns: failed } };
    }
    return { error: { message: error.message, columns, code: error.code } };
  }
  if (!Array.isArray(data) || data.length === 0) {
    return { error: { message: "Your passport could not be updated. Sign in again and retry.", columns } };
  }
  return { error: null };
}

/* ------------------------------------------------------------------------- */
/* Mapping form submissions to column updates                                */
/* ------------------------------------------------------------------------- */

function splitList(value: string) {
  return value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

type AboutInput = {
  headline?: string;
  about?: string;
  fullName?: string;
  website?: string;
  languages?: string;
  preferredWorkLocations?: string;
  city?: string;
  locality?: string;
  state?: string;
  willingToRelocate?: boolean;
  willingToTravel?: boolean;
  arrangement?: string;
  emailVisibleTo?: string;
  aboutVisibleTo?: string;
  locationVisibleTo?: string;
  professionalTitle?: string;
};

/**
 * About form -> column updates. A key that is absent leaves the column as it
 * is; a key sent as an empty string clears it (null, or an empty list). The
 * edit form prefills every field, so an emptied field is an explicit clear.
 */
export function profileAboutUpdates(input: AboutInput): ProfileUpdates {
  const updates: ProfileUpdates = {};
  const text = (key: keyof AboutInput, column: ProfileOwnerColumn) => {
    const value = input[key];
    if (typeof value === "string") updates[column] = value.trim() || null;
  };
  const list = (key: keyof AboutInput, column: ProfileOwnerColumn) => {
    const value = input[key];
    if (typeof value === "string") updates[column] = splitList(value);
  };
  text("headline", "headline");
  text("about", "about");
  text("website", "website");
  text("city", "city");
  text("locality", "locality");
  text("state", "state");
  list("languages", "languages");
  list("preferredWorkLocations", "preferred_work_locations");
  // A name is never cleared; an empty value leaves it unchanged.
  if (typeof input.fullName === "string" && input.fullName.trim()) updates.full_name = input.fullName.trim();
  if (typeof input.willingToRelocate === "boolean") updates.willing_to_relocate = input.willingToRelocate;
  if (typeof input.willingToTravel === "boolean") updates.willing_to_travel = input.willingToTravel;
  if (input.arrangement) updates.arrangement = input.arrangement;
  if (input.emailVisibleTo) updates.email_visible_to = input.emailVisibleTo;
  if (input.aboutVisibleTo) updates.about_visible_to = input.aboutVisibleTo;
  if (input.locationVisibleTo) updates.location_visible_to = input.locationVisibleTo;
  if (typeof input.professionalTitle === "string") updates.professional_title = input.professionalTitle || null;
  return updates;
}

export const AVAILABILITY_CLEARABLE = ["dailyRateInr", "monthlySalaryInr", "noticePeriod"] as const;

/**
 * Availability submission. Every field is optional so a caller (for example
 * onboarding) can change the status alone. Rates and notice period are private:
 * the owner cannot read them back, so the form cannot prefill them. An empty
 * value therefore means "unchanged"; clearing is explicit via `clear`.
 */
export const availabilityPatchSchema = availabilitySchema.partial().extend({
  clear: z.array(z.enum(AVAILABILITY_CLEARABLE)).max(AVAILABILITY_CLEARABLE.length).optional(),
});

export type AvailabilityPatch = z.infer<typeof availabilityPatchSchema>;

const WHOLE_RUPEES = /^\d{1,9}$/;

export function availabilityUpdates(
  input: AvailabilityPatch,
): { updates: ProfileUpdates; error: null } | { updates: null; error: string } {
  const updates: ProfileUpdates = {};
  if (input.availabilityStatus) updates.availability_status = input.availabilityStatus;
  if (input.occupationMode) updates.occupation_mode = input.occupationMode;
  if (typeof input.city === "string") updates.city = input.city.trim() || null;
  if (typeof input.preferredRoles === "string") updates.preferred_roles = splitList(input.preferredRoles);

  const clear = new Set(input.clear ?? []);
  const rupees = (value: string | undefined, column: "daily_rate_inr" | "monthly_salary_inr", key: (typeof AVAILABILITY_CLEARABLE)[number]) => {
    if (clear.has(key)) {
      updates[column] = null;
      return null;
    }
    const trimmed = value?.replaceAll(",", "").trim();
    if (!trimmed) return null;
    if (!WHOLE_RUPEES.test(trimmed)) return "Enter rates in whole rupees, digits only.";
    updates[column] = Number.parseInt(trimmed, 10);
    return null;
  };
  const dailyError = rupees(input.dailyRateInr, "daily_rate_inr", "dailyRateInr");
  if (dailyError) return { updates: null, error: dailyError };
  const monthlyError = rupees(input.monthlySalaryInr, "monthly_salary_inr", "monthlySalaryInr");
  if (monthlyError) return { updates: null, error: monthlyError };
  if (clear.has("noticePeriod")) updates.notice_period = null;
  else if (input.noticePeriod?.trim()) updates.notice_period = input.noticePeriod.trim();
  return { updates, error: null };
}

/* ------------------------------------------------------------------------- */
/* Passport entries: roles, skills, services, credentials, education, site   */
/* skills and work photos. One mapping from a window to columns serves both  */
/* adding and editing, so an edit saves exactly what an add would.           */
/* ------------------------------------------------------------------------- */

export type ExperienceFields = z.infer<typeof experienceSchema>;
export type SkillFields = z.infer<typeof skillSchema>;
export type ServiceFields = z.infer<typeof profileServiceSchema>;
export type CertificationFields = z.infer<typeof certificationSchema>;
export type EducationFields = z.infer<typeof educationSchema>;
export type SkillFactFields = z.infer<typeof skillFactSchema>;
export type WorkPhotoFields = z.infer<typeof workPhotoDetailsSchema>;

type Columns = Record<string, unknown>;

/** An optional text field: absent leaves the column alone, empty clears it. */
function optionalText(columns: Columns, column: string, value: string | undefined) {
  if (value !== undefined) columns[column] = value || null;
}

/** "6" or "6.5" as a number of years; empty or not a number is null. */
export function yearsValue(value: string | null | undefined): number | null {
  if (!value) return null;
  const years = Number.parseFloat(value);
  return Number.isFinite(years) ? years : null;
}

export function experienceColumns(input: ExperienceFields): Columns {
  const isCurrent = Boolean(input.isCurrent) || !input.endDate;
  return {
    title: input.title,
    organisation_name_text: input.organisationName || null,
    location_label: input.locationLabel || null,
    start_date: input.startDate || null,
    end_date: isCurrent ? null : input.endDate || null,
    is_current: isCurrent,
    responsibilities: input.responsibilities
      .split(/[\n;]/)
      .map((line) => line.trim())
      .filter(Boolean),
  };
}

/** `skillId` is the catalogue row for the skill's name. */
export function skillColumns(input: SkillFields, skillId: string): Columns {
  const columns: Columns = { skill_id: skillId };
  optionalText(columns, "category", input.category);
  if (input.yearsExperience !== undefined) columns.years_experience = yearsValue(input.yearsExperience);
  return columns;
}

export function serviceColumns(input: ServiceFields): Columns {
  const columns: Columns = {
    name: input.name,
    description: input.description || null,
    locations: splitList(input.locations),
    availability_label: input.availabilityLabel || null,
  };
  optionalText(columns, "category", input.category);
  optionalText(columns, "pricing_model", input.pricingModel);
  return columns;
}

export function certificationColumns(input: CertificationFields): Columns {
  return {
    name: input.name,
    issuer: input.issuer || null,
    issue_date: input.issueDate || null,
    expiry_date: input.expiryDate || null,
    credential_id_public: input.credentialIdPublic || null,
    category: input.category,
  };
}

export function educationColumns(input: EducationFields): Columns {
  const columns: Columns = { institution: input.institution };
  optionalText(columns, "qualification", input.qualification);
  optionalText(columns, "course", input.course);
  optionalText(columns, "field_of_study", input.fieldOfStudy);
  optionalText(columns, "start_date", input.startDate);
  optionalText(columns, "end_date", input.endDate);
  optionalText(columns, "credential_id_public", input.credentialIdPublic);
  return columns;
}

export function skillFactColumns(input: SkillFactFields): Columns {
  const columns: Columns = { skill_name: input.skillName };
  if (input.yearsExperience !== undefined) columns.years_experience = yearsValue(input.yearsExperience);
  if (input.tools !== undefined) columns.tools_owned = splitList(input.tools);
  optionalText(columns, "proficiency", input.proficiency);
  return columns;
}

/** Caption, type of work and location. The photo is set when the entry is added. */
export function workPhotoColumns(input: WorkPhotoFields): Columns {
  const columns: Columns = {};
  optionalText(columns, "caption", input.caption);
  optionalText(columns, "work_category", input.workCategory);
  optionalText(columns, "location", input.location);
  return columns;
}

export type PassportEntryTable =
  | "professional_experiences"
  | "profile_skills"
  | "profile_services"
  | "profile_certifications"
  | "profile_education"
  | "skill_passport_facts"
  | "work_portfolio_items";

type EntryGate =
  | { column: string; equals: string | number | boolean }
  | { column: string; oneOf: readonly string[] };

/** Credentials nobody has checked or is checking. Every other state keeps its words. */
export const EDITABLE_CREDENTIAL_STATES = ["self_declared", "not_submitted"] as const;

/**
 * An entry can be edited only while nobody has checked it: a verified label was
 * given to the words that were checked, so those words stay. The same rows offer
 * Remove. Every update repeats the condition, so a page opened before a check
 * can never change the checked entry.
 */
export const ENTRY_EDIT_GATES: Record<PassportEntryTable, readonly EntryGate[]> = {
  professional_experiences: [{ column: "source", equals: "self_declared" }],
  profile_skills: [{ column: "verification_level", equals: "self_declared" }],
  profile_services: [],
  profile_certifications: [{ column: "verification_state", oneOf: EDITABLE_CREDENTIAL_STATES }],
  profile_education: [],
  skill_passport_facts: [{ column: "verified_projects", equals: 0 }],
  work_portfolio_items: [
    { column: "supervisor_verified", equals: false },
    { column: "brand_verified", equals: false },
  ],
};

/**
 * The columns an edit may write: what the add window sets, without the
 * verification columns (source, verification_level, verification_state,
 * verified_projects, supervisor_verified, brand_verified), the owner, the
 * visibility of a credential or the photo itself.
 */
export const ENTRY_EDITABLE_COLUMNS: Record<PassportEntryTable, readonly string[]> = {
  professional_experiences: [
    "title",
    "organisation_name_text",
    "location_label",
    "start_date",
    "end_date",
    "is_current",
    "responsibilities",
  ],
  profile_skills: ["skill_id", "category", "years_experience"],
  profile_services: ["name", "description", "locations", "availability_label", "category", "pricing_model"],
  profile_certifications: ["name", "issuer", "issue_date", "expiry_date", "credential_id_public", "category"],
  profile_education: [
    "institution",
    "qualification",
    "course",
    "field_of_study",
    "start_date",
    "end_date",
    "credential_id_public",
  ],
  skill_passport_facts: ["skill_name", "years_experience", "tools_owned", "proficiency"],
  work_portfolio_items: ["caption", "work_category", "location"],
};

/** Whether a row (database column names) passes the edit gate of its table. */
export function passesEntryGates(table: PassportEntryTable, row: Record<string, unknown>): boolean {
  return ENTRY_EDIT_GATES[table].every((gate) => {
    const value = row[gate.column];
    return "oneOf" in gate ? typeof value === "string" && gate.oneOf.includes(value) : value === gate.equals;
  });
}

export const ENTRY_NOT_EDITABLE = "This entry can no longer be edited. Reload the page.";
export const ENTRY_NOT_SAVED = "That change cannot be saved here. Reload the page and try again.";

export type EntryWriteResult = { error: { message: string; code?: string } | null };

/**
 * Changes one of the signed-in person's own passport entries. Only the
 * table's editable columns are sent, the row must belong to them and still
 * pass the edit gate, and an update that matched no row is an error, never a
 * silent success.
 */
export async function updateOwnEntry(
  supabase: SupabaseClient,
  table: PassportEntryTable,
  userId: string,
  id: string,
  columns: Columns,
): Promise<EntryWriteResult> {
  const allowed = new Set(ENTRY_EDITABLE_COLUMNS[table]);
  const keys = Object.keys(columns);
  if (keys.length === 0 || keys.some((key) => !allowed.has(key))) return { error: { message: ENTRY_NOT_SAVED } };
  let query = supabase.from(table).update(columns).eq("id", id).eq("profile_id", userId);
  for (const gate of ENTRY_EDIT_GATES[table]) {
    query = "oneOf" in gate ? query.in(gate.column, [...gate.oneOf]) : query.eq(gate.column, gate.equals);
  }
  const { data, error } = await query.select("id");
  if (error) return { error: { message: error.message, code: error.code } };
  if (!Array.isArray(data) || data.length === 0) return { error: { message: ENTRY_NOT_EDITABLE } };
  return { error: null };
}

/* Prefilling the edit windows ---------------------------------------------- */

/**
 * One entry as plain data for its edit window: what the passport page (a
 * server component) hands to the client. The `editable*` builders below return
 * null for an entry that cannot be edited.
 */
export type PassportEntryEdit =
  | { kind: "experience"; id: string; values: ExperienceFields }
  | { kind: "skill"; id: string; values: SkillFields }
  | { kind: "service"; id: string; values: ServiceFields }
  | { kind: "certification"; id: string; values: CertificationFields }
  | { kind: "education"; id: string; values: EducationFields }
  | { kind: "skillFact"; id: string; values: SkillFactFields }
  | { kind: "workPhoto"; id: string; imageUrl: string; values: WorkPhotoFields };

export type SkillFactRow = {
  id: string;
  skill_name: string;
  proficiency: string | null;
  years_experience: number | null;
  verified_projects: number;
  tools_owned?: string[] | null;
};

export type WorkPhotoRow = {
  id: string;
  image_url: string;
  caption: string | null;
  work_category: string | null;
  location: string | null;
  supervisor_verified: boolean;
  brand_verified: boolean;
};

const text = (value: string | null | undefined) => value ?? "";
/** A date input takes YYYY-MM-DD. */
const day = (value: string | null | undefined) => (value ? value.slice(0, 10) : "");
const amount = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export function editableExperience(entry: Experience): PassportEntryEdit | null {
  if (!passesEntryGates("professional_experiences", { source: entry.source })) return null;
  return {
    kind: "experience",
    id: entry.id,
    values: {
      title: entry.title,
      organisationName: text(entry.organisationNameText),
      locationLabel: text(entry.locationLabel),
      startDate: day(entry.startDate),
      endDate: entry.isCurrent ? "" : day(entry.endDate),
      responsibilities: entry.responsibilities.join("\n"),
      isCurrent: entry.isCurrent,
    },
  };
}

export function editableSkill(entry: ProfileSkill): PassportEntryEdit | null {
  if (!passesEntryGates("profile_skills", { verification_level: entry.verificationLevel })) return null;
  return {
    kind: "skill",
    id: entry.id,
    values: { name: entry.skillName, category: text(entry.category), yearsExperience: amount(entry.yearsExperience) },
  };
}

export function editableService(entry: ProfileService): PassportEntryEdit {
  return {
    kind: "service",
    id: entry.id,
    values: {
      name: entry.name,
      description: text(entry.description),
      locations: entry.locations.join(", "),
      availabilityLabel: text(entry.availabilityLabel),
    },
  };
}

export function editableCredential(entry: ProfileCertification): PassportEntryEdit | null {
  if (!passesEntryGates("profile_certifications", { verification_state: entry.verificationState })) return null;
  return {
    kind: "certification",
    id: entry.id,
    values: {
      name: entry.name,
      issuer: text(entry.issuer),
      issueDate: day(entry.issueDate),
      expiryDate: day(entry.expiryDate),
      credentialIdPublic: text(entry.credentialIdPublic),
      category: entry.category,
    },
  };
}

export function editableEducation(entry: ProfileEducation): PassportEntryEdit {
  return {
    kind: "education",
    id: entry.id,
    values: {
      institution: entry.institution,
      qualification: text(entry.qualification),
      course: text(entry.course),
      fieldOfStudy: text(entry.fieldOfStudy),
      startDate: day(entry.startDate),
      endDate: day(entry.endDate),
      credentialIdPublic: text(entry.credentialIdPublic),
    },
  };
}

export function editableSkillFact(entry: SkillFactRow): PassportEntryEdit | null {
  if (!passesEntryGates("skill_passport_facts", { verified_projects: entry.verified_projects })) return null;
  return {
    kind: "skillFact",
    id: entry.id,
    values: {
      skillName: entry.skill_name,
      yearsExperience: amount(entry.years_experience),
      tools: (entry.tools_owned ?? []).join(", "),
      proficiency: text(entry.proficiency),
    },
  };
}

export function editableWorkPhoto(entry: WorkPhotoRow): PassportEntryEdit | null {
  const gate = { supervisor_verified: entry.supervisor_verified, brand_verified: entry.brand_verified };
  if (!passesEntryGates("work_portfolio_items", gate)) return null;
  return {
    kind: "workPhoto",
    id: entry.id,
    imageUrl: entry.image_url,
    values: { caption: text(entry.caption), workCategory: text(entry.work_category), location: text(entry.location) },
  };
}
