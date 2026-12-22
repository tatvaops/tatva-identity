"use server";

import { revalidatePath } from "next/cache";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import {
  aboutSchema,
  certificationEditSchema,
  certificationSchema,
  educationEditSchema,
  educationSchema,
  endorsementSchema,
  evidenceItemSchema,
  experienceEditSchema,
  experienceSchema,
  handleSchema,
  notificationPrefsSchema,
  onboardingSchema,
  privacySchema,
  portfolioItemEditSchema,
  portfolioItemSchema,
  profileServiceEditSchema,
  profileServiceSchema,
  projectSchema,
  recordIdSchema,
  skillFactEditSchema,
  skillFactSchema,
  skillEditSchema,
  skillSchema,
  verificationRequestSchema,
} from "@/lib/domain/profile-schemas";
import { limitAction, notify } from "@/lib/actions/notify";
import { slugify } from "@/lib/domain/slug";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { handleBlocksPublicClaim, normalizeHandle, ONBOARDING_STEPS, shouldClaimOnboardingHandle } from "@/lib/domain/onboarding";
import {
  availabilityPatchSchema,
  availabilityUpdates,
  certificationColumns,
  educationColumns,
  experienceColumns,
  profileAboutUpdates,
  serviceColumns,
  skillColumns,
  skillFactColumns,
  updateOwnEntry,
  updateOwnProfile,
  workPhotoColumns,
  type EntryWriteResult,
} from "@/lib/data/profile-write";
import { ACTION_LIMITS, isUniqueViolation } from "@/lib/actions/action-guards";
import type { OccupationMode } from "@/lib/types/identity";

function revalidateProfile(handle: string | undefined, occupationMode?: OccupationMode | string | null) {
  const resolved = handle ?? "";
  revalidatePath(`/people/${resolved}`);
  revalidatePath("/passport");
  revalidatePath(`/passport/${resolved}`);
  revalidatePath("/feed");
  revalidatePath("/professionals");
  revalidatePath("/gig-workers");
  revalidatePath("/search");
  if (resolved) {
    revalidatePath(personPublicHref(resolved, occupationMode));
    revalidatePath(`/professionals/${resolved}`);
    revalidatePath(`/gig-workers/${resolved}`);
  }
}

async function claimHandle(
  supabase: NonNullable<Awaited<ReturnType<typeof requireUser>>["supabase"]>,
  userId: string,
  raw: string,
) {
  const handle = normalizeHandle(raw);
  const parsed = handleSchema.safeParse(handle);
  if (!parsed.success || handleBlocksPublicClaim(handle)) {
    return { error: "Choose a public handle with 3–64 letters, numbers or hyphens." as const, handle: null };
  }
  const existing = await supabase.from("profiles").select("id").eq("handle", handle).maybeSingle();
  if (existing.data && existing.data.id !== userId) {
    return { error: "That handle is already in use." as const, handle: null };
  }
  return { error: null, handle };
}

