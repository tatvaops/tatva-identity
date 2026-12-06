import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { availabilitySchema } from "@/lib/domain/profile-schemas";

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
  if (input.professionalTitle) updates.professional_title = input.professionalTitle;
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
