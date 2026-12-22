"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ACTION_LIMITS } from "@/lib/actions/action-guards";
import { limitAction, trackEvent } from "@/lib/actions/notify";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { getProfilesByIds } from "@/lib/data/network";
import { hashConfirmationToken, newConfirmationToken, workConfirmationsLive } from "@/lib/data/work-confirmations";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import {
  answerRefusalMessage,
  answerRpcArgs,
  askErrorMessage,
  confirmationAnswerSchema,
  confirmationAskSchema,
  confirmationIdSchema,
  confirmationPath,
  confirmationShownSchema,
  type ConfirmationItemKind,
} from "@/lib/domain/work-confirmation";
import { publicActionError } from "@/lib/public-error";

/**
 * Work confirmations by link. Every write goes through the member's own
 * Supabase client: row level security and the guard trigger decide what is
 * allowed, and answer_work_confirmation is the only way to answer a link.
 */

const NOT_AVAILABLE = "Work confirmations are not available yet.";
const PASSPORT = "/passport";

export type ConfirmationLinkResult = { ok: true; path: string } | { ok: false; error: string };

export type ConfirmationAnswerResult =
  | { ok: true; status: "confirmed" | "declined"; requesterName: string; passportHref: string | null }
  | { ok: false; error: string; reason?: string };

type ConfirmationItemRef = { kind: ConfirmationItemKind; id: string };

function linkFailure(message: string): ConfirmationLinkResult {
  return { ok: false, error: publicActionError(message) };
}

function itemFromRow(row: { experience_id: string | null; portfolio_item_id: string | null }): ConfirmationItemRef | null {
  if (row.experience_id) return { kind: "experience", id: row.experience_id };
  if (row.portfolio_item_id) return { kind: "photo", id: row.portfolio_item_id };
  return null;
}

/** Revalidates the member's own page and the person's public pages. */
async function revalidatePerson(profileId: string | null | undefined) {
  revalidatePath(PASSPORT);
  if (!profileId) return;
  const [person] = await getProfilesByIds([profileId]);
  if (!person) return;
  revalidatePath(`/passport/${person.handle}`);
  revalidatePath(personPublicHref(person.handle, person.occupationMode));
}

async function askLimited(userId: string): Promise<string | null> {
  const limited = await limitAction(`confirm-ask:${userId}`, ACTION_LIMITS.confirmAsk.max, ACTION_LIMITS.confirmAsk.windowMs);
  return limited && !limited.ok ? limited.error : null;
}

async function insertLink(
  supabase: SupabaseClient,
  requesterId: string,
  item: ConfirmationItemRef,
  sentTo: string | null,
): Promise<ConfirmationLinkResult> {
  const token = newConfirmationToken();
  const { error } = await supabase.from("work_confirmations").insert({
    requester_id: requesterId,
    experience_id: item.kind === "experience" ? item.id : null,
    portfolio_item_id: item.kind === "photo" ? item.id : null,
    token_hash: hashConfirmationToken(token),
    sent_to_label: sentTo,
  });
  if (error) return linkFailure(askErrorMessage(error.message));
  return { ok: true, path: confirmationPath(token) };
}