export async function updateProfileAbout(input: unknown): Promise<ActionResult> {
  // Every field is optional: absent leaves the column alone, empty clears it.
  const parsed = aboutSchema.partial().safeParse(input);
  if (!parsed.success) return fail("Check headline and about, then try again.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const updates = profileAboutUpdates(parsed.data);
  const { error } = await updateOwnProfile(auth.supabase, auth.ctx.userId, updates);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function addExperience(input: unknown): Promise<ActionResult> {
  const parsed = experienceSchema.safeParse(input);
  if (!parsed.success) return fail("Add a role title before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase.from("professional_experiences").insert({
    profile_id: auth.ctx.userId,
    ...experienceColumns(parsed.data),
    source: "self_declared",
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

/** The catalogue skill with this name (any letter case), created when nobody has listed it yet. */
async function catalogueSkillId(
  supabase: NonNullable<Awaited<ReturnType<typeof requireUser>>["supabase"]>,
  name: string,
): Promise<{ id: string; error: null } | { id: null; error: string }> {
  const existing = await supabase.from("skills").select("id").ilike("name", name).limit(1).maybeSingle();
  if (existing.error) return { id: null, error: existing.error.message };
  if (existing.data?.id) return { id: existing.data.id, error: null };
  const created = await supabase.from("skills").insert({ name }).select("id").single();
  if (created.error) return { id: null, error: created.error.message };
  return { id: created.data.id, error: null };
}

export async function addSkill(input: unknown): Promise<ActionResult> {
  const parsed = skillSchema.safeParse(input);
  if (!parsed.success) return fail("Add a skill name before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const skill = await catalogueSkillId(auth.supabase, parsed.data.name);
  if (skill.error !== null) return fail(skill.error);
  const { error } = await auth.supabase.from("profile_skills").insert({
    profile_id: auth.ctx.userId,
    ...skillColumns(parsed.data, skill.id),
    verification_level: "self_declared",
  });
  if (error) {
    if (error.code === "23505") return fail("You already listed that skill.");
    return fail(error.message);
  }
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function addCertification(input: unknown): Promise<ActionResult> {
  const parsed = certificationSchema.safeParse(input);
  if (!parsed.success) return fail("Add a credential name before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase.from("profile_certifications").insert({
    profile_id: auth.ctx.userId,
    ...certificationColumns(parsed.data),
    verification_state: "self_declared",
    public_visible: true,
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function updateAvailability(input: unknown): Promise<ActionResult> {
  const parsed = availabilityPatchSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a valid availability status.");
  const mapped = availabilityUpdates(parsed.data);
  if (mapped.error !== null) return fail(mapped.error);
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const { error } = await updateOwnProfile(auth.supabase, auth.ctx.userId, mapped.updates);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  if (parsed.data.occupationMode && parsed.data.occupationMode !== auth.ctx.profile?.occupationMode) {
    revalidateProfile(auth.ctx.profile?.handle, parsed.data.occupationMode);
  }
  return { ok: true };
}

export async function addOptedInProject(input: unknown): Promise<ActionResult> {
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return fail("Add a project name before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const created = await auth.supabase
    .from("network_projects")
    .insert({
      slug: slugify(parsed.data.name),
      name: parsed.data.name,
      summary: parsed.data.summary || null,
      city: parsed.data.city || null,
      verified: false,
      status: "in_progress",
    })
    .select("id")
    .single();
  if (created.error) return fail(created.error.message);
  const link = await auth.supabase.from("project_contributors").insert({
    project_id: created.data.id,
    profile_id: auth.ctx.userId,
    role_title: parsed.data.roleTitle || null,
    opted_in: true,
  });
  if (link.error) return fail(link.error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  revalidatePath("/projects");
  return { ok: true };
}

export async function addProfileService(input: unknown): Promise<ActionResult> {
  const parsed = profileServiceSchema.safeParse(input);
  if (!parsed.success) return fail("Add a service name before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase.from("profile_services").insert({
    profile_id: auth.ctx.userId,
    ...serviceColumns(parsed.data),
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function requestVerification(input: unknown): Promise<ActionResult> {
  const parsed = verificationRequestSchema.safeParse(input);
  if (!parsed.success) return fail("Choose what you want verified.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const waiting = await auth.supabase
    .from("verification_requests")
    .select("id")
    .eq("profile_id", auth.ctx.userId)
    .eq("kind", parsed.data.kind)
    .eq("status", "pending")
    .limit(1);
  if ((waiting.data ?? []).length > 0) return fail("You already asked for this check. It is waiting for review.");
  const { error } = await auth.supabase.from("verification_requests").insert({
    profile_id: auth.ctx.userId,
    kind: parsed.data.kind,
    status: "pending",
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function endorseSkill(input: unknown): Promise<ActionResult> {
  const parsed = endorsementSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a skill to endorse.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const skill = await auth.supabase
    .from("profile_skills")
    .select("id, profile_id, verification_level")
    .eq("id", parsed.data.profileSkillId)
    .maybeSingle();
  if (!skill.data || skill.data.profile_id === auth.ctx.userId) return fail("You can only endorse someone else's skill.");
  const limited = await limitAction(`endorse:${auth.ctx.userId}`, ACTION_LIMITS.endorse.max, ACTION_LIMITS.endorse.windowMs);
  if (limited) return limited;
  const { error } = await auth.supabase.from("endorsements").insert({
    profile_skill_id: parsed.data.profileSkillId,
    endorser_id: auth.ctx.userId,
  });
  // Endorsing twice is a no-op: the first endorsement stands and nobody is notified again.
  if (error && isUniqueViolation(error)) return { ok: true };
  if (error) return fail(error.message);
  await auth.supabase.from("skill_verifications").insert({
    profile_skill_id: parsed.data.profileSkillId,
    kind: "community",
    verifier_profile_id: auth.ctx.userId,
    explanation: "Community endorsement.",
  });
  if (skill.data.verification_level === "self_declared") {
    await auth.supabase.rpc("apply_community_endorsement", { skill_row_id: parsed.data.profileSkillId });
  }
  const person = await auth.supabase
    .from("public_profiles")
    .select("handle, occupation_mode")
    .eq("id", skill.data.profile_id)
    .maybeSingle();
  await notify(
    auth.supabase,
    skill.data.profile_id,
    "endorsement",
    "A skill was endorsed",
    undefined,
    person.data?.handle ? personPublicHref(person.data.handle, person.data.occupation_mode) : "/professionals",
  );
  revalidatePath("/people");
  revalidatePath("/professionals");
  revalidatePath("/gig-workers");
  return { ok: true };
}

function onboardingUpdates(parsed: {
  fullName: string;
  headline?: string;
  about?: string;
  city?: string;
  state?: string;
  occupationMode: OccupationMode;
  languages?: string;
  specialisation?: string;
  professionalTitle?: string;
  availabilityStatus?: string;
  step?: number;
  markComplete?: boolean;
}) {
  const updates: Record<string, unknown> = {
    full_name: parsed.fullName,
    occupation_mode: parsed.occupationMode,
  };
  if (parsed.headline) updates.headline = parsed.headline;
  if (parsed.about) updates.about = parsed.about;
  if (parsed.city) updates.city = parsed.city;
  if (parsed.state) updates.state = parsed.state;
  if (parsed.languages !== undefined) {
    updates.languages = parsed.languages.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
  }
  if (parsed.specialisation) updates.specialisation = parsed.specialisation;
  if (parsed.professionalTitle) updates.professional_title = parsed.professionalTitle;
  if (parsed.availabilityStatus) updates.availability_status = parsed.availabilityStatus;
  if (typeof parsed.step === "number") updates.onboarding_step = parsed.step;
  if (parsed.markComplete) updates.onboarding_completed_at = new Date().toISOString();
  return updates;
}

async function persistOnboarding(
  input: unknown,
  markComplete: boolean,
): Promise<ActionResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return fail("Add your name and professional category to continue.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const updates = onboardingUpdates({
    ...parsed.data,
    markComplete: markComplete || parsed.data.markComplete === true,
  });
  if (shouldClaimOnboardingHandle(parsed.data.handle, parsed.data.skipHandle)) {
    const claimed = await claimHandle(auth.supabase, auth.ctx.userId, parsed.data.handle ?? "");
    if (claimed.error || !claimed.handle) return fail(claimed.error ?? "That handle is not available.");
    updates.handle = claimed.handle;
  }
  const { error } = await updateOwnProfile(auth.supabase, auth.ctx.userId, updates);
  if (error) return fail(error.message);
  const nextHandle = typeof updates.handle === "string" ? updates.handle : auth.ctx.profile?.handle;
  revalidateProfile(nextHandle, parsed.data.occupationMode);
  revalidatePath("/onboarding");
  return { ok: true };
}

export async function saveOnboardingProgress(input: unknown): Promise<ActionResult> {
  return persistOnboarding(input, false);
}

export async function completeOnboarding(input: unknown): Promise<ActionResult> {
  return persistOnboarding(input, true);
}

export async function bootstrapOwnProfile(): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (auth.ctx.profile) {
    revalidatePath("/onboarding");
    return { ok: true };
  }
  return fail("Could not create your passport. Try again.");
}

export async function addEvidenceItem(input: unknown): Promise<ActionResult> {
  const parsed = evidenceItemSchema.safeParse(input);
  if (!parsed.success) return fail("Add a short note or photo before saving evidence.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const hasMedia = Boolean(parsed.data.mediaPath);
  const { error } = await auth.supabase.from("evidence_items").insert({
    profile_id: auth.ctx.userId,
    claim_kind: parsed.data.claimKind,
    claim_id: parsed.data.claimId || null,
    media_path: parsed.data.mediaPath || null,
    note: parsed.data.note || null,
    verification_state: hasMedia ? "evidence_backed" : "self_declared",
    is_public: true,
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function removeEvidenceItem(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose an evidence record to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("evidence_items")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function updateProfileHandle(input: unknown): Promise<ActionResult> {
  const parsed = handleSchema.safeParse(typeof input === "string" ? input : (input as { handle?: string })?.handle);
  if (!parsed.success) return fail("Use 3–64 letters, numbers or hyphens for your handle.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const claimed = await claimHandle(auth.supabase, auth.ctx.userId, parsed.data);
  if (claimed.error || !claimed.handle) return fail(claimed.error ?? "That handle is not available.");
  const previous = auth.ctx.profile?.handle;
  const { error } = await updateOwnProfile(auth.supabase, auth.ctx.userId, { handle: claimed.handle });
  if (error) {
    if (isUniqueViolation(error)) return fail("That handle is already in use.");
    return fail(error.message);
  }
  revalidateProfile(previous, auth.ctx.profile?.occupationMode);
  revalidateProfile(claimed.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function removeExperience(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose an experience record to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("professional_experiences")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function removeSkill(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a skill to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("profile_skills")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function removeCertification(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a credential to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("profile_certifications")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function removeProfileService(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a service to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("profile_services")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  revalidatePath("/services");
  return { ok: true };
}

export async function addPortfolioItem(input: unknown): Promise<ActionResult> {
  const parsed = portfolioItemSchema.safeParse(input);
  if (!parsed.success) return fail("Add a work photo before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase.from("work_portfolio_items").insert({
    profile_id: auth.ctx.userId,
    kind: "photo",
    image_url: parsed.data.imageUrl,
    ...workPhotoColumns(parsed.data),
    supervisor_verified: false,
    brand_verified: false,
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function removePortfolioItem(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a work photo to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("work_portfolio_items")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function addSkillFact(input: unknown): Promise<ActionResult> {
  const parsed = skillFactSchema.safeParse(input);
  if (!parsed.success) return fail("Add a skill name before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase.from("skill_passport_facts").insert({
    profile_id: auth.ctx.userId,
    tools_owned: [],
    ...skillFactColumns(parsed.data),
    verified_projects: 0,
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function removeSkillFact(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a site skill to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("skill_passport_facts")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function addEducation(input: unknown): Promise<ActionResult> {
  const parsed = educationSchema.safeParse(input);
  if (!parsed.success) return fail("Add an institution before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase.from("profile_education").insert({
    profile_id: auth.ctx.userId,
    ...educationColumns(parsed.data),
  });
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  revalidatePath("/passport");
  return { ok: true };
}

export async function removeEducation(input: unknown): Promise<ActionResult> {
  const parsed = recordIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose an education record to remove.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("profile_education")
    .delete()
    .eq("id", parsed.data.id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

/* Editing passport entries ------------------------------------------------- */
/*
 * Each edit takes the add window's fields plus the entry id, checked by the add
 * schema. updateOwnEntry writes only the entry's own columns (never a
 * verification column), only on the member's own row, and only while the row
 * still passes the same unverified condition that offers Remove.
 */

/** A rejected edit names the entry when the id is the problem, otherwise the add window's rule. */
function editRejected(issues: readonly { path: readonly PropertyKey[] }[], fieldRule: string): ActionResult {
  return fail(issues.some((issue) => issue.path[0] === "id") ? "Choose an entry to edit, then try again." : fieldRule);
}

/** The signed-in editor, under the same write limit as other passport changes. */
async function entryEditor() {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) {
    return { ok: false as const, result: fail(auth.error ?? "Unavailable") };
  }
  const userId = auth.ctx.userId;
  const limited = await limitAction(`profile-write:${userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return { ok: false as const, result: limited };
  const profile = auth.ctx.profile;
  return {
    ok: true as const,
    supabase: auth.supabase,
    userId,
    revalidate: () => revalidateProfile(profile?.handle, profile?.occupationMode),
  };
}

/** Nothing saved is an error with the reason; a saved edit refreshes every page that shows the entry. */
function entryEdited(saved: EntryWriteResult, revalidate: () => void): ActionResult {
  if (saved.error) return fail(saved.error.message);
  revalidate();
  return { ok: true };
}

export async function updateExperience(input: unknown): Promise<ActionResult> {
  const parsed = experienceEditSchema.safeParse(input);
  if (!parsed.success) return editRejected(parsed.error.issues, "Add a role title before saving.");
  const editor = await entryEditor();
  if (!editor.ok) return editor.result;
  const { id, ...fields } = parsed.data;
  const saved = await updateOwnEntry(editor.supabase, "professional_experiences", editor.userId, id, experienceColumns(fields));
  return entryEdited(saved, editor.revalidate);
}

export async function updateSkill(input: unknown): Promise<ActionResult> {
  const parsed = skillEditSchema.safeParse(input);
  if (!parsed.success) return editRejected(parsed.error.issues, "Add a skill name before saving.");
  const editor = await entryEditor();
  if (!editor.ok) return editor.result;
  const { id, ...fields } = parsed.data;
  // A renamed skill points at the catalogue skill of the new name, exactly as adding it would.
  const skill = await catalogueSkillId(editor.supabase, fields.name);
  if (skill.error !== null) return fail(skill.error);
  const saved = await updateOwnEntry(editor.supabase, "profile_skills", editor.userId, id, skillColumns(fields, skill.id));
  if (saved.error && isUniqueViolation(saved.error)) return fail("You already listed that skill.");
  return entryEdited(saved, editor.revalidate);
}

export async function updateProfileService(input: unknown): Promise<ActionResult> {
  const parsed = profileServiceEditSchema.safeParse(input);
  if (!parsed.success) return editRejected(parsed.error.issues, "Add a service name before saving.");
  const editor = await entryEditor();
  if (!editor.ok) return editor.result;
  const { id, ...fields } = parsed.data;
  const saved = await updateOwnEntry(editor.supabase, "profile_services", editor.userId, id, serviceColumns(fields));
  return entryEdited(saved, () => {
    editor.revalidate();
    revalidatePath("/services");
  });
}

export async function updateCertification(input: unknown): Promise<ActionResult> {
  const parsed = certificationEditSchema.safeParse(input);
  if (!parsed.success) return editRejected(parsed.error.issues, "Add a credential name before saving.");
  const editor = await entryEditor();
  if (!editor.ok) return editor.result;
  const { id, ...fields } = parsed.data;
  const saved = await updateOwnEntry(editor.supabase, "profile_certifications", editor.userId, id, certificationColumns(fields));
  return entryEdited(saved, editor.revalidate);
}

export async function updateEducation(input: unknown): Promise<ActionResult> {
  const parsed = educationEditSchema.safeParse(input);
  if (!parsed.success) return editRejected(parsed.error.issues, "Add an institution before saving.");
  const editor = await entryEditor();
  if (!editor.ok) return editor.result;
  const { id, ...fields } = parsed.data;
  const saved = await updateOwnEntry(editor.supabase, "profile_education", editor.userId, id, educationColumns(fields));
  return entryEdited(saved, editor.revalidate);
}

export async function updateSkillFact(input: unknown): Promise<ActionResult> {
  const parsed = skillFactEditSchema.safeParse(input);
  if (!parsed.success) return editRejected(parsed.error.issues, "Add a skill name before saving.");
  const editor = await entryEditor();
  if (!editor.ok) return editor.result;
  const { id, ...fields } = parsed.data;
  const saved = await updateOwnEntry(editor.supabase, "skill_passport_facts", editor.userId, id, skillFactColumns(fields));
  return entryEdited(saved, editor.revalidate);
}

export async function updatePortfolioItem(input: unknown): Promise<ActionResult> {
  const parsed = portfolioItemEditSchema.safeParse(input);
  if (!parsed.success) return editRejected(parsed.error.issues, "Check the caption, type of work and location, then try again.");
  const editor = await entryEditor();
  if (!editor.ok) return editor.result;
  const { id, ...fields } = parsed.data;
  const saved = await updateOwnEntry(editor.supabase, "work_portfolio_items", editor.userId, id, workPhotoColumns(fields));
  return entryEdited(saved, editor.revalidate);
}

export async function updatePrivacy(input: unknown): Promise<ActionResult> {
  const parsed = privacySchema.safeParse(input);
  if (!parsed.success) return fail("Choose valid visibility settings.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const { error } = await updateOwnProfile(auth.supabase, auth.ctx.userId, {
    about_visible_to: parsed.data.aboutVisibleTo,
    location_visible_to: parsed.data.locationVisibleTo,
    email_visible_to: parsed.data.emailVisibleTo,
    availability_visible_to: parsed.data.availabilityVisibleTo,
    connections_visible_to: parsed.data.connectionsVisibleTo,
    activity_visible_to: parsed.data.activityVisibleTo,
    projects_visible_to: parsed.data.projectsVisibleTo,
    experience_visible_to: parsed.data.experienceVisibleTo,
  });
  if (error) return fail(error.message);
  revalidatePath("/settings");
  revalidateProfile(auth.ctx.profile?.handle, auth.ctx.profile?.occupationMode);
  return { ok: true };
}

export async function updateNotificationPrefs(input: unknown): Promise<ActionResult> {
  const parsed = notificationPrefsSchema.safeParse(input);
  if (!parsed.success) return fail("Save notification preferences, then try again.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const { error } = await updateOwnProfile(auth.supabase, auth.ctx.userId, {
    notify_connections: parsed.data.notifyConnections,
    notify_messages: parsed.data.notifyMessages,
    notify_applications: parsed.data.notifyApplications,
    notify_social: parsed.data.notifySocial,
    notify_organisation: parsed.data.notifyOrganisation,
  });
  if (error) return fail(error.message);
  revalidatePath("/settings");
  return { ok: true };
}

export async function skipRemainingOnboarding(): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const latest = await auth.supabase.from("profiles").select("full_name").eq("id", auth.ctx.userId).maybeSingle();
  const name = latest.data?.full_name?.trim() || auth.ctx.profile?.fullName?.trim();
  if (!name || name === "New professional") return fail("Add your name before leaving onboarding.");
  const { error } = await updateOwnProfile(auth.supabase, auth.ctx.userId, {
    onboarding_completed_at: new Date().toISOString(),
    onboarding_step: ONBOARDING_STEPS.length - 1,
  });
  if (error) return fail(error.message);
  revalidatePath("/onboarding");
  revalidatePath("/feed");
  return { ok: true };
}
