import { createServerSupabase } from "@/lib/supabase/server";
import { isUuidSyntax } from "@/lib/data/query";
import {
  listExperiences,
  listOptedInProjects,
  listProfileSkills,
  listPublicCertifications,
  viewerBlockedIds,
} from "@/lib/data/network";
import {
  listEducation,
  listIncomingRecommendationRequests,
  listMyOrganisationInvites,
  listOwnCheckRequests,
  listOwnedOrganisations,
  listPendingConnections,
} from "@/lib/data/workspace";
import { listPendingProjectMentions } from "@/lib/data/project-mentions";
import { isFeatureEnabled } from "@/lib/features/flags";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import {
  buildWaitingRows,
  greetingName,
  todayPassport,
  WAITING_CAPS,
  type TodayNotice,
  type TodayPassport,
  type TodayPerson,
  type UnreadConversations,
  type WaitingRow,
} from "@/lib/domain/member-today";
import type { AuthContext, OccupationMode } from "@/lib/types/identity";

/**
 * Everything the signed-in member's Today panel shows (feature profile-member-home). Every read
 * runs as the member through the user client, so Row Level Security decides what comes back.
 */
export type MemberToday = {
  profile: {
    id: string;
    handle: string;
    fullName: string;
    /** The name to greet by; null for an account that has no name yet. */
    firstName: string | null;
    headline: string | null;
    avatarPath: string | null;
    occupationMode: OccupationMode;
  };
  /** Null when a passport section could not be read: a share of an incomplete read is not a fact. */
  passport: TodayPassport | null;
  /** Only groups that hold something. */
  waiting: WaitingRow[];
  /** A read behind "Waiting for you" failed, so an absent group does not mean nothing is waiting. */
  waitingIncomplete: boolean;
  /** The organisation the member belongs to (active member or creator), first by name. */
  organisation: { name: string; slug: string } | null;
};

type Loaded<T> = { data: T; failed: boolean };

const ok = <T>(data: T): Loaded<T> => ({ data, failed: false });
const failed = <T>(data: T): Loaded<T> => ({ data, failed: true });

const NO_UNREAD: UnreadConversations = { conversations: 0, messages: 0, people: [], conversationId: null };

/** An embedded relation arrives as one object, or as a list holding it. */
function one(value: unknown): Record<string, unknown> | null {
  const row = Array.isArray(value) ? value[0] : value;
  return row && typeof row === "object" ? (row as Record<string, unknown>) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Conversations with messages the member has not read, and who wrote the newest of them.
 * unread_message_counts only counts conversations the caller belongs to; the senders are then
 * read from those conversations alone.
 */
async function loadUnreadConversations(profileId: string): Promise<Loaded<UnreadConversations>> {
  const supabase = await createServerSupabase();
  if (!supabase) return ok(NO_UNREAD);
  const counted = await supabase.rpc("unread_message_counts");
  if (counted.error || !Array.isArray(counted.data)) return failed(NO_UNREAD);
  const rows = (counted.data as { conversation_id?: unknown; unread?: unknown }[])
    .map((row) => ({ id: String(row.conversation_id ?? ""), unread: Number(row.unread) }))
    .filter((row) => isUuidSyntax(row.id) && Number.isFinite(row.unread) && row.unread > 0);
  if (rows.length === 0) return ok(NO_UNREAD);
  const messages = rows.reduce((sum, row) => sum + row.unread, 0);

  const recent = await supabase
    .from("messages")
    .select("conversation_id, sender_id, created_at")
    .in(
      "conversation_id",
      rows.slice(0, 50).map((row) => row.id),
    )
    .neq("sender_id", profileId)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(40);
  const senderIds: string[] = [];
  for (const row of recent.data ?? []) {
    const sender = String(row.sender_id ?? "");
    if (isUuidSyntax(sender) && !senderIds.includes(sender)) senderIds.push(sender);
    if (senderIds.length === 3) break;
  }
  let people: TodayPerson[] = [];
  if (senderIds.length > 0) {
    const named = await supabase.from("public_profiles").select("id, full_name").in("id", senderIds);
    const nameById = new Map(
      (named.data ?? []).map((row) => [String(row.id), text(row.full_name)] as const),
    );
    people = senderIds
      .map((id) => ({ id, name: nameById.get(id) ?? "" }))
      .filter((person) => person.name !== "");
  }
  return ok({
    conversations: rows.length,
    messages,
    people,
    conversationId: rows.length === 1 ? rows[0]!.id : null,
  });
}

/**
 * Unread notifications the panel turns into rows: application status changes, new applicants
 * and check results. Everything else stays on /notifications.
 */
async function loadTodayNotices(profileId: string): Promise<Loaded<TodayNotice[]>> {
  const supabase = await createServerSupabase();
  if (!supabase) return ok([]);
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, href, created_at")
    .eq("profile_id", profileId)
    .in("kind", ["application", "verification"])
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(WAITING_CAPS.notices);
  if (error) return failed([]);
  return ok(
    (data ?? []).map((row) => ({
      id: String(row.id),
      kind: String(row.kind ?? ""),
      title: text(row.title) ?? "",
      body: text(row.body),
      href: text(row.href),
      createdAt: String(row.created_at ?? ""),
    })),
  );
}

/** The organisation the member is an active member of, or created; first by name. */
async function loadMyOrganisation(profileId: string): Promise<{ name: string; slug: string } | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const [memberships, owned] = await Promise.all([
    supabase
      .from("organisation_members")
      .select("organisations(id, slug, name)")
      .eq("profile_id", profileId)
      .eq("invite_status", "active")
      .limit(10),
    listOwnedOrganisations(profileId),
  ]);
  const byId = new Map<string, { name: string; slug: string }>();
  for (const org of owned.data) {
    if (org.slug && org.name) byId.set(org.id, { name: org.name, slug: org.slug });
  }
  for (const row of memberships.data ?? []) {
    const org = one((row as { organisations?: unknown }).organisations);
    const id = text(org?.id);
    const slug = text(org?.slug);
    const name = text(org?.name);
    if (id && slug && name) byId.set(id, { name, slug });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))[0] ?? null;
}

