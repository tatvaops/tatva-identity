/**
 * Organisation role matrix. Mirrors the database rules in
 * supabase/migrations/20261207090000_trust_and_listings.sql (section 6), which
 * remain the security boundary; these helpers only let the app explain a
 * refusal before it reaches the database.
 *
 *   owner     everything, including other owners and every role change
 *   admin     organisation details, credentials, services, non-owner members
 *   recruiter jobs, gigs and their applications only
 *   member    nothing beyond their own membership
 */

export const ORG_ROLES = ["owner", "admin", "recruiter", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const PROJECT_LINK_ROLES = ["client", "main_contractor", "subcontractor", "vendor", "consultant"] as const;
export type ProjectLinkRole = (typeof PROJECT_LINK_ROLES)[number];

export function asOrgRole(value: unknown): OrgRole | null {
  return typeof value === "string" && (ORG_ROLES as readonly string[]).includes(value) ? (value as OrgRole) : null;
}

export function orgRoleLabel(role: OrgRole): string {
  return { owner: "Owner", admin: "Admin", recruiter: "Recruiter", member: "Member" }[role];
}

export function projectLinkRoleLabel(role: string): string {
  const labels: Record<ProjectLinkRole, string> = {
    client: "Client",
    main_contractor: "Main contractor",
    subcontractor: "Subcontractor",
    vendor: "Vendor",
    consultant: "Consultant",
  };
  return (PROJECT_LINK_ROLES as readonly string[]).includes(role) ? labels[role as ProjectLinkRole] : role;
}

/** Owners and admins: organisation details, logo, services, credentials, project links. */
export function canEditOrganisation(role: OrgRole | null): boolean {
  return role === "owner" || role === "admin";
}

/** Owners and admins invite and remove members (admins never touch owners). */
export function canManageMembers(role: OrgRole | null): boolean {
  return role === "owner" || role === "admin";
}

/** Owners, admins and recruiters post and run jobs, gigs and applications. */
export function canPostListings(role: OrgRole | null): boolean {
  return role === "owner" || role === "admin" || role === "recruiter";
}

/** Roles a caller may hand out when inviting someone. Owners are made by promotion. */
export function invitableRoles(role: OrgRole | null): OrgRole[] {
  return canManageMembers(role) ? ["admin", "recruiter", "member"] : [];
}

export const LAST_OWNER_MESSAGE = "An organisation needs at least one owner. Make someone else an owner first.";

type MemberTarget = { role: OrgRole; status: string; isSelf: boolean; isLastActiveOwner: boolean };

/** Why the caller may not change a membership's role, or null when they may. */
export function roleChangeRefusal(actor: OrgRole | null, target: MemberTarget, next: OrgRole): string | null {
  if (next === target.role) return "That person already has this role.";
  if (target.isLastActiveOwner && next !== "owner") return LAST_OWNER_MESSAGE;
  if (actor === "owner") return null;
  if (target.isSelf) {
    const stepDown =
      (target.role === "admin" && (next === "recruiter" || next === "member")) ||
      (target.role === "recruiter" && next === "member");
    return stepDown ? null : "Only an owner can change roles.";
  }
  return "Only an owner can change roles.";
}

/** Why the caller may not remove a membership (or cancel an invitation), or null when they may. */
export function removalRefusal(actor: OrgRole | null, target: MemberTarget): string | null {
  if (target.isLastActiveOwner) return LAST_OWNER_MESSAGE;
  if (target.isSelf) return null;
  if (!canManageMembers(actor)) return "Only organisation owners and admins can remove members.";
  if (target.role === "owner" && actor !== "owner") return "Only an owner can remove another owner.";
  return null;
}

/** A review rating is a whole number of stars from 1 to 5. */
export function isWholeStarRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Accepts a project slug or a link to /projects/<slug>; returns the slug or null. */
export function projectSlugFromInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/projects\/([^/?#\s]+)/);
  const slug = (match ? match[1] : trimmed).toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,119}$/.test(slug) ? slug : null;
}
