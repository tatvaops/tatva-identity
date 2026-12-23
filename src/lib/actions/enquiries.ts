"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notify, trackEvent } from "@/lib/actions/notify";
import { createLinkedPeerConversation, findOrgThread, isOnOrganisationTeam, resolveOrgRecipient } from "@/lib/actions/org-recipient";
import { requireUser } from "@/lib/actions/shared";
import { rateLimit } from "@/lib/auth/rate-limit";
import { enquiriesEnabled, enquiriesReady } from "@/lib/data/enquiries";
import { isUuidSyntax } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import {
  DEMO_REQUESTS_NOTE,
  ENQUIRIES_PATH,
  ENQUIRY_LIMITS,
  enquiryNeedLine,
  enquiryNotificationTitle,
  enquirySummary,
  formatEnquiryMessage,
  noRecipientMessage,
  parseEnquiryInput,
  REQUEST_FAILED,
  REQUESTS_BLOCKED,
  REQUESTS_DAILY_LIMITED,
  REQUESTS_RATE_LIMITED,
  REQUESTS_TARGET_LIMITED,
} from "@/lib/domain/enquiry";
import { REQUEST_CLOSED_TITLE } from "@/lib/domain/notification-inbox";
import { errorFields, logEvent } from "@/lib/observability/log";

/**
 * Callback, site-visit and details requests. Every write goes through the
 * member's own Supabase client, so row level security and the database
 * functions decide: create_enquiry checks the target, the recipient, the
 * conversation and blocks again, and the guard trigger lets a member only
 * close a request. No service role anywhere.
 *
 * A request is the first message of a thread, recorded with a status (New,
 * Replied, Closed). Requests stay off until the switch is on and
 * supabase/migrations/20261223100000_enquiries.sql is applied
 * (enquiriesEnabled and enquiriesReady check both).
 */

export type EnquirySendResult =
  | { ok: true; conversationId: string; existing: boolean }
  | { ok: false; error: string };

export type EnquiryCloseResult = { ok: true } | { ok: false; error: string };

/**
 * Each limit is checked in turn. Returns the index of the first one used up, or -1 when all allow it,
 * so the refusal can say honestly when to try again (minutes for the burst limit, tomorrow for the daily ones).
 */
async function firstLimitHit(keys: Array<[string, { max: number; windowMs: number }]>): Promise<number> {
  for (const [index, [key, limit]] of keys.entries()) {
    const result = await rateLimit({ key, max: limit.max, windowMs: limit.windowMs });
    if (!result.ok) return index;
  }
  return -1;
}

type Recipient = { id: string; organisationName: string | null; displayName: string };

/** Who an organisation's request goes to, or why it cannot be sent. */
async function organisationRecipient(
  supabase: SupabaseClient,
  userId: string,
  organisationId: string,
): Promise<{ ok: true; recipient: Recipient } | { ok: false; error: string }> {
  const org = await supabase.from("organisations").select("id, name, created_by").eq("id", organisationId).maybeSingle();
  if (org.error) return { ok: false, error: REQUEST_FAILED };
  // Hidden and removed organisations are not readable under row level security.
  if (!org.data) return { ok: false, error: "That page is no longer available." };
  const name = typeof org.data.name === "string" && org.data.name.trim() ? org.data.name.trim() : "this organisation";
  const createdBy = typeof org.data.created_by === "string" ? org.data.created_by : null;
  const team = await isOnOrganisationTeam(supabase, userId, organisationId, createdBy);
  if (team === null) return { ok: false, error: REQUEST_FAILED };
  if (team) return { ok: false, error: "You're on this organisation's team, so you can't send it a request." };
  const recipient = await resolveOrgRecipient(supabase, organisationId, createdBy);
  if (!recipient.ok) return { ok: false, error: REQUEST_FAILED };
  // Never a thread nobody can read: say where to reach them instead.
  if (!recipient.recipientId || recipient.recipientId === userId) return { ok: false, error: noRecipientMessage(name) };
  return { ok: true, recipient: { id: recipient.recipientId, organisationName: name, displayName: name } };
}

