"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { slugify } from "@/lib/domain/slug";
import {
  organisationIssueMessage,
  organisationSchema,
  orgCredentialSchema,
  orgMemberSchema,
  orgServiceSchema,
  WEBSITE_FIELD_MESSAGE,
} from "@/lib/domain/workspace-schemas";
import { ORGANISATION_FIELD_LIMITS, organisationFieldMessage } from "@/lib/domain/company-ui-profile";
import { isFutureMonth } from "@/lib/domain/crew-invites";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { ACTION_LIMITS } from "@/lib/actions/action-guards";
import {
  asOrgRole,
  canEditOrganisation,
  canManageMembers,
  invitableRoles,
  ORG_ROLES,
  PROJECT_LINK_ROLES,
  projectSlugFromInput,
  removalRefusal,
  roleChangeRefusal,
  type OrgRole,
} from "@/lib/domain/org-permissions";
import { limitAction, notify } from "@/lib/actions/notify";

type Supabase = NonNullable<Awaited<ReturnType<typeof requireUser>>["supabase"]>;

const EDIT_DENIED = "Only organisation owners and admins can change organisation details. Recruiters post and manage jobs and gigs.";
const MEMBERS_DENIED = "Only organisation owners and admins can manage members.";
const REVIEW_NOT_ELIGIBLE =
  "You can review an organisation only after working with it on a project the Tatva team has verified.";

