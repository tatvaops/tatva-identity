"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { limitAction, notify, trackEvent } from "@/lib/actions/notify";
import { createLinkedPeerConversation, findOrgThread, isOnOrganisationTeam, resolveOrgRecipient } from "@/lib/actions/org-recipient";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { enquiriesReady } from "@/lib/data/enquiries";
import { isDemoRecordId } from "@/lib/domain/demo";
import { noRecipientMessage } from "@/lib/domain/enquiry";
import { canMessageApplicant, canStartDirectConversation, isUuid } from "@/lib/domain/messaging-rules";
import { ACTION_LIMITS, applicationAllowsMessaging } from "@/lib/actions/action-guards";

function limitConversationStart(userId: string) {
  return limitAction(`conversation-start:${userId}`, ACTION_LIMITS.conversationStart.max, ACTION_LIMITS.conversationStart.windowMs);
}

/**
 * Listing threads are for the hiring team and the people who applied: the
 * caller must be staff of the organisation that owns the listing, and the
 * candidate must hold an application on that very listing that they have not
 * withdrawn. Staff can read their listings' applications under RLS
 * (job_apps_recruiter_read / gig_apps_recruiter_read), so an outsider's lookup
 * finds nothing and is refused the same way.
 */
async function listingConversationGate(
  supabase: SupabaseClient,
  userId: string,
  listing: { kind: "job" | "gig"; id: string },
  candidateId: string,
): Promise<{ ok: true; title: string } | { ok: false; result: ActionResult }> {
  const noun = listing.kind === "job" ? "job" : "gig";
  const post = await supabase
    .from(listing.kind === "job" ? "job_posts" : "gig_posts")
    .select("id, organisation_id, title")
    .eq("id", listing.id)
    .maybeSingle();
  if (post.error || !post.data) return { ok: false, result: fail(`That ${noun} is no longer available.`) };
  const staff = await supabase.rpc("is_org_staff", { org_id: post.data.organisation_id });
  if (staff.error || !canMessageApplicant({ userId, isOrgStaff: staff.data === true, candidateId })) {
    return { ok: false, result: fail(`Only the hiring team can message applicants from this ${noun}.`) };
  }
  const application = await supabase
    .from(listing.kind === "job" ? "job_applications" : "gig_applications")
    .select("id, status")
    .eq(listing.kind === "job" ? "job_id" : "gig_id", listing.id)
    .eq("profile_id", candidateId)
    .maybeSingle();
  if (application.error) return { ok: false, result: fail("Could not open that conversation.") };
  if (!applicationAllowsMessaging(application.data)) {
    return { ok: false, result: fail(`That person has not applied to this ${noun}.`) };
  }
  // social_blocked() answers for either direction (only to the two people
  // involved). Where it is not deployed yet, the peer insert is still refused
  // by the database (security_conversation_peer_blocked).
  const blocked = await supabase.rpc("social_blocked", { a: userId, b: candidateId });
  if (!blocked.error && blocked.data === true) {
    return { ok: false, result: fail("Messaging is not available with this person.") };
  }
  const title = typeof post.data.title === "string" && post.data.title ? post.data.title : listing.kind === "job" ? "Job" : "Gig";
  return { ok: true, title };
}

async function requireMember(supabase: SupabaseClient, userId: string, conversationId: string) {
  if (!isUuid(conversationId)) return false;
  const member = await supabase
    .from("conversation_members")
    .select("profile_id")
    .eq("conversation_id", conversationId)
    .eq("profile_id", userId)
    .maybeSingle();
  return Boolean(member.data);
}

// Conversation starters do not revalidate: callers navigate to /messages?c=<id>,
// a dynamic page, and the messages page itself calls them during render, where
// revalidatePath() is not allowed. createLinkedPeerConversation lives in
// org-recipient.ts, shared with the enquiry actions.

type OrgMessageTarget =
  | { ok: true; name: string; createdBy: string | null; recipientId: string | null }
  | { ok: false; result: ActionResult };

/**
 * Who a message to an organisation goes to. With structured requests on and
 * their table there (enquiriesReady), demonstration organisations and
 * organisations nobody receives for are refused here, as their pages already
 * say, so no thread is opened that nobody can read. Until then both work as
 * they always have: a note to an organisation nobody receives for (recipientId
 * null) is kept in the sender's own thread, which operators read in Admin →
 * Contacts. Copy is returned as is (it is ours, and may name the organisation
 * at length).
 */
