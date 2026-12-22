"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { ACTION_LIMITS } from "@/lib/actions/action-guards";
import { limitAction, notify, trackEvent } from "@/lib/actions/notify";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { clientIp } from "@/lib/auth/rate-limit";
import { crewInvitesAvailable } from "@/lib/data/crew";
import {
  CREW_INVALID_LINK,
  CREW_UNAVAILABLE_MESSAGE,
  crewAcceptSchema,
  crewConfirmNotification,
  crewConfirmSchema,
  crewInviteSchema,
  crewJoinNotification,
  crewRefusalMessage,
  startMonthDate,
} from "@/lib/domain/crew-invites";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";

/**
 * Crew invites: make and turn off join links, join with one, and confirm a
 * role. The crew_* database functions are the security boundary (who may do
 * what, the caps, the audit log); these actions validate early, rate-limit,
 * explain refusals in plain words, notify, and refresh the pages involved.
 */

type Supabase = NonNullable<Awaited<ReturnType<typeof requireUser>>["supabase"]>;
type Failure = { ok: false; error: string };

export type CrewInviteResult = { ok: true; token: string; expiresAt: string; maxUses: number } | Failure;
export type CrewJoinResult =
  | { ok: true; status: "joined" | "already_member"; slug: string; organisationName: string; canConfirm: boolean }
  | Failure;

function failure(message: string): Failure {
  return fail(message) as Failure;
}

function isFunctionMissing(error: { code?: string | null } | null | undefined) {
  return error?.code === "PGRST202" || error?.code === "42883";
}

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] as T | undefined) ?? null;
  return (data as T | null) ?? null;
}

function firstIssue(error: z.ZodError, fallback: string) {
  return error.issues[0]?.message ?? fallback;
}

function revalidateTeam(slug: string | null | undefined) {
  if (slug) {
    revalidatePath(`/companies/${slug}`, "layout");
    revalidatePath(`/companies/${slug}/team`);
  } else {
    revalidatePath("/companies/[slug]", "layout");
  }
}

/** The member's own pages, wherever their passport lives. */
async function revalidateMember(supabase: Supabase, profileId: string | null | undefined) {
  revalidatePath("/passport");
  revalidatePath("/settings");
  revalidatePath("/network");
  if (!profileId) return;
  const { data } = await supabase.from("public_profiles").select("handle, occupation_mode").eq("id", profileId).maybeSingle();
  const handle = (data as { handle?: string | null } | null)?.handle;
  if (!handle) return;
  revalidatePath(`/passport/${handle}`);
  revalidatePath(personPublicHref(handle, (data as { occupation_mode?: string | null }).occupation_mode));
}

async function organisationCanConfirm(supabase: Supabase, organisationId: string | null | undefined) {
  if (!organisationId) return false;
  const { data } = await supabase.from("organisations").select("gst_verified, kyc_verified").eq("id", organisationId).maybeSingle();
  const row = data as { gst_verified?: boolean | null; kyc_verified?: boolean | null } | null;
  return Boolean(row?.gst_verified || row?.kyc_verified);
}

type CreateRow = { status: string; invite_id: string | null; token: string | null; expires_at: string | null };

/** Make a join link. The token comes back once; only its SHA-256 is stored. */
export async function createCrewInvite(input: unknown): Promise<CrewInviteResult> {
  const parsed = crewInviteSchema.safeParse(input);
  if (!parsed.success) return failure(firstIssue(parsed.error, "Check the invite details and try again."));
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return failure(auth.error ?? "Unavailable");
  if (!(await crewInvitesAvailable())) return failure(CREW_UNAVAILABLE_MESSAGE);
  const limited = await limitAction(`crew-invite:${auth.ctx.userId}`, ACTION_LIMITS.crewInvite.max, ACTION_LIMITS.crewInvite.windowMs);
  if (limited) return limited as Failure;

  const invite = parsed.data;
  const { data, error } = await auth.supabase.rpc("crew_invite_create", {
    p_organisation_id: invite.organisationId,
    p_role_title: invite.roleTitle,
    p_member_kind: invite.memberKind,
    p_label: invite.label,
    p_max_uses: invite.maxUses,
    p_valid_days: invite.validDays,
  });
  if (error) return failure(isFunctionMissing(error) ? CREW_UNAVAILABLE_MESSAGE : error.message);
  const row = firstRow<CreateRow>(data);
  if (!row || row.status !== "ok" || !row.token || !row.expires_at) return failure(crewRefusalMessage(row?.status, "invite"));

  await trackEvent(auth.supabase, "crew_invite_created", "organisation", invite.organisationId);
  revalidatePath("/companies/[slug]/team", "page");
  return { ok: true, token: row.token, expiresAt: row.expires_at, maxUses: invite.maxUses };
}

/** Turn a link off. It stops working at once; people who already joined stay. */
export async function revokeCrewInvite(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ inviteId: z.string().uuid() }).safeParse(input);
  if (!parsed.success) return fail("Choose an invite link.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!(await crewInvitesAvailable())) return fail(CREW_UNAVAILABLE_MESSAGE);
  const limited = await limitAction(`crew-revoke:${auth.ctx.userId}`, ACTION_LIMITS.crewRevoke.max, ACTION_LIMITS.crewRevoke.windowMs);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc("crew_invite_revoke", { p_invite_id: parsed.data.inviteId });
  if (error) return fail(isFunctionMissing(error) ? CREW_UNAVAILABLE_MESSAGE : error.message);
  const status = typeof data === "string" ? data : null;
  if (status !== "revoked" && status !== "unchanged") return fail(crewRefusalMessage(status, "revoke"));
  revalidatePath("/companies/[slug]/team", "page");
  return { ok: true };
}