function splitList(value: string) {
  return value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** The caller's effective role in the organisation (the creator counts as owner). */
async function callerRole(supabase: Supabase, organisationId: string): Promise<OrgRole | null> {
  const { data } = await supabase.rpc("trust_org_role", { org_id: organisationId });
  return asOrgRole(data);
}

function revalidateOrganisation() {
  revalidatePath("/companies");
  revalidatePath("/companies/[slug]", "layout");
  revalidatePath("/companies/[slug]/team", "page");
  revalidatePath("/org/[slug]", "layout");
  revalidatePath("/service-brands");
  revalidatePath("/product-brands");
}

const uuid = z.string().uuid();

/**
 * The organisation form's schema, with room for two numbers in the public
 * phone (the contact card dials the first of "a / b"). Every other limit is
 * the shared one; the form's inputs carry the same limits (maxLength).
 */
const organisationSaveSchema = organisationSchema.extend({
  publicPhone: z.string().trim().max(ORGANISATION_FIELD_LIMITS.publicPhone).optional(),
});

/** Names the first field the save refused; falls back to the general message. */
function organisationSaveMessage(error: z.ZodError, fallback: string): string {
  const first = error.issues[0];
  if (first?.path[0] === "website" && first.code !== "too_big") return WEBSITE_FIELD_MESSAGE;
  return organisationFieldMessage(first) ?? organisationIssueMessage(error, fallback);
}

export async function createOrganisation(input: unknown): Promise<ActionResult> {
  const parsed = organisationSaveSchema.safeParse(input);
  if (!parsed.success) return fail(organisationSaveMessage(parsed.error, "Add an organisation name before saving."));
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const slug = slugify(parsed.data.name, "org");
  const foundedYear = parsed.data.foundedYear ? Number.parseInt(parsed.data.foundedYear, 10) : null;
  const created = await auth.supabase.from("organisations").insert({
    slug,
    name: parsed.data.name,
    tagline: parsed.data.tagline || null,
    about: parsed.data.about || null,
    organisation_type: parsed.data.type,
    industry: parsed.data.industry || null,
    city: parsed.data.city || null,
    locality: parsed.data.locality || null,
    founded_year: Number.isFinite(foundedYear) ? foundedYear : null,
    website: parsed.data.website || null,
    public_phone: parsed.data.publicPhone || null,
    public_email: parsed.data.publicEmail || null,
    // Left out of the form, the workplace area is left unset.
    ...(parsed.data.officeLocality === undefined ? {} : { office_locality: parsed.data.officeLocality || null }),
    service_areas: splitList(parsed.data.serviceAreas ?? ""),
    team_size_label: parsed.data.teamSizeLabel || null,
    state: parsed.data.state || null,
    // The "Page style" choice: a service or product brand gets its brand page from the start.
    passport_kind: parsed.data.passportKind ?? "other",
    created_by: auth.ctx.userId,
  });
  if (created.error) return fail(created.error.message);
  const org = await auth.supabase.from("organisations").select("id").eq("slug", slug).maybeSingle();
  if (org.data?.id) {
    await auth.supabase.from("organisation_members").insert({
      organisation_id: org.data.id,
      profile_id: auth.ctx.userId,
      role_title: "Owner",
      member_kind: "leadership",
      visibility: "public",
      org_role: "owner",
      invite_status: "active",
    });
    await auth.supabase.from("profiles").update({ current_organisation_id: org.data.id }).eq("id", auth.ctx.userId);
  }
  revalidatePath("/companies");
  revalidatePath("/service-brands");
  revalidatePath("/product-brands");
  redirect(`/companies/${slug}`);
}

export async function updateOrganisation(slug: string, input: unknown): Promise<ActionResult> {
  const parsed = organisationSaveSchema.safeParse(input);
  if (!parsed.success) return fail(organisationSaveMessage(parsed.error, "Check the organisation details, then try again."));
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const foundedYear = parsed.data.foundedYear ? Number.parseInt(parsed.data.foundedYear, 10) : null;
  const existing = await auth.supabase.from("organisations").select("id").eq("slug", slug).maybeSingle();
  if (!existing.data) return fail("Organisation not found.");
  if (!canEditOrganisation(await callerRole(auth.supabase, existing.data.id))) return fail(EDIT_DENIED);
  const { data, error } = await auth.supabase
    .from("organisations")
    .update({
      name: parsed.data.name,
      tagline: parsed.data.tagline || null,
      about: parsed.data.about || null,
      organisation_type: parsed.data.type,
      industry: parsed.data.industry || null,
      city: parsed.data.city || null,
      locality: parsed.data.locality || null,
      founded_year: Number.isFinite(foundedYear) ? foundedYear : null,
      website: parsed.data.website || null,
      public_phone: parsed.data.publicPhone || null,
      public_email: parsed.data.publicEmail || null,
      // Absent from the input means unchanged: a stored workplace area is never wiped by a form without the field.
      ...(parsed.data.officeLocality === undefined ? {} : { office_locality: parsed.data.officeLocality || null }),
      service_areas: splitList(parsed.data.serviceAreas ?? ""),
      team_size_label: parsed.data.teamSizeLabel || null,
      state: parsed.data.state || null,
      passport_kind: parsed.data.passportKind || undefined,
    })
    .eq("id", existing.data.id)
    .select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail(EDIT_DENIED);
  revalidatePath(`/companies/${slug}`);
  revalidatePath(`/org/${slug}`);
  revalidatePath("/service-brands");
  revalidatePath("/product-brands");
  return { ok: true };
}

export async function addOrganisationService(input: unknown): Promise<ActionResult> {
  const parsed = orgServiceSchema.safeParse(input);
  if (!parsed.success) return fail("Add a service name before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!canEditOrganisation(await callerRole(auth.supabase, parsed.data.organisationId))) return fail(EDIT_DENIED);
  const { error } = await auth.supabase.from("organisation_services").insert({
    organisation_id: parsed.data.organisationId,
    name: parsed.data.name,
    description: parsed.data.description || null,
    locations: splitList(parsed.data.locations),
    pricing_model: parsed.data.pricingModel || null,
  });
  if (error) return fail(error.message);
  revalidateOrganisation();
  revalidatePath("/services");
  return { ok: true };
}

export async function removeOrganisationService(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ serviceId: uuid }).safeParse(input);
  if (!parsed.success) return fail("Choose a service to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const row = await auth.supabase.from("organisation_services").select("id, organisation_id").eq("id", parsed.data.serviceId).maybeSingle();
  if (!row.data) return fail("That service no longer exists.");
  if (!canEditOrganisation(await callerRole(auth.supabase, row.data.organisation_id))) return fail(EDIT_DENIED);
  const { data, error } = await auth.supabase.from("organisation_services").delete().eq("id", parsed.data.serviceId).select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail(EDIT_DENIED);
  revalidateOrganisation();
  revalidatePath("/services");
  return { ok: true };
}

export async function addOrganisationCredential(input: unknown): Promise<ActionResult> {
  const parsed = orgCredentialSchema.safeParse(input);
  if (!parsed.success) return fail("Add a credential name before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!canEditOrganisation(await callerRole(auth.supabase, parsed.data.organisationId))) return fail(EDIT_DENIED);
  const { error } = await auth.supabase.from("organisation_credentials").insert({
    organisation_id: parsed.data.organisationId,
    name: parsed.data.name,
    category: parsed.data.category,
    verification_state: "not_submitted",
    public_visible: true,
  });
  if (error) return fail(error.message);
  revalidateOrganisation();
  return { ok: true };
}

export async function removeOrganisationCredential(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ credentialId: uuid }).safeParse(input);
  if (!parsed.success) return fail("Choose a credential to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const row = await auth.supabase
    .from("organisation_credentials")
    .select("id, organisation_id")
    .eq("id", parsed.data.credentialId)
    .maybeSingle();
  if (!row.data) return fail("That credential no longer exists.");
  if (!canEditOrganisation(await callerRole(auth.supabase, row.data.organisation_id))) return fail(EDIT_DENIED);
  const { data, error } = await auth.supabase.from("organisation_credentials").delete().eq("id", parsed.data.credentialId).select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail(EDIT_DENIED);
  revalidateOrganisation();
  return { ok: true };
}

export async function inviteOrganisationMember(input: unknown): Promise<ActionResult> {
  const parsed = orgMemberSchema.safeParse(input);
  if (!parsed.success) return fail("Add a person handle before inviting.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const role = await callerRole(auth.supabase, parsed.data.organisationId);
  if (!canManageMembers(role)) return fail(MEMBERS_DENIED);
  if (!invitableRoles(role).includes(parsed.data.orgRole)) return fail("You cannot invite someone with that role.");
  const person = await auth.supabase.from("public_profiles").select("id, handle").eq("handle", parsed.data.handle.replace(/^@/, "")).maybeSingle();
  if (!person.data) return fail("No public profile uses that handle.");
  if (person.data.id === auth.ctx.userId) return fail("You are already part of this organisation.");
  const existing = await auth.supabase
    .from("organisation_members")
    .select("id, invite_status")
    .eq("organisation_id", parsed.data.organisationId)
    .eq("profile_id", person.data.id)
    .maybeSingle();
  if (existing.data) {
    return fail(existing.data.invite_status === "invited" ? "That person already has a pending invitation." : "That person is already a member.");
  }
  const { error } = await auth.supabase.from("organisation_members").insert({
    organisation_id: parsed.data.organisationId,
    profile_id: person.data.id,
    role_title: parsed.data.roleTitle || null,
    department: parsed.data.department || null,
    org_role: parsed.data.orgRole,
    visibility: parsed.data.visibility,
    invite_status: "invited",
    member_kind: parsed.data.orgRole === "admin" ? "leadership" : "employee",
  });
  if (error) return fail(error.message);
  await notify(
    auth.supabase,
    person.data.id,
    "org_invite",
    "Organisation invitation",
    parsed.data.roleTitle || "You've been invited to an organisation.",
    "/network?tab=invites",
  );
  revalidateOrganisation();
  revalidatePath("/network");
  return { ok: true };
}

type MembershipRow = { id: string; organisation_id: string; profile_id: string; org_role: string; invite_status: string };

async function loadMembership(supabase: Supabase, membershipId: string) {
  const row = await supabase
    .from("organisation_members")
    .select("id, organisation_id, profile_id, org_role, invite_status")
    .eq("id", membershipId)
    .maybeSingle();
  if (!row.data) return null;
  const membership = row.data as MembershipRow;
  const targetRole = asOrgRole(membership.org_role);
  if (!targetRole) return null;
  const last = await supabase.rpc("trust_is_last_active_owner", { member_id: membership.id });
  return { membership, targetRole, isLastActiveOwner: Boolean(last.data) };
}

export async function changeOrganisationMemberRole(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ membershipId: uuid, orgRole: z.enum(ORG_ROLES) }).safeParse(input);
  if (!parsed.success) return fail("Choose a member and a role.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const loaded = await loadMembership(auth.supabase, parsed.data.membershipId);
  if (!loaded) return fail("That membership is no longer available.");
  const actor = await callerRole(auth.supabase, loaded.membership.organisation_id);
  const refusal = roleChangeRefusal(
    actor,
    {
      role: loaded.targetRole,
      status: loaded.membership.invite_status,
      isSelf: loaded.membership.profile_id === auth.ctx.userId,
      isLastActiveOwner: loaded.isLastActiveOwner,
    },
    parsed.data.orgRole,
  );
  if (refusal) return fail(refusal);
  const { data, error } = await auth.supabase
    .from("organisation_members")
    .update({ org_role: parsed.data.orgRole })
    .eq("id", parsed.data.membershipId)
    .select("org_role");
  if (error) return fail(error.message);
  if (data?.[0]?.org_role !== parsed.data.orgRole) return fail("Only an owner can change roles.");
  revalidateOrganisation();
  return { ok: true };
}

/** Remove a member or cancel an invitation (owners and admins; admins never remove owners). */
export async function removeOrganisationMember(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ membershipId: uuid }).safeParse(input);
  if (!parsed.success) return fail("Choose a member to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const loaded = await loadMembership(auth.supabase, parsed.data.membershipId);
  if (!loaded) return fail("That membership is no longer available.");
  const isSelf = loaded.membership.profile_id === auth.ctx.userId;
  const actor = await callerRole(auth.supabase, loaded.membership.organisation_id);
  const refusal = removalRefusal(actor, {
    role: loaded.targetRole,
    status: loaded.membership.invite_status,
    isSelf,
    isLastActiveOwner: loaded.isLastActiveOwner,
  });
  if (refusal) return fail(refusal);
  const { data, error } = await auth.supabase.from("organisation_members").delete().eq("id", parsed.data.membershipId).select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail(MEMBERS_DENIED);
  if (isSelf) {
    await auth.supabase
      .from("profiles")
      .update({ current_organisation_id: null })
      .eq("id", auth.ctx.userId)
      .eq("current_organisation_id", loaded.membership.organisation_id);
  }
  revalidateOrganisation();
  revalidatePath("/network");
  return { ok: true };
}

