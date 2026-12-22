import { createServerSupabase } from "@/lib/supabase/server";
import { getConnectionStates, viewerBlockedIds } from "@/lib/data/network";
import { listPendingProjectMentions } from "@/lib/data/project-mentions";
import { isUuidSyntax, listFail, listOk, unconfiguredList, type ListResult } from "@/lib/data/query";
import { isFeatureEnabled } from "@/lib/features/flags";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import {
  actorIdsToLoad,
  buildInboxNotifications,
  projectSlugFromHref,
  type InboxNotification,
  type NotificationActorProfile,
  type NotificationRecord,
} from "@/lib/domain/notification-inbox";

/** The newest rows the page shows, as before. */
const INBOX_SIZE = 50;

type Supabase = NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function toRecord(row: Record<string, unknown>): NotificationRecord | null {
  const id = text(row.id);
  const kind = text(row.kind);
  const createdAt = text(row.created_at);
  const actor = row.actor_profile_id;
  if (!id || !kind || !createdAt) return null;
  return {
    id,
    kind,
    title: typeof row.title === "string" ? row.title : "",
    body: text(row.body),
    href: text(row.href),
    readAt: text(row.read_at),
    createdAt,
    // Older databases have no actor column; those rows simply keep their icon.
    actorId: isUuidSyntax(actor) ? actor : null,
  };
}

/**
 * The people behind the rows, through public_profiles (hidden and demonstration-switched-off
 * accounts are not returned) and without anyone the viewer blocked. Decorative: a failed read
 * leaves every row with its icon instead of a face, never with a wrong one.
 */
async function readActors(supabase: Supabase, ids: string[]): Promise<Map<string, NotificationActorProfile>> {
  if (ids.length === 0) return new Map();
  const [people, blocked] = await Promise.all([
    supabase.from("public_profiles").select("id, handle, full_name, avatar_path, occupation_mode").in("id", ids),
    viewerBlockedIds(),
  ]);
  if (people.error) return new Map();
  const hidden = new Set(blocked);
  const actors = new Map<string, NotificationActorProfile>();
  for (const row of (people.data ?? []) as Record<string, unknown>[]) {
    const id = text(row.id);
    const handle = text(row.handle);
    if (!id || !handle || hidden.has(id)) continue;
    actors.set(id, {
      id,
      handle,
      fullName: text(row.full_name),
      avatarPath: text(row.avatar_path),
      occupationMode: text(row.occupation_mode),
    });
  }
  return actors;
}

/** Open requests to the viewer from these people: requester id to connection id. Null when the read failed. */
async function readIncomingRequests(supabase: Supabase, viewerId: string, ids: string[]): Promise<Map<string, string> | null> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from("connections")
    .select("id, requester_id")
    .eq("addressee_id", viewerId)
    .eq("status", "pending")
    .in("requester_id", ids);
  if (error) return null;
  const requests = new Map<string, string>();
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const id = text(row.id);
    const requester = text(row.requester_id);
    if (id && requester) requests.set(requester, id);
  }
  return requests;
}

/** Which of these people the viewer follows. Null when the read failed. */
async function readFollowing(supabase: Supabase, viewerId: string, ids: string[]): Promise<Set<string> | null> {
  if (ids.length === 0) return new Set();
  const { data, error } = await supabase.from("follows").select("person_id").eq("follower_id", viewerId).in("person_id", ids);
  if (error) return null;
  return new Set(((data ?? []) as Record<string, unknown>[]).map((row) => text(row.person_id)).filter((id): id is string => Boolean(id)));
}

async function readConnected(viewerId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  // Shared with the page shell's read of the same connections (one query per render).
  const states = await getConnectionStates(viewerId, ids);
  return new Set(ids.filter((id) => states.get(id) === "connected"));
}

/**
 * Projects still waiting for the viewer's answer. Its loader returns nothing on a failed read.
 * Null (rows read "Open", not "Respond") while projects-pending-mentions is switched off.
 */
async function readPendingMentionSlugs(viewerId: string, wanted: boolean): Promise<Set<string> | null> {
  if (!wanted || !(await isFeatureEnabled(PROJECT_FLAGS.pendingMentions))) return null;
  const mentions = await listPendingProjectMentions(viewerId);
  return new Set(mentions.map((mention) => mention.project.slug));
}

/**
 * The member's notifications as actionable rows (feature messaging-actionable-notifications).
 * Every read is the member's own, through Row Level Security: their notifications, their
 * requests, their follows, their project answers. A failed main read fails the list; a failed
 * side read only removes the buttons that depended on it.
 */
export async function loadNotificationInbox(viewerId: string): Promise<ListResult<InboxNotification>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("profile_id", viewerId)
    .order("created_at", { ascending: false })
    .limit(INBOX_SIZE);
  if (error) return listFail(error.message);

  const records = ((data ?? []) as Record<string, unknown>[])
    .map(toRecord)
    .filter((record): record is NotificationRecord => record !== null);
  const actorIds = actorIdsToLoad(records, viewerId);
  const idsOn = (kind: string) => actorIds.filter((id) => records.some((record) => record.kind === kind && record.actorId === id));
  const requesters = idsOn("connection");
  const followers = idsOn("follow");
  const wantsMentions = records.some(
    (record) => (record.kind === "mention" || record.kind === "organisation") && projectSlugFromHref(record.href) !== null,
  );

  const [actors, incomingRequests, following, connected, pendingMentionSlugs] = await Promise.all([
    readActors(supabase, actorIds),
    readIncomingRequests(supabase, viewerId, requesters),
    readFollowing(supabase, viewerId, followers),
    readConnected(viewerId, requesters),
    readPendingMentionSlugs(viewerId, wantsMentions),
  ]);

  return listOk(
    buildInboxNotifications(records, {
      viewerId,
      actors,
      incomingRequests,
      connected,
      following,
      pendingMentionSlugs,
    }),
  );
}