type AcceptRow = {
  status: string;
  organisation_id: string | null;
  slug: string | null;
  org_name: string | null;
  role_title: string | null;
  membership_id: string | null;
  experience_id: string | null;
  notify_profile_id: string | null;
};

/**
 * Join a team with a link. Gives plain member access (a pending invitation
 * from the same organisation is accepted instead and keeps its access), adds
 * the role to the passport as self declared, and tells the link's creator.
 * Already being on the team counts as success, so a double tap is harmless.
 */
export async function acceptCrewInvite(input: unknown): Promise<CrewJoinResult> {
  const parsed = crewAcceptSchema.safeParse(input);
  if (!parsed.success) return failure(firstIssue(parsed.error, CREW_INVALID_LINK));
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return failure(auth.error ?? "Unavailable");
  if (!(await crewInvitesAvailable())) return failure(CREW_UNAVAILABLE_MESSAGE);
  const limited =
    (await limitAction(`crew-join:${auth.ctx.userId}`, ACTION_LIMITS.crewJoin.max, ACTION_LIMITS.crewJoin.windowMs)) ??
    (await limitAction(`crew-join-ip:${clientIp(await headers())}`, ACTION_LIMITS.crewJoinIp.max, ACTION_LIMITS.crewJoinIp.windowMs));
  if (limited) return limited as Failure;

  const { data, error } = await auth.supabase.rpc("crew_invite_accept", {
    p_token: parsed.data.token,
    p_start_month: startMonthDate(parsed.data.startMonth),
    p_show_on_page: parsed.data.showOnPage,
    p_make_current: parsed.data.makeCurrent,
  });
  if (error) return failure(isFunctionMissing(error) ? CREW_UNAVAILABLE_MESSAGE : error.message);
  const row = firstRow<AcceptRow>(data);
  if (!row) return failure(crewRefusalMessage(null, "join"));
  if ((row.status !== "joined" && row.status !== "already_member") || !row.slug || !row.org_name) {
    return failure(crewRefusalMessage(row.status, "join", row.org_name));
  }

  const canConfirm = await organisationCanConfirm(auth.supabase, row.organisation_id);
  if (row.status === "joined") {
    const name = auth.ctx.profile?.fullName;
    const note = crewJoinNotification({
      memberName: isNamedProfile(name) ? (name as string) : "Someone",
      organisationName: row.org_name,
      canConfirm,
    });
    await notify(auth.supabase, row.notify_profile_id, "organisation", note.title, note.body, `/companies/${row.slug}/team#waiting`);
    await trackEvent(auth.supabase, "crew_joined", "organisation", row.organisation_id ?? undefined);
    revalidateTeam(row.slug);
    await revalidateMember(auth.supabase, auth.ctx.userId);
  }
  return { ok: true, status: row.status, slug: row.slug, organisationName: row.org_name, canConfirm };
}

type ConfirmRow = {
  status: string;
  profile_id: string | null;
  organisation_id: string | null;
  slug: string | null;
  org_name: string | null;
  title: string | null;
};

/**
 * Confirm a team member's role at this organisation (or withdraw the
 * confirmation). Only for owners and admins of a business with a GST or KYC
 * check; never one's own role; exactly the title and start date shown.
 */
export async function confirmCrewRole(input: unknown): Promise<ActionResult> {
  const parsed = crewConfirmSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a role to confirm.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!(await crewInvitesAvailable())) return fail(CREW_UNAVAILABLE_MESSAGE);
  const limited = await limitAction(`crew-confirm:${auth.ctx.userId}`, ACTION_LIMITS.crewConfirm.max, ACTION_LIMITS.crewConfirm.windowMs);
  if (limited) return limited;

  const { data, error } = await auth.supabase.rpc("crew_confirm_role", {
    p_experience_id: parsed.data.experienceId,
    p_confirm: parsed.data.confirm,
    p_expected_title: parsed.data.expectedTitle ?? null,
    p_expected_start: parsed.data.expectedStart ?? null,
  });
  if (error) return fail(isFunctionMissing(error) ? CREW_UNAVAILABLE_MESSAGE : error.message);
  const row = firstRow<ConfirmRow>(data);
  if (!row) return fail(crewRefusalMessage(null, "confirm"));
  if (row.status === "unchanged") return { ok: true };
  if (row.status !== "confirmed" && row.status !== "withdrawn") return fail(crewRefusalMessage(row.status, "confirm", row.org_name));

  if (row.org_name && row.title) {
    const note = crewConfirmNotification({
      organisationName: row.org_name,
      roleTitle: row.title,
      confirmed: row.status === "confirmed",
    });
    await notify(auth.supabase, row.profile_id, "organisation", note.title, note.body, "/passport");
  }
  await trackEvent(auth.supabase, row.status === "confirmed" ? "crew_role_confirmed" : "crew_role_withdrawn", "organisation", row.organisation_id ?? undefined);
  revalidateTeam(row.slug);
  await revalidateMember(auth.supabase, row.profile_id);
  return { ok: true };
}