export async function leaveOrganisation(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ organisationId: uuid }).safeParse(input);
  if (!parsed.success) return fail("Choose an organisation to leave.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const row = await auth.supabase
    .from("organisation_members")
    .select("id")
    .eq("organisation_id", parsed.data.organisationId)
    .eq("profile_id", auth.ctx.userId)
    .maybeSingle();
  if (!row.data) return fail("You are not a member of this organisation.");
  return removeOrganisationMember({ membershipId: row.data.id });
}

// ---------------------------------------------------------------------------
// Where you work (Settings). A member's own choices about their own
// membership: whether they show on the organisation's page, and adding their
// role there to their passport. Both act only on the caller's own rows.
// ---------------------------------------------------------------------------
const NOT_ON_TEAM = "You are not on this organisation's team.";

function revalidateOwnPassport(handle: string | null | undefined, occupationMode?: string | null) {
  revalidatePath("/passport");
  revalidatePath("/settings");
  if (!handle) return;
  revalidatePath(`/passport/${handle}`);
  revalidatePath(personPublicHref(handle, occupationMode));
}

/** Show or hide yourself on an organisation's public page. */
export async function setMembershipVisibility(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ organisationId: uuid, visibility: z.enum(["public", "private"]) }).safeParse(input);
  if (!parsed.success) return fail("Choose whether to show you on the organisation's page.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const { data, error } = await auth.supabase
    .from("organisation_members")
    .update({ visibility: parsed.data.visibility })
    .eq("organisation_id", parsed.data.organisationId)
    .eq("profile_id", auth.ctx.userId)
    .eq("invite_status", "active")
    .select("visibility");
  if (error) return fail(error.message);
  if (!data?.length) return fail(NOT_ON_TEAM);
  if (data[0]?.visibility !== parsed.data.visibility) return fail("That change did not save. Try again.");
  revalidateOrganisation();
  revalidatePath("/settings");
  return { ok: true };
}