async function orgMessageTarget(supabase: SupabaseClient, userId: string, organisationId: string): Promise<OrgMessageTarget> {
  const structured = await enquiriesReady();
  if (structured && isDemoRecordId(organisationId)) {
    return { ok: false, result: { ok: false, error: "This is a demo organisation. Messages to it are not delivered." } };
  }
  const org = await supabase.from("organisations").select("id, created_by, name").eq("id", organisationId).maybeSingle();
  if (org.error) return { ok: false, result: fail("Could not open that conversation.") };
  if (!org.data) return { ok: false, result: fail("That organisation is no longer available.") };
  const name = typeof org.data.name === "string" && org.data.name.trim() ? org.data.name.trim() : "this organisation";
  const createdBy = typeof org.data.created_by === "string" ? org.data.created_by : null;
  const recipient = await resolveOrgRecipient(supabase, organisationId, createdBy);
  if (!recipient.ok) return { ok: false, result: fail("Could not open that conversation.") };
  if (recipient.recipientId === userId) return { ok: false, result: fail("This is your organisation.") };
  if (!recipient.recipientId && structured) return { ok: false, result: { ok: false, error: noRecipientMessage(name) } };
  return { ok: true, name, createdBy, recipientId: recipient.recipientId };
}

/**
 * The caller and the organisation's recipient have blocked each other (either
 * way; social_blocked() answers only to the two people involved). Asked before
 * anything is written: the database refuses a blocked person's membership,
 * which would leave a new thread with only the caller in it. No recipient, no
 * pair to check.
 */
async function recipientBlocked(supabase: SupabaseClient, userId: string, recipientId: string | null): Promise<boolean> {
  if (!recipientId) return false;
  const blocked = await supabase.rpc("social_blocked", { a: userId, b: recipientId });
  return !blocked.error && blocked.data === true;
}

/**
 * The thread a note to an organisation nobody receives for is kept in while
 * structured requests are off: the sender alone, as it always was, so
 * operators can follow it up from Admin → Contacts.
 */
async function createOwnerlessOrgThread(
  supabase: SupabaseClient,
  userId: string,
  organisationId: string,
  name: string,
): Promise<ActionResult> {
  const conversationId = crypto.randomUUID();
  const created = await supabase.from("conversations").insert({
    id: conversationId,
    kind: "enquiry",
    organisation_id: organisationId,
    title: name,
  });
  if (created.error) return fail("Could not start that conversation.");
  const member = await supabase.from("conversation_members").insert({
    conversation_id: conversationId,
    profile_id: userId,
  });
  if (member.error) return fail("Could not start that conversation.");
  return { ok: true, id: conversationId };
}

async function findLinkedPeerConversation(
  supabase: SupabaseClient,
  userId: string,
  otherId: string,
  column: "job_id" | "gig_id",
  entityId: string,
) {
  const mine = await supabase.from("conversation_members").select("conversation_id").eq("profile_id", userId);
  if (mine.error || !mine.data?.length) return null;
  const ids = mine.data.map((row) => row.conversation_id);
  const peer = await supabase
    .from("conversation_members")
    .select(`conversation_id, conversations(${column})`)
    .eq("profile_id", otherId)
    .in("conversation_id", ids);
  const match = (peer.data ?? []).find((row) => {
    const conversation = row.conversations as unknown as Record<string, string | null> | null;
    return conversation?.[column] === entityId;
  });
  return match?.conversation_id ?? null;
}