/** The thread a request to an organisation goes into: the existing one with its recipient, or a new one. */
async function organisationThread(
  supabase: SupabaseClient,
  userId: string,
  organisationId: string,
  recipient: Recipient,
): Promise<string | null> {
  const found = await findOrgThread(supabase, userId, organisationId, recipient.id);
  if (found) {
    // An earlier "Message" thread becomes a request thread (the only relabel the guard allows).
    if (found.kind === "organisation") await supabase.from("conversations").update({ kind: "enquiry" }).eq("id", found.id);
    return found.id;
  }
  const created = await createLinkedPeerConversation(supabase, userId, recipient.id, {
    kind: "enquiry",
    organisation_id: organisationId,
    title: recipient.organisationName ?? recipient.displayName,
  });
  return created.ok && created.id ? created.id : null;
}

/**
 * Sends a request from the sheet: checks, delivers it as the first message of
 * the thread with the organisation or person, records it and tells the
 * recipient. A request already open to the same page is returned instead of
 * sending a second one.
 */
export async function sendEnquiry(input: unknown): Promise<EnquirySendResult> {
  const parsed = parseEnquiryInput(input);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const request = parsed.value;
  const target = request.target;
  if (!(await enquiriesEnabled(target.kind))) return { ok: false, error: "Requests are not available right now." };

  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return { ok: false, error: auth.error ?? "Sign in to continue." };
  const supabase = auth.supabase;
  const userId = auth.ctx.userId;

  const hit = await firstLimitHit([
    [`enquiry:${userId}`, ENQUIRY_LIMITS.send],
    [`enquiry-day:${userId}`, ENQUIRY_LIMITS.daily],
    [`enquiry-target:${userId}:${target.id}`, ENQUIRY_LIMITS.perTarget],
  ]);
  if (hit !== -1) return { ok: false, error: [REQUESTS_RATE_LIMITED, REQUESTS_DAILY_LIMITED, REQUESTS_TARGET_LIMITED][hit] };

  // Demonstration pages belong to seed accounts nobody reads.
  if (isDemoRecordId(target.id)) return { ok: false, error: DEMO_REQUESTS_NOTE };

  let recipient: Recipient;
  if (target.kind === "organisation") {
    const resolved = await organisationRecipient(supabase, userId, target.id);
    if (!resolved.ok) return resolved;
    recipient = resolved.recipient;
  } else {
    if (target.id === userId) return { ok: false, error: "This is your own page." };
    const person = await supabase.from("public_profiles").select("id, full_name").eq("id", target.id).maybeSingle();
    if (person.error) return { ok: false, error: REQUEST_FAILED };
    if (!person.data) return { ok: false, error: "That person is no longer available." };
    const name = typeof person.data.full_name === "string" && person.data.full_name.trim() ? person.data.full_name.trim() : "this person";
    recipient = { id: target.id, organisationName: null, displayName: name };
  }

  // social_blocked() answers for either direction, to the two people involved only.
  const blocked = await supabase.rpc("social_blocked", { a: userId, b: recipient.id });
  if (!blocked.error && blocked.data === true) return { ok: false, error: REQUESTS_BLOCKED };

  const column = target.kind === "organisation" ? "organisation_id" : "profile_id";
  const open = await supabase
    .from("enquiries")
    .select("conversation_id")
    .eq("sender_id", userId)
    .eq(column, target.id)
    .neq("status", "closed")
    .limit(1);
  const existing = (open.data ?? [])[0] as { conversation_id?: string } | undefined;
  if (!open.error && existing?.conversation_id) {
    return { ok: true, conversationId: existing.conversation_id, existing: true };
  }

  let conversationId: string | null;
  if (target.kind === "organisation") {
    conversationId = await organisationThread(supabase, userId, target.id, recipient);
  } else {
    const started = await supabase.rpc("start_direct_conversation", { other_id: recipient.id });
    if (started.error && /not available/i.test(started.error.message)) return { ok: false, error: REQUESTS_BLOCKED };
    conversationId = !started.error && typeof started.data === "string" ? started.data : null;
  }
  if (!conversationId) return { ok: false, error: REQUEST_FAILED };

  const body = formatEnquiryMessage({
    ask: request.ask,
    need: request.need,
    city: request.city,
    timing: request.timing,
    budget: request.budget,
    replyVia: request.replyVia,
    mobile: request.mobile,
    note: request.note,
  });
  const sent = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: userId, body });
  if (sent.error) return { ok: false, error: REQUEST_FAILED };

  const recorded = await supabase.rpc("create_enquiry", {
    p_conversation: conversationId,
    p_organisation: target.kind === "organisation" ? target.id : null,
    p_profile: target.kind === "profile" ? target.id : null,
    p_service: target.kind === "organisation" && request.serviceId ? request.serviceId : null,
    p_product: target.kind === "organisation" && request.productId ? request.productId : null,
    p_profile_service: target.kind === "profile" && request.profileServiceId ? request.profileServiceId : null,
    p_ask: request.ask,
    p_need: request.need,
    p_city: request.city || null,
    p_timing: request.timing,
    p_budget: request.budget || null,
    p_reply_via: request.replyVia,
    p_phone: request.mobile,
    p_note: request.note || null,
  });
  // The message is delivered either way. A second open request (two taps at once) is the first one.
  if (recorded.error && recorded.error.code !== "23505") {
    logEvent("warn", "enquiry.record_failed", { target_kind: target.kind, ...errorFields(recorded.error) });
  }

  await notify(
    supabase,
    recipient.id,
    "enquiry",
    enquiryNotificationTitle(request.ask, recipient.organisationName),
    enquirySummary({ senderName: auth.ctx.profile?.fullName ?? null, need: request.need, city: request.city, timing: request.timing }),
    `/messages?c=${conversationId}`,
  );
  await trackEvent(supabase, "enquiry_sent", target.kind, target.id);
  revalidatePath("/messages");
  revalidatePath(ENQUIRIES_PATH);
  revalidatePath("/admin/contacts");
  return { ok: true, conversationId, existing: false };
}