const workplaceRoleSchema = z.object({
  organisationId: uuid,
  title: z.string().trim().min(2, "Add your role, for example Site supervisor.").max(120, "Keep the role to 120 characters."),
  startMonth: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^\d{4}-(0[1-9]|1[0-2])$/.test(value), "Choose the month and year you started.")
    .refine((value) => !value || !isFutureMonth(value), "The start month cannot be in the future."),
});

/**
 * Add your role at an organisation you are on the team of (for example after a
 * handle invitation) to your passport. It is self declared: only the
 * organisation can confirm it.
 */
export async function addRoleAtOrganisation(input: unknown): Promise<ActionResult> {
  const parsed = workplaceRoleSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Add your role before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const { organisationId, title, startMonth } = parsed.data;
  const [membership, organisation, open] = await Promise.all([
    auth.supabase
      .from("organisation_members")
      .select("id")
      .eq("organisation_id", organisationId)
      .eq("profile_id", auth.ctx.userId)
      .eq("invite_status", "active")
      .maybeSingle(),
    auth.supabase.from("organisations").select("name").eq("id", organisationId).maybeSingle(),
    auth.supabase
      .from("professional_experiences")
      .select("id")
      .eq("profile_id", auth.ctx.userId)
      .eq("organisation_id", organisationId)
      .is("end_date", null)
      .limit(1),
  ]);
  if (membership.error || organisation.error || open.error) return fail("Couldn't check your team right now. Try again.");
  if (!membership.data) return fail(NOT_ON_TEAM);
  if (!organisation.data) return fail("That organisation is no longer available.");
  if (open.data?.length) return fail(`Your role at ${organisation.data.name} is already on your passport.`);
  const { error } = await auth.supabase.from("professional_experiences").insert({
    profile_id: auth.ctx.userId,
    title,
    organisation_id: organisationId,
    organisation_name_text: organisation.data.name,
    start_date: startMonth ? `${startMonth}-01` : null,
    end_date: null,
    is_current: true,
    source: "self_declared",
  });
  if (error) return fail(error.message);
  revalidateOwnPassport(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  revalidatePath("/companies/[slug]/team", "page");
  return { ok: true };
}

export async function respondToOrganisationInvite(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({
      membershipId: z.string().uuid(),
      accept: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) return fail("Choose an invitation to respond to.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const row = await auth.supabase
    .from("organisation_members")
    .select("id, organisation_id, invite_status")
    .eq("id", parsed.data.membershipId)
    .eq("profile_id", auth.ctx.userId)
    .maybeSingle();
  if (!row.data || row.data.invite_status !== "invited") return fail("That invitation is no longer pending.");
  if (parsed.data.accept) {
    const { error } = await auth.supabase
      .from("organisation_members")
      .update({ invite_status: "active" })
      .eq("id", parsed.data.membershipId)
      .eq("profile_id", auth.ctx.userId);
    if (error) return fail(error.message);
    await auth.supabase.from("profiles").update({ current_organisation_id: row.data.organisation_id }).eq("id", auth.ctx.userId);
  } else {
    const { error } = await auth.supabase
      .from("organisation_members")
      .delete()
      .eq("id", parsed.data.membershipId)
      .eq("profile_id", auth.ctx.userId);
    if (error) return fail(error.message);
  }
  revalidatePath("/network");
  revalidatePath("/companies");
  revalidatePath("/notifications");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Reviews. The database derives the project and the relationship label
// (verified client / verified employer) from the reviewer's evidence; the
// reviewer chooses only the rating and the words.
// ---------------------------------------------------------------------------
const organisationReviewSchema = z.object({
  organisationId: uuid,
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().min(8).max(1000),
  projectId: uuid.optional(),
});

export async function writeOrganisationReview(input: unknown): Promise<ActionResult> {
  const parsed = organisationReviewSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a rating from 1 to 5 and describe the work you shared (at least 8 characters).");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { organisationId, rating, body, projectId } = parsed.data;
  if (await callerRole(auth.supabase, organisationId)) return fail("People from this organisation cannot review it.");
  const existing = await auth.supabase
    .from("reviews")
    .select("id")
    .eq("organisation_id", organisationId)
    .eq("reviewer_profile_id", auth.ctx.userId)
    .maybeSingle();
  if (existing.data) {
    const { data, error } = await auth.supabase.from("reviews").update({ rating, body }).eq("id", existing.data.id).select("id");
    if (error) return fail(error.message);
    if (!data?.length) return fail("You can no longer edit this review.");
  } else {
    const basis = await auth.supabase.rpc("trust_review_basis", { org_id: organisationId });
    const rows = (basis.data ?? []) as { project_id: string; relationship: string }[];
    if (!rows.length || (projectId && !rows.some((row) => row.project_id === projectId))) return fail(REVIEW_NOT_ELIGIBLE);
    const { error } = await auth.supabase.from("reviews").insert({
      organisation_id: organisationId,
      project_id: projectId ?? null,
      reviewer_profile_id: auth.ctx.userId,
      rating,
      body,
    });
    if (error) return fail(error.message);
  }
  revalidateOrganisation();
  return { ok: true };
}

export async function deleteOrganisationReview(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ organisationId: uuid }).safeParse(input);
  if (!parsed.success) return fail("Choose a review to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { data, error } = await auth.supabase
    .from("reviews")
    .delete()
    .eq("organisation_id", parsed.data.organisationId)
    .eq("reviewer_profile_id", auth.ctx.userId)
    .select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail("You have not reviewed this organisation.");
  revalidateOrganisation();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Projects <-> organisations. A link is a request until the other side
// confirms: the project's creator confirms an organisation's request, the
// organisation's owner or admin confirms a project's. On a project an operator
// has verified, only operators confirm.
// ---------------------------------------------------------------------------
async function resolveProject(supabase: Supabase, reference: string) {
  const query = supabase.from("network_projects").select("id, slug, name, verified");
  if (uuid.safeParse(reference).success) return (await query.eq("id", reference).maybeSingle()).data;
  const slug = projectSlugFromInput(reference);
  if (!slug) return null;
  return (await query.eq("slug", slug).maybeSingle()).data;
}

async function resolveOrganisation(supabase: Supabase, reference: string) {
  const query = supabase.from("organisations").select("id, slug, name");
  if (uuid.safeParse(reference).success) return (await query.eq("id", reference).maybeSingle()).data;
  const slug = reference.trim().replace(/^.*\/(companies|org)\//, "").replace(/[/?#].*$/, "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) return null;
  return (await query.eq("slug", slug).maybeSingle()).data;
}

const linkRequestSchema = z.object({
  side: z.enum(["organisation", "project"]),
  project: z.string().trim().min(1).max(300),
  organisation: z.string().trim().min(1).max(300),
  role: z.enum(PROJECT_LINK_ROLES),
});

export async function requestProjectOrganisationLink(input: unknown): Promise<ActionResult> {
  const parsed = linkRequestSchema.safeParse(input);
  if (!parsed.success) return fail("Choose the project, the organisation and its role on the project.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const project = await resolveProject(auth.supabase, parsed.data.project);
  if (!project) return fail("No project matches that link or name.");
  const organisation = await resolveOrganisation(auth.supabase, parsed.data.organisation);
  if (!organisation) return fail("No organisation matches that link.");
  if (parsed.data.side === "organisation") {
    if (!canEditOrganisation(await callerRole(auth.supabase, organisation.id))) {
      return fail("Only organisation owners and admins can add the organisation to a project.");
    }
  } else {
    const creator = await auth.supabase.from("project_creators").select("project_id").eq("project_id", project.id).maybeSingle();
    if (!creator.data) return fail("Only the person who added this project can name organisations on it.");
  }
  const existing = await auth.supabase
    .from("project_organisations")
    .select("id, status")
    .eq("project_id", project.id)
    .eq("organisation_id", organisation.id)
    .maybeSingle();
  if (existing.data) {
    return fail(existing.data.status === "pending" ? "A request for this link is already waiting." : "This organisation is already on that project.");
  }
  const { error } = await auth.supabase.from("project_organisations").insert({
    project_id: project.id,
    organisation_id: organisation.id,
    role: parsed.data.role,
    initiated_by: parsed.data.side,
  });
  if (error) return fail(error.message);
  revalidateOrganisation();
  revalidatePath(`/projects/${project.slug}`);
  return { ok: true };
}

/** Confirm a pending link (accept) or decline / withdraw / remove a link (accept = false). */
export async function respondToProjectOrganisationLink(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ linkId: uuid, accept: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail("Choose a project link.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const link = await auth.supabase
    .from("project_organisations")
    .select("id, status, network_projects(slug, verified)")
    .eq("id", parsed.data.linkId)
    .maybeSingle();
  if (!link.data) return fail("That project link is no longer available.");
  const project = link.data.network_projects as unknown as { slug?: string; verified?: boolean } | null;
  if (parsed.data.accept) {
    if (link.data.status !== "pending") return fail("This link is already confirmed.");
    if (project?.verified) return fail("This project was verified by the Tatva team, so only the team can confirm new organisations on it.");
    const { data, error } = await auth.supabase
      .from("project_organisations")
      .update({ status: "confirmed" })
      .eq("id", parsed.data.linkId)
      .select("id");
    if (error) return fail(error.message);
    if (!data?.length) return fail("Only the other side of this link can confirm it.");
  } else {
    const { data, error } = await auth.supabase.from("project_organisations").delete().eq("id", parsed.data.linkId).select("id");
    if (error) return fail(error.message);
    if (!data?.length) {
      return fail(
        project?.verified
          ? "This project was verified by the Tatva team. Ask the team to change the organisations on it."
          : "You cannot remove this project link.",
      );
    }
  }
  revalidateOrganisation();
  if (project?.slug) revalidatePath(`/projects/${project.slug}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// People on projects. Someone named by an organisation or an operator appears
// only after they accept; anyone can take themselves off a project.
// ---------------------------------------------------------------------------
export async function nameProjectContributor(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({
      organisationId: uuid,
      projectId: uuid,
      handle: z.string().trim().min(2).max(80),
      roleTitle: z.string().trim().max(80),
    })
    .safeParse(input);
  if (!parsed.success) return fail("Choose a project and the person's handle.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!canEditOrganisation(await callerRole(auth.supabase, parsed.data.organisationId))) {
    return fail("Only organisation owners and admins can name people on projects.");
  }
  const person = await auth.supabase.from("public_profiles").select("id").eq("handle", parsed.data.handle.replace(/^@/, "")).maybeSingle();
  if (!person.data) return fail("No public profile uses that handle.");
  const project = await auth.supabase.from("network_projects").select("slug, name").eq("id", parsed.data.projectId).maybeSingle();
  if (!project.data) return fail("That project is no longer available.");
  const { error } = await auth.supabase.from("project_contributors").insert({
    project_id: parsed.data.projectId,
    profile_id: person.data.id,
    organisation_id: parsed.data.organisationId,
    role_title: parsed.data.roleTitle || null,
    opted_in: false,
  });
  if (error) {
    return fail(
      error.code === "23505"
        ? "That person is already on this project."
        : "You can name only active members of your organisation, on unverified projects your organisation is confirmed on.",
    );
  }
  await notify(
    auth.supabase,
    person.data.id,
    "mention",
    "You were named on a project",
    `${project.data.name}: accept to show it on your passport, or decline.`,
    `/projects/${project.data.slug}`,
  );
  revalidatePath(`/projects/${project.data.slug}`);
  return { ok: true };
}

/** Accept a project mention (show it) or decline / leave (remove yourself from the project). */
export async function respondToProjectMention(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ contributorId: uuid, accept: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail("Choose a project to respond to.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const row = await auth.supabase
    .from("project_contributors")
    .select("id, opted_in, network_projects(slug)")
    .eq("id", parsed.data.contributorId)
    .eq("profile_id", auth.ctx.userId)
    .maybeSingle();
  if (!row.data) return fail("That project mention is no longer available.");
  const project = row.data.network_projects as unknown as { slug?: string } | null;
  if (parsed.data.accept) {
    if (row.data.opted_in) return { ok: true };
    const { error } = await auth.supabase
      .from("project_contributors")
      .update({ opted_in: true })
      .eq("id", parsed.data.contributorId)
      .eq("profile_id", auth.ctx.userId);
    if (error) return fail(error.message);
  } else {
    const { error } = await auth.supabase
      .from("project_contributors")
      .delete()
      .eq("id", parsed.data.contributorId)
      .eq("profile_id", auth.ctx.userId);
    if (error) return fail(error.message);
  }
  revalidatePath("/profile", "layout");
  revalidatePath("/projects");
  if (project?.slug) revalidatePath(`/projects/${project.slug}`);
  return { ok: true };
}
