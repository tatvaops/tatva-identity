"use server";

import { revalidatePath } from "next/cache";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { recommendationRequestSchema, recommendationSchema } from "@/lib/domain/workspace-schemas";
import { notify, limitAction } from "@/lib/actions/notify";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { normalizeHandle } from "@/lib/domain/onboarding";
import { firstPartyAnalyticsEnabled } from "@/lib/config";
import { ACTION_LIMITS, firstNotificationInWindow, isUniqueViolation } from "@/lib/actions/action-guards";
import { isUuid } from "@/lib/domain/messaging-rules";

const SAVED_KINDS = new Set(["job", "gig", "organisation", "profile", "project"]);

export async function recordProfileViewAction(viewedProfileId: string): Promise<ActionResult> {
  if (!firstPartyAnalyticsEnabled()) return { ok: true };
  if (!isUuid(viewedProfileId)) return { ok: true };
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return { ok: true };
  if (auth.ctx.userId === viewedProfileId) return { ok: true };
  const limited = await limitAction(`view:${auth.ctx.userId}`, 60, 60_000);
  if (limited) return { ok: true };
  const { error } = await auth.supabase.from("profile_views").insert({
    viewed_profile_id: viewedProfileId,
    viewer_profile_id: auth.ctx.userId,
  });
  // One view per viewer per day is counted (profile_views_daily_unique); a repeat is not an error.
  if (error && !isUniqueViolation(error)) return fail(error.message);
  return { ok: true };
}