/** Closes a request (either person may). The guard stamps who and when; the other person is told. */
export async function closeEnquiry(enquiryId: unknown): Promise<EnquiryCloseResult> {
  const gone = "That request is no longer open.";
  if (typeof enquiryId !== "string" || !isUuidSyntax(enquiryId)) return { ok: false, error: gone };
  if (!(await enquiriesReady())) return { ok: false, error: "Requests are not available right now." };
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return { ok: false, error: auth.error ?? "Sign in to continue." };
  const supabase = auth.supabase;
  const userId = auth.ctx.userId;
  if ((await firstLimitHit([[`enquiry-close:${userId}`, ENQUIRY_LIMITS.close]])) !== -1) return { ok: false, error: REQUESTS_RATE_LIMITED };

  const read = await supabase
    .from("enquiries")
    .select("id, conversation_id, sender_id, recipient_id, need, status")
    .eq("id", enquiryId)
    .maybeSingle();
  if (read.error) return { ok: false, error: "Couldn't close that request. Try again." };
  const row = read.data as { conversation_id: string; sender_id: string; recipient_id: string; need: string; status: string } | null;
  if (!row || row.status === "closed") return { ok: false, error: gone };

  const closed = await supabase.from("enquiries").update({ status: "closed" }).eq("id", enquiryId).select("id");
  if (closed.error) return { ok: false, error: "Couldn't close that request. Try again." };
  if (!closed.data || closed.data.length === 0) return { ok: false, error: gone };

  const other = row.sender_id === userId ? row.recipient_id : row.sender_id;
  const name = auth.ctx.profile?.fullName?.trim() || "The other person";
  // Notifications never carry a phone number, even one typed into what the request is about.
  await notify(
    supabase,
    other,
    "enquiry",
    // The inbox reads this title to offer View instead of Reply.
    REQUEST_CLOSED_TITLE,
    `${name} closed the request about ${enquiryNeedLine(row.need)}.`,
    `/messages?c=${row.conversation_id}`,
  );
  revalidatePath("/messages");
  revalidatePath(ENQUIRIES_PATH);
  return { ok: true };
}