export async function startOrGetPersonConversation(otherId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!canStartDirectConversation(auth.ctx.userId, otherId)) {
    return fail(auth.ctx.userId === otherId ? "You cannot message yourself." : "That person is no longer available.");
  }
  const limited = await limitConversationStart(auth.ctx.userId);
  if (limited) return limited;
  const started = await auth.supabase.rpc("start_direct_conversation", { other_id: otherId });
  if (!started.error && typeof started.data === "string") {
    return { ok: true, id: started.data };
  }
  const blocked = await auth.supabase
    .from("profile_blocks")
    .select("id")
    .or(
      `and(blocker_id.eq.${auth.ctx.userId},blocked_id.eq.${otherId}),and(blocker_id.eq.${otherId},blocked_id.eq.${auth.ctx.userId})`,
    )
    .maybeSingle();
  if (blocked.data) return fail("Messaging is not available with this person.");
  const mine = await auth.supabase.from("conversation_members").select("conversation_id").eq("profile_id", auth.ctx.userId);
  if (mine.error) return fail(mine.error.message);
  const ids = (mine.data ?? []).map((row) => row.conversation_id);
  if (ids.length > 0) {
    const peer = await auth.supabase
      .from("conversation_members")
      .select("conversation_id, conversations(kind)")
      .eq("profile_id", otherId)
      .in("conversation_id", ids);
    const existing = (peer.data ?? []).find((row) => {
      const conversation = row.conversations as unknown as { kind?: string } | null;
      return conversation?.kind === "person";
    });
    if (existing) return { ok: true, id: existing.conversation_id };
  }
  const other = await auth.supabase.from("public_profiles").select("full_name").eq("id", otherId).maybeSingle();
  if (!other.data) return fail("That person is no longer available.");
  const conversationId = crypto.randomUUID();
  const created = await auth.supabase.from("conversations").insert({
    id: conversationId,
    kind: "person",
    title: other.data.full_name ?? "Conversation",
  });
  if (created.error) return fail(created.error.message);
  const selfMember = await auth.supabase.from("conversation_members").insert({
    conversation_id: conversationId,
    profile_id: auth.ctx.userId,
  });
  if (selfMember.error) return fail(selfMember.error.message);
  const peerMember = await auth.supabase.from("conversation_members").insert({
    conversation_id: conversationId,
    profile_id: otherId,
  });
  if (peerMember.error) return fail(peerMember.error.message);
  return { ok: true, id: conversationId };
}

/**
 * The caller's two-person thread with whoever receives for the organisation
 * (its creator, else its earliest active owner), reused when it exists. A
 * thread is opened with someone in it, except, while structured requests are
 * off, the sender's own thread with an organisation nobody receives for
 * (orgMessageTarget).
 */
export async function startOrGetOrgConversation(organisationId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(organisationId)) return fail("That organisation is no longer available.");
  const target = await orgMessageTarget(auth.supabase, auth.ctx.userId, organisationId);
  if (!target.ok) return target.result;
  if (await recipientBlocked(auth.supabase, auth.ctx.userId, target.recipientId)) {
    return fail("Messaging is not available with this person.");
  }
  const existing = await findOrgThread(auth.supabase, auth.ctx.userId, organisationId, target.recipientId);
  if (existing) return { ok: true, id: existing.id };
  // Admins and recruiters are staff too: no new conversation with their own organisation's inbox.
  // Plain members still can, and conversations that already exist still open (returned above).
  const staff = await auth.supabase.rpc("is_org_staff", { org_id: organisationId });
  if (staff.data) return fail("This is your organisation.");
  const limited = await limitConversationStart(auth.ctx.userId);
  if (limited) return limited;
  if (!target.recipientId) return createOwnerlessOrgThread(auth.supabase, auth.ctx.userId, organisationId, target.name);
  return createLinkedPeerConversation(auth.supabase, auth.ctx.userId, target.recipientId, {
    kind: "organisation",
    organisation_id: organisationId,
    title: target.name,
  });
}

export async function startJobConversation(jobId: string, candidateId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(jobId) || !isUuid(candidateId)) return fail("That application is no longer available.");
  const gate = await listingConversationGate(auth.supabase, auth.ctx.userId, { kind: "job", id: jobId }, candidateId);
  if (!gate.ok) return gate.result;
  const existing = await findLinkedPeerConversation(auth.supabase, auth.ctx.userId, candidateId, "job_id", jobId);
  if (existing) return { ok: true, id: existing };
  const limited = await limitConversationStart(auth.ctx.userId);
  if (limited) return limited;
  return createLinkedPeerConversation(auth.supabase, auth.ctx.userId, candidateId, {
    kind: "job",
    job_id: jobId,
    title: gate.title,
  });
}

export async function startGigConversation(gigId: string, candidateId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(gigId) || !isUuid(candidateId)) return fail("That application is no longer available.");
  const gate = await listingConversationGate(auth.supabase, auth.ctx.userId, { kind: "gig", id: gigId }, candidateId);
  if (!gate.ok) return gate.result;
  const existing = await findLinkedPeerConversation(auth.supabase, auth.ctx.userId, candidateId, "gig_id", gigId);
  if (existing) return { ok: true, id: existing };
  const limited = await limitConversationStart(auth.ctx.userId);
  if (limited) return limited;
  return createLinkedPeerConversation(auth.supabase, auth.ctx.userId, candidateId, {
    kind: "gig",
    gig_id: gigId,
    title: gate.title,
  });
}

