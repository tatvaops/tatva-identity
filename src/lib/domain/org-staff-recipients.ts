/**
 * Who hears about a new job or gig application to an organisation's listing.
 *
 * The rows are read with the service role: row level security hides members
 * whose visibility is private from the applicant, and those owners and staff
 * must still be told. This module only decides who, from the rows read.
 */

/** Membership roles that are told about new applications. */
export const ORG_STAFF_ROLES = ["owner", "admin", "recruiter"] as const;

const STAFF_ROLES: ReadonlySet<string> = new Set(ORG_STAFF_ROLES);
/** Any uuid shape (seeded ids included), so nothing else can reach a filter string. */
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OrgMembershipRow = {
  profile_id: string | null;
  org_role: string | null;
  invite_status: string | null;
  /** Not used: private members are told too. */
  visibility?: string | null;
};

/**
 * PostgREST `or` filter for the membership rows orgStaffRecipients needs: the
 * staff roles, plus the creator's own row whatever its role. Use it with
 * organisation_id and invite_status = "active".
 */
export function orgStaffMembershipFilter(createdBy: string | null | undefined): string {
  const staff = `org_role.in.(${ORG_STAFF_ROLES.join(",")})`;
  return createdBy && UUID_SHAPE.test(createdBy) ? `${staff},profile_id.eq.${createdBy}` : staff;
}

/**
 * The profiles to tell: active owners, admins and recruiters whatever their
 * visibility, plus the organisation's creator while they are still an active
 * member. Each person once, in row order, and never the person who acted.
 */
export function orgStaffRecipients(input: {
  members: readonly OrgMembershipRow[];
  createdBy?: string | null;
  actorId?: string | null;
}): string[] {
  const active = input.members.filter(
    (row): row is OrgMembershipRow & { profile_id: string } =>
      row.invite_status === "active" && typeof row.profile_id === "string" && row.profile_id.length > 0,
  );
  const ids = new Set<string>();
  for (const row of active) {
    if (row.org_role && STAFF_ROLES.has(row.org_role)) ids.add(row.profile_id);
  }
  const creator = input.createdBy ?? null;
  if (creator && active.some((row) => row.profile_id === creator)) ids.add(creator);
  if (input.actorId) ids.delete(input.actorId);
  return [...ids];
}