/**
 * The Today panel for the signed-in member, or null for a visitor. Reads run side by side.
 * Message and notification reads are skipped when the session already counted none unread.
 */
export async function loadMemberToday(session: AuthContext): Promise<MemberToday | null> {
  const profile = session.profile;
  if (!session.userId || !profile) return null;
  const profileId = profile.id;

  const [
    experiences,
    skills,
    certifications,
    projects,
    education,
    connections,
    recommendationRequests,
    mentions,
    invites,
    checks,
    blockedIds,
    unread,
    notices,
    organisation,
  ] = await Promise.all([
    listExperiences(profileId),
    listProfileSkills(profileId),
    listPublicCertifications(profileId),
    listOptedInProjects(profileId),
    listEducation(profileId),
    listPendingConnections(profileId),
    listIncomingRecommendationRequests(profileId),
    // "Projects to confirm" follows the same switch as the passport panel; off, it is not read.
    isFeatureEnabled(PROJECT_FLAGS.pendingMentions).then((on) => (on ? listPendingProjectMentions(profileId) : [])),
    listMyOrganisationInvites(profileId),
    listOwnCheckRequests(profileId),
    viewerBlockedIds(),
    session.unreadMessageCount > 0 ? loadUnreadConversations(profileId) : Promise.resolve(ok(NO_UNREAD)),
    session.unreadNotificationCount > 0 ? loadTodayNotices(profileId) : Promise.resolve(ok<TodayNotice[]>([])),
    loadMyOrganisation(profileId),
  ]);

  const passportReadFailed = [experiences, skills, certifications, projects, education].some((read) => Boolean(read.meta.error));
  const passport = passportReadFailed
    ? null
    : todayPassport({
        profile,
        counts: {
          skillCount: skills.data.length,
          projectCount: projects.data.length,
          experienceCount: experiences.data.length,
          credentialCount: certifications.data.length,
          educationCount: education.data.length,
        },
      });

  const waiting = buildWaitingRows({
    connectionRequests: connections.data.map((row) => ({ id: row.profile.id, name: row.profile.fullName })),
    recommendationRequests: recommendationRequests.data.map((row) => ({
      id: row.requester.id,
      name: row.requester.fullName,
    })),
    unread: unread.data,
    mentions: mentions.map((mention) => ({
      projectId: mention.project.id,
      projectName: mention.project.name,
      organisationName: mention.organisation?.name ?? null,
    })),
    invites: invites.data.map((invite) => ({ organisationId: invite.organisation.id, name: invite.organisation.name })),
    notices: notices.data,
    checks,
    blockedIds,
  });

  return {
    profile: {
      id: profile.id,
      handle: profile.handle,
      fullName: profile.fullName,
      firstName: greetingName(profile.fullName),
      headline: profile.headline,
      avatarPath: profile.avatarPath,
      occupationMode: profile.occupationMode,
    },
    passport,
    waiting,
    waitingIncomplete:
      Boolean(connections.meta.error || recommendationRequests.meta.error || invites.meta.error) ||
      unread.failed ||
      notices.failed,
    organisation,
  };
}