/**
 * The thread a request goes into: the existing one with the recipient (marked as a request), or a
 * new one. Without a recipient (structured requests off), the sender's own thread, as before.
 */
async function orgRequestThread(
  supabase: SupabaseClient,
  userId: string,
  organisationId: string,
  target: { name: string; recipientId: string | null },
): Promise<ActionResult> {
  const existing = await findOrgThread(supabase, userId, organisationId, target.recipientId);
  if (existing) {
    if (existing.kind === "organisation") await supabase.from("conversations").update({ kind: "enquiry" }).eq("id", existing.id);
    return { ok: true, id: existing.id };
  }
  const limited = await limitConversationStart(userId);
  if (limited) return limited;
  if (!target.recipientId) return createOwnerlessOrgThread(supabase, userId, organisationId, target.name);
  return createLinkedPeerConversation(supabase, userId, target.recipientId, {
    kind: "enquiry",
    organisation_id: organisationId,
    title: target.name,
  });
}

/**
 * The free-text contact form, used where structured requests (sendEnquiry in
 * enquiries.ts) are switched off. The message goes into the caller's thread
 * with whoever receives for the organisation, or, for an organisation nobody
 * receives for, into the caller's own thread that operators read in Admin →
 * Contacts, as before. The organisation's own team and blocked pairs are
 * refused before anything is written; so are demonstration organisations and
 * organisations nobody receives for once structured requests are on
 * (orgMessageTarget).
 */
export async function submitVendorContact(input: {
  organisationId: string;
  body: string;
  intent?: "contact" | "request";
}): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`vendor-contact:${auth.ctx.userId}`, 12, 60_000);
  if (limited) return limited;
  const body = input.body.trim();
  if (body.length < 8) return fail("Write a short note before sending.");
  if (body.length > 2000) return fail("Keep the note under 2,000 characters.");
  if (!isUuid(input.organisationId)) return fail("That organisation is no longer available.");
  const target = await orgMessageTarget(auth.supabase, auth.ctx.userId, input.organisationId);
  if (!target.ok) return target.result;
  // Anyone on the organisation's team (members, recruiters and admins alike) cannot send it a
  // request. Row Level Security lets a member read their own membership row.
  const team = await isOnOrganisationTeam(auth.supabase, auth.ctx.userId, input.organisationId, target.createdBy);
  if (team === null) return fail("Could not send that request. Try again.");
  if (team) return fail("You're on this organisation's team, so you can't send it a request.");
  if (await recipientBlocked(auth.supabase, auth.ctx.userId, target.recipientId)) {
    return fail("Messaging is not available with this person.");
  }
  const thread = await orgRequestThread(auth.supabase, auth.ctx.userId, input.organisationId, target);
  if (!thread.ok) return thread;
  if (!thread.id) return fail("Could not open that conversation.");
  const conversationId = thread.id;
  // These first-line prefixes are what Admin → Contacts lists (ENQUIRY_MESSAGE_PREFIXES). The
  // thread and the inbox show the note without them (enquiryDisplayBody).
  const prefix = input.intent === "request" ? "Vendor request: " : "Contact: ";
  const sent = await auth.supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: auth.ctx.userId,
    body: `${prefix}${body}`,
  });
  if (sent.error) return fail("Could not send that request. Try again.");
  await notify(
    auth.supabase,
    target.recipientId,
    "enquiry",
    input.intent === "request" ? "New request" : "New contact",
    `${auth.ctx.profile?.fullName ?? "Someone"} wrote to ${target.name}.`,
    `/messages?c=${conversationId}`,
  );
  await trackEvent(auth.supabase, "vendor_contacted", "organisation", input.organisationId);
  revalidatePath("/messages");
  revalidatePath("/admin/contacts");
  return { ok: true, id: conversationId };
}

export async function markMessagesRead(conversationId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!(await requireMember(auth.supabase, auth.ctx.userId, conversationId))) {
    return fail("That conversation is not available.");
  }
  const { error } = await auth.supabase
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .neq("sender_id", auth.ctx.userId)
    .is("read_at", null);
  if (error) return fail(error.message);
  revalidatePath("/messages");
  revalidatePath("/notifications");
  return { ok: true };
}
