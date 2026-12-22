import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionResult } from "@/lib/actions/shared";

/**
 * Who receives what is sent to an organisation, and the two-person thread it
 * goes into. Shared by the messaging and enquiry actions. A plain module, not
 * a "use server" file, so none of this is callable from the browser.
 *
 * Conversations hold two people (security_hardening.sql), so an organisation
 * is reached through one person: its creator, otherwise its earliest active
 * owner. create_enquiry in 20261223100000_enquiries.sql accepts the same
 * people, so the request row and the conversation always agree.
 */

export type OrgRecipient = { ok: true; recipientId: string | null } | { ok: false };

/** The creator, else the earliest active owner the caller can see; null when there is none. */
export async function resolveOrgRecipient(
  supabase: SupabaseClient,
  organisationId: string,
  createdBy: string | null | undefined,
): Promise<OrgRecipient> {
  if (createdBy) return { ok: true, recipientId: createdBy };
  // Ordered and limited, not maybeSingle(): an organisation with two owners still has a recipient.
  const { data, error } = await supabase
    .from("organisation_members")
    .select("profile_id")
    .eq("organisation_id", organisationId)
    .eq("org_role", "owner")
    .eq("invite_status", "active")
    .order("created_at", { ascending: true })
    .order("profile_id", { ascending: true })
    .limit(1);
  if (error) return { ok: false };
  const first = (data ?? [])[0] as { profile_id?: string } | undefined;
  return { ok: true, recipientId: typeof first?.profile_id === "string" ? first.profile_id : null };
}

/**
 * The caller works for the organisation: its creator, or anyone with an active
 * membership (row level security lets a member read their own row). Null when
 * the membership read failed.
 */
export async function isOnOrganisationTeam(
  supabase: SupabaseClient,
  userId: string,
  organisationId: string,
  createdBy: string | null | undefined,
): Promise<boolean | null> {
  if (createdBy && createdBy === userId) return true;
  const { data, error } = await supabase
    .from("organisation_members")
    .select("id")
    .eq("organisation_id", organisationId)
    .eq("profile_id", userId)
    .eq("invite_status", "active")
    .limit(1);
  if (error) return null;
  return (data ?? []).length > 0;
}

/**
 * The caller's thread about this organisation with exactly the recipient in
 * it. A thread left over with nobody on the other side, or with someone who no
 * longer receives for the organisation, is not reused. With no recipient (an
 * organisation nobody receives for, while structured requests are off), the
 * caller's own thread about it with nobody else in it, which operators read.
 */
export async function findOrgThread(
  supabase: SupabaseClient,
  userId: string,
  organisationId: string,
  recipientId: string | null,
): Promise<{ id: string; kind: string } | null> {
  const threads = await supabase
    .from("conversations")
    .select("id, kind, created_at")
    .eq("organisation_id", organisationId)
    .in("kind", ["organisation", "enquiry"])
    .order("created_at", { ascending: true })
    .limit(20);
  const rows = (threads.data ?? []) as { id: string; kind: string }[];
  if (threads.error || rows.length === 0) return null;
  const members = await supabase
    .from("conversation_members")
    .select("conversation_id, profile_id")
    .in(
      "conversation_id",
      rows.map((row) => row.id),
    );
  if (members.error) return null;
  const byThread = new Map<string, string[]>();
  for (const member of (members.data ?? []) as { conversation_id: string; profile_id: string }[]) {
    const list = byThread.get(member.conversation_id) ?? [];
    list.push(member.profile_id);
    byThread.set(member.conversation_id, list);
  }
  return (
    rows.find((row) => {
      const people = byThread.get(row.id) ?? [];
      if (!recipientId) return people.length === 1 && people[0] === userId;
      return people.length === 2 && people.includes(userId) && people.includes(recipientId);
    }) ?? null
  );
}

/**
 * A new two-person conversation: the caller first, then the other person (the
 * order the insert policies require). Conversation starters do not revalidate:
 * callers navigate to /messages?c=<id>, a dynamic page.
 */
export async function createLinkedPeerConversation(
  supabase: SupabaseClient,
  userId: string,
  otherId: string,
  fields: { kind: string; title: string; job_id?: string; gig_id?: string; organisation_id?: string; service_id?: string },
): Promise<ActionResult> {
  const conversationId = crypto.randomUUID();
  const created = await supabase.from("conversations").insert({
    id: conversationId,
    ...fields,
  });
  if (created.error) return { ok: false, error: "Could not open that conversation." };
  const selfMember = await supabase.from("conversation_members").insert({
    conversation_id: conversationId,
    profile_id: userId,
  });
  if (selfMember.error) return { ok: false, error: "Could not open that conversation." };
  const peerMember = await supabase.from("conversation_members").insert({
    conversation_id: conversationId,
    profile_id: otherId,
  });
  if (peerMember.error) return { ok: false, error: "Could not open that conversation." };
  return { ok: true, id: conversationId };
}