/** Makes a link for one of the member's own roles or photos. The token is returned once and never stored. */
export async function createConfirmationLink(input: unknown): Promise<ConfirmationLinkResult> {
  if (!(await workConfirmationsLive())) return linkFailure(NOT_AVAILABLE);
  const parsed = confirmationAskSchema.safeParse(input);
  if (!parsed.success) return linkFailure("Choose a role or photo, and keep the name to 80 characters.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return linkFailure(auth.error ?? "Sign in to continue.");
  const limited = await askLimited(auth.ctx.userId);
  if (limited) return linkFailure(limited);

  const item: ConfirmationItemRef = { kind: parsed.data.itemKind, id: parsed.data.itemId };
  const result = await insertLink(auth.supabase, auth.ctx.userId, item, parsed.data.sentTo?.trim() || null);
  if (!result.ok) return result;
  await trackEvent(auth.supabase, "work_confirmation_link_created", item.kind === "experience" ? "experience" : "work_photo", item.id);
  revalidatePath(PASSPORT);
  return result;
}

/**
 * A new link for a request nobody has answered. The old link stops working:
 * the database never kept it, so it cannot be shown again.
 */
export async function renewConfirmationLink(input: unknown): Promise<ConfirmationLinkResult> {
  if (!(await workConfirmationsLive())) return linkFailure(NOT_AVAILABLE);
  const parsed = confirmationIdSchema.safeParse(input);
  if (!parsed.success) return linkFailure("Choose a link to renew.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return linkFailure(auth.error ?? "Sign in to continue.");
  const limited = await askLimited(auth.ctx.userId);
  if (limited) return linkFailure(limited);

  const existing = await auth.supabase
    .from("work_confirmations")
    .select("id, experience_id, portfolio_item_id, status, sent_to_label")
    .eq("id", parsed.data.id)
    .eq("requester_id", auth.ctx.userId)
    .maybeSingle();
  const row = existing.data as {
    id: string;
    experience_id: string | null;
    portfolio_item_id: string | null;
    status: string;
    sent_to_label: string | null;
  } | null;
  if (existing.error || !row) return linkFailure("That link is no longer there.");
  if (row.status !== "pending") return linkFailure("Only a link nobody has answered can be renewed.");
  const item = itemFromRow(row);
  if (!item) return linkFailure("That link is no longer there.");

  // Withdraw first, so the open-link caps count the new link in its place.
  const removed = await auth.supabase
    .from("work_confirmations")
    .delete({ count: "exact" })
    .eq("id", row.id)
    .eq("requester_id", auth.ctx.userId)
    .eq("status", "pending");
  if (removed.error || removed.count !== 1) return linkFailure("Couldn't renew that link. Try again.");
  const result = await insertLink(auth.supabase, auth.ctx.userId, item, row.sent_to_label);
  revalidatePath(PASSPORT);
  return result;
}

/** The asker withdraws a link, or removes an answer from their passport for good. */
export async function withdrawConfirmationRequest(input: unknown): Promise<ActionResult> {
  if (!(await workConfirmationsLive())) return fail(NOT_AVAILABLE);
  const parsed = confirmationIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a link to withdraw.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Sign in to continue.");
  const { error, count } = await auth.supabase
    .from("work_confirmations")
    .delete({ count: "exact" })
    .eq("id", parsed.data.id)
    .eq("requester_id", auth.ctx.userId);
  if (error) return fail("Couldn't withdraw that. Try again.");
  if (count === 0) return fail("That link is no longer there.");
  await revalidatePerson(auth.ctx.userId);
  return { ok: true, id: parsed.data.id };
}

/** Shows or hides a confirmation on the asker's pages. Nothing else about it can change. */
export async function setConfirmationShown(input: unknown): Promise<ActionResult> {
  if (!(await workConfirmationsLive())) return fail(NOT_AVAILABLE);
  const parsed = confirmationShownSchema.safeParse(input);
  if (!parsed.success) return fail("Choose a confirmation.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Sign in to continue.");
  const limited = await limitAction(`profile-write:${auth.ctx.userId}`, ACTION_LIMITS.profileWrite.max, ACTION_LIMITS.profileWrite.windowMs);
  if (limited) return limited;
  const { error, count } = await auth.supabase
    .from("work_confirmations")
    .update({ shown: parsed.data.shown }, { count: "exact" })
    .eq("id", parsed.data.id)
    .eq("requester_id", auth.ctx.userId)
    .eq("status", "confirmed");
  if (error) {
    // The guard refuses to show again a confirmation hidden by a block; the block itself stays private.
    return fail(error.message.includes("work_confirmation_blocked") ? "You cannot show this confirmation." : "Couldn't save that. Try again.");
  }
  if (count === 0) return fail("That confirmation is no longer there.");
  await revalidatePerson(auth.ctx.userId);
  return { ok: true, id: parsed.data.id };
}

/** Confirms or declines a link. The database checks the link, the person and every cap. */
export async function answerConfirmation(input: unknown): Promise<ConfirmationAnswerResult> {
  if (!(await workConfirmationsLive())) return { ok: false, error: NOT_AVAILABLE };
  const parsed = confirmationAnswerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: answerRefusalMessage("invalid"), reason: "invalid" };
  const auth = await requireUser();
  if (!auth.ctx.userId) return { ok: false, error: answerRefusalMessage("signed_out"), reason: "signed_out" };
  if (auth.error || !auth.supabase) return { ok: false, error: publicActionError(auth.error) };
  const limited = await limitAction(
    `confirm-answer:${auth.ctx.userId}`,
    ACTION_LIMITS.confirmAnswer.max,
    ACTION_LIMITS.confirmAnswer.windowMs,
  );
  if (limited && !limited.ok) return { ok: false, error: limited.error };

  const { data, error } = await auth.supabase.rpc(
    "answer_work_confirmation",
    answerRpcArgs(parsed.data, hashConfirmationToken(parsed.data.token)),
  );
  if (error || !data || typeof data !== "object") return { ok: false, error: answerRefusalMessage(null) };
  const result = data as {
    ok?: boolean;
    reason?: string;
    status?: string;
    kind?: string;
    requester_handle?: string;
    requester_name?: string;
    occupation_mode?: string | null;
  };
  if (!result.ok) return { ok: false, error: answerRefusalMessage(result.reason), reason: result.reason };

  const status = result.status === "confirmed" ? "confirmed" : "declined";
  await trackEvent(auth.supabase, "work_confirmation_answered", result.kind === "photo" ? "work_photo" : "experience");
  const passportHref = result.requester_handle ? personPublicHref(result.requester_handle, result.occupation_mode) : null;
  revalidatePath(PASSPORT);
  if (result.requester_handle && passportHref) {
    revalidatePath(`/passport/${result.requester_handle}`);
    revalidatePath(passportHref);
  }
  return { ok: true, status, requesterName: result.requester_name?.trim() || "this person", passportHref };
}

/** The person who answered takes their answer back. */
export async function withdrawGivenConfirmation(input: unknown): Promise<ActionResult> {
  if (!(await workConfirmationsLive())) return fail(NOT_AVAILABLE);
  const parsed = confirmationIdSchema.safeParse(input);
  if (!parsed.success) return fail("Choose an answer to withdraw.");
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Sign in to continue.");
  const existing = await auth.supabase
    .from("work_confirmations")
    .select("requester_id")
    .eq("id", parsed.data.id)
    .eq("confirmer_id", auth.ctx.userId)
    .maybeSingle();
  const requesterId = (existing.data as { requester_id: string } | null)?.requester_id ?? null;
  if (existing.error || !requesterId) return fail("That answer is no longer there.");
  const { error, count } = await auth.supabase
    .from("work_confirmations")
    .delete({ count: "exact" })
    .eq("id", parsed.data.id)
    .eq("confirmer_id", auth.ctx.userId);
  if (error) return fail("Couldn't withdraw that. Try again.");
  if (count === 0) return fail("That answer is no longer there.");
  await revalidatePerson(requesterId);
  return { ok: true, id: parsed.data.id };
}