export async function toggleSavedItem(entityKind: string, entityId: string, saved: boolean): Promise<ActionResult> {
  if (!SAVED_KINDS.has(entityKind) || !isUuid(entityId)) return fail("That item is no longer available.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`save:${auth.ctx.userId}`, ACTION_LIMITS.save.max, ACTION_LIMITS.save.windowMs);
  if (limited) return limited;
  if (saved) {
    const { error } = await auth.supabase
      .from("saved_items")
      .delete()
      .eq("profile_id", auth.ctx.userId)
      .eq("entity_kind", entityKind)
      .eq("entity_id", entityId);
    if (error) return fail(error.message);
  } else {
    const { error } = await auth.supabase.from("saved_items").insert({
      profile_id: auth.ctx.userId,
      entity_kind: entityKind,
      entity_id: entityId,
    });
    // Saved already (double click, second tab): the toggle has its intended effect.
    if (error && !isUniqueViolation(error)) return fail(error.message);
  }
  revalidatePath("/saved");
  revalidatePath("/jobs");
  revalidatePath("/gigs");
  revalidatePath("/service-brands");
  revalidatePath("/product-brands");
  revalidatePath("/professionals");
  revalidatePath("/gig-workers");
  revalidatePath("/projects");
  return { ok: true };
}

export async function writeRecommendation(input: unknown): Promise<ActionResult> {
  const parsed = recommendationSchema.safeParse(input);
  if (!parsed.success) return fail("Write a short recommendation before saving.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (parsed.data.toProfileId === auth.ctx.userId) return fail("You cannot recommend yourself.");
  const limited = await limitAction(`recommend:${auth.ctx.userId}`, ACTION_LIMITS.recommend.max, ACTION_LIMITS.recommend.windowMs);
  if (limited) return limited;
  // One recommendation per author and person; a second one would read as two voices.
  const previous = await auth.supabase
    .from("recommendations")
    .select("id")
    .eq("from_profile_id", auth.ctx.userId)
    .eq("to_profile_id", parsed.data.toProfileId)
    .limit(1);
  if (previous.error) return fail(previous.error.message);
  if ((previous.data ?? []).length > 0) return fail("You already recommended this person.");
  const { error } = await auth.supabase.from("recommendations").insert({
    from_profile_id: auth.ctx.userId,
    to_profile_id: parsed.data.toProfileId,
    relationship: parsed.data.relationship || null,
    body: parsed.data.body,
  });
  // social_recommendations_pair_unique: one recommendation per author and person.
  if (error && isUniqueViolation(error)) return fail("You already recommended this person.");
  if (error) return fail(error.message);
  // Writing the recommendation answers any open request from that person.
  await auth.supabase
    .from("recommendation_requests")
    .update({ status: "fulfilled" })
    .eq("from_profile_id", parsed.data.toProfileId)
    .eq("to_profile_id", auth.ctx.userId)
    .eq("status", "pending");
  revalidatePath("/passport");
  const person = await auth.supabase
    .from("public_profiles")
    .select("handle, occupation_mode")
    .eq("id", parsed.data.toProfileId)
    .maybeSingle();
  const href = person.data
    ? personPublicHref(person.data.handle, person.data.occupation_mode)
    : "/passport";
  await notify(auth.supabase, parsed.data.toProfileId, "recommendation", "New recommendation", undefined, href);
  revalidatePath("/people");
  revalidatePath("/professionals");
  revalidatePath("/gig-workers");
  revalidatePath("/passport");
  return { ok: true };
}

export async function requestRecommendation(input: unknown): Promise<ActionResult> {
  const parsed = recommendationRequestSchema.safeParse(input);
  if (!parsed.success) return fail("Choose who you are asking.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (parsed.data.toProfileId === auth.ctx.userId) return fail("Ask someone else to recommend you.");
  const limited = await limitAction(
    `recommend-request:${auth.ctx.userId}`,
    ACTION_LIMITS.recommendRequest.max,
    ACTION_LIMITS.recommendRequest.windowMs,
  );
  if (limited) return limited;
  const { error } = await auth.supabase.from("recommendation_requests").insert({
    from_profile_id: auth.ctx.userId,
    to_profile_id: parsed.data.toProfileId,
  });
  // A request is already open (recommendation_requests_one_pending): asking again changes nothing.
  if (error && isUniqueViolation(error)) return { ok: true };
  if (error) return fail(error.message);
  const href = auth.ctx.profile
    ? personPublicHref(auth.ctx.profile.handle, auth.ctx.profile.occupationMode)
    : "/passport";
  if (!(await firstNotificationInWindow("recommendation-request", auth.ctx.userId, parsed.data.toProfileId))) {
    revalidatePath("/passport");
    return { ok: true };
  }
  await notify(
    auth.supabase,
    parsed.data.toProfileId,
    "recommendation_request",
    "Recommendation requested",
    `${auth.ctx.profile?.fullName ?? "Someone"} asked you to write a recommendation.`,
    href,
  );
  revalidatePath("/people");
  revalidatePath("/passport");
  return { ok: true };
}

export async function requestRecommendationByHandle(handle: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const normalized = normalizeHandle(handle);
  if (normalized.length < 2) return fail("Enter a public handle.");
  const person = await auth.supabase.from("public_profiles").select("id").eq("handle", normalized).maybeSingle();
  if (!person.data) return fail("No professional uses that handle.");
  return requestRecommendation({ toProfileId: person.data.id });
}

export async function recordOrganisationView(organisationId: string): Promise<ActionResult> {
  if (!firstPartyAnalyticsEnabled()) return { ok: true };
  if (!isUuid(organisationId)) return { ok: true };
  const auth = await requireUser();
  if (!auth.supabase) return { ok: true };
  if (auth.ctx.userId) {
    const limited = await limitAction(`org-view:${auth.ctx.userId}`, ACTION_LIMITS.view.max, ACTION_LIMITS.view.windowMs);
    if (limited) return { ok: true };
  }
  await auth.supabase.from("organisation_views").insert({
    organisation_id: organisationId,
    viewer_profile_id: auth.ctx.userId,
  });
  return { ok: true };
}

export async function markNotificationRead(id: string): Promise<ActionResult> {
  if (!isUuid(id)) return fail("That notification is no longer available.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidatePath("/notifications");
  return { ok: true };
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { error } = await auth.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("profile_id", auth.ctx.userId)
    .is("read_at", null);
  if (error) return fail(error.message);
  revalidatePath("/notifications");
  return { ok: true };
}

export async function recordProjectView(projectId: string): Promise<ActionResult> {
  if (!firstPartyAnalyticsEnabled()) return { ok: true };
  if (!isUuid(projectId)) return { ok: true };
  const auth = await requireUser();
  if (!auth.supabase) return { ok: true };
  if (auth.ctx.userId) {
    const limited = await limitAction(`project-view:${auth.ctx.userId}`, 60, 60_000);
    if (limited) return { ok: true };
  }
  await auth.supabase.from("project_views").insert({
    project_id: projectId,
    viewer_profile_id: auth.ctx.userId,
  });
  return { ok: true };
}


/** Decline a recommendation request you received. The asker is not notified. */
export async function dismissRecommendationRequest(requestId: string): Promise<ActionResult> {
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) return fail("That request is no longer available.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const { data, error } = await auth.supabase
    .from("recommendation_requests")
    .update({ status: "declined" })
    .eq("id", requestId)
    .eq("to_profile_id", auth.ctx.userId)
    .eq("status", "pending")
    .select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail("That request is no longer open.");
  revalidatePath("/passport");
  return { ok: true };
}
