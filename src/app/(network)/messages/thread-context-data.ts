import { createServerSupabase } from "@/lib/supabase/server";
import { getOrganisationsByIds, getProfileById, viewerBlockedIds } from "@/lib/data/network";
import { isUuidSyntax } from "@/lib/data/query";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import {
  buildThreadContext,
  peerTrustLine,
  threadApplication,
  type ConversationLink,
  type ListingFacts,
  type OrganisationFacts,
  type ThreadApplication,
  type ThreadContext,
  type ThreadDetail,
} from "@/lib/domain/messaging-ui-inbox";
import type { ConversationSummary } from "@/lib/types/identity";

/*
 * What each thread is about, for the messages page (switch messaging-thread-context).
 *
 * Every read goes through the member's own client, so row rules decide what can be named:
 * a listing or organisation the viewer cannot read (hidden, removed) keeps only the title
 * stored on the conversation, with no link. The context is decorative: a failed read leaves
 * threads without it, never with a wrong one, and never stops the inbox from rendering.
 */

type Supabase = NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;
type Row = Record<string, unknown>;

export type ThreadContexts = {
  /** Context per conversation id. Person threads have none. */
  contexts: Record<string, ThreadContext>;
  /** The raw links per conversation id, for the open thread's application lookup. */
  links: Record<string, ConversationLink>;
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function uuid(value: unknown): string | null {
  return isUuidSyntax(value) ? value : null;
}

function unique(values: ReadonlyArray<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => value !== null))];
}

async function readLinks(supabase: Supabase, viewerId: string): Promise<ConversationLink[] | null> {
  const { data, error } = await supabase
    .from("conversation_members")
    .select("conversation_id, conversations(id, kind, title, job_id, gig_id, organisation_id)")
    .eq("profile_id", viewerId);
  if (error) return null;
  const links: ConversationLink[] = [];
  for (const row of (data ?? []) as unknown as Row[]) {
    const conversation = row.conversations as Row | null;
    const id = uuid(conversation?.id);
    const kind = text(conversation?.kind);
    if (!conversation || !id || !kind) continue;
    links.push({
      id,
      kind,
      title: text(conversation.title),
      jobId: uuid(conversation.job_id),
      gigId: uuid(conversation.gig_id),
      organisationId: uuid(conversation.organisation_id),
    });
  }
  return links;
}

function listingFacts(rows: unknown): Map<string, ListingFacts> {
  const facts = new Map<string, ListingFacts>();
  for (const row of (Array.isArray(rows) ? rows : []) as Row[]) {
    const id = uuid(row.id);
    if (!id) continue;
    facts.set(id, {
      id,
      title: text(row.title),
      organisationId: uuid(row.organisation_id),
      closedAt: text(row.closed_at),
      seats: typeof row.seats === "number" ? row.seats : null,
    });
  }
  return facts;
}

async function readJobs(supabase: Supabase, ids: string[]) {
  if (ids.length === 0) return new Map<string, ListingFacts>();
  const { data, error } = await supabase.from("job_posts").select("id, title, organisation_id, closed_at").in("id", ids);
  return error ? new Map<string, ListingFacts>() : listingFacts(data);
}

async function readGigs(supabase: Supabase, ids: string[]) {
  if (ids.length === 0) return new Map<string, ListingFacts>();
  const { data, error } = await supabase.from("gig_posts").select("id, title, organisation_id, closed_at, seats").in("id", ids);
  return error ? new Map<string, ListingFacts>() : listingFacts(data);
}

async function readOrganisations(ids: string[]): Promise<Map<string, OrganisationFacts>> {
  if (ids.length === 0) return new Map();
  const organisations = await getOrganisationsByIds(ids);
  return new Map(
    organisations.map((org) => [
      org.id,
      { id: org.id, name: org.name, href: brandPublicHref(org.passportKind, org.slug), logoPath: org.logoPath },
    ]),
  );
}

/** Context for every thread the viewer belongs to. Null when the links could not be read. */
export async function loadThreadContexts(viewerId: string): Promise<ThreadContexts | null> {
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return null;
    const links = await readLinks(supabase, viewerId);
    if (!links) return null;
    const [jobs, gigs] = await Promise.all([
      readJobs(supabase, unique(links.map((link) => (link.kind === "job" ? link.jobId : null)))),
      readGigs(supabase, unique(links.map((link) => (link.kind === "gig" ? link.gigId : null)))),
    ]);
    const organisations = await readOrganisations(
      unique([
        ...links.map((link) => (link.kind === "organisation" || link.kind === "enquiry" ? link.organisationId : null)),
        ...[...jobs.values(), ...gigs.values()].map((listing) => listing.organisationId),
      ]),
    );
    const contexts: Record<string, ThreadContext> = {};
    const byId: Record<string, ConversationLink> = {};
    for (const link of links) {
      byId[link.id] = link;
      const context = buildThreadContext(link, { jobs, gigs, organisations });
      if (context) contexts[link.id] = context;
    }
    return { contexts, links: byId };
  } catch {
    return null;
  }
}

function applicationSource(link: ConversationLink) {
  if (link.kind === "job" && link.jobId) return { table: "job_applications", column: "job_id", id: link.jobId };
  if (link.kind === "gig" && link.gigId) return { table: "gig_applications", column: "gig_id", id: link.gigId };
  return null;
}

/**
 * The applications behind a job or gig thread that the viewer may read: their own, or, for
 * the hiring team, the other person's. Empty when the read fails.
 */
async function readApplications(
  supabase: Supabase,
  link: ConversationLink,
  ids: string[],
): Promise<Array<{ profileId: string; status: string }>> {
  const listing = applicationSource(link);
  if (!listing || ids.length === 0) return [];
  const { data, error } = await supabase
    .from(listing.table)
    .select("profile_id, status")
    .eq(listing.column, listing.id)
    .in("profile_id", ids);
  if (error) return [];
  const rows: Array<{ profileId: string; status: string }> = [];
  for (const row of (data ?? []) as unknown as Row[]) {
    const profileId = uuid(row.profile_id);
    const status = text(row.status);
    if (profileId && status) rows.push({ profileId, status });
  }
  return rows;
}

/**
 * The open thread's header facts: who the other person is (their headline and one completed
 * check, from their public profile, so a hidden profile shows nothing), the application stage
 * on a job or gig thread, and whether the viewer has blocked them.
 */
export async function loadThreadDetail(
  viewerId: string,
  conversation: ConversationSummary,
  link: ConversationLink | null,
): Promise<ThreadDetail> {
  const peerId = uuid(conversation.peerId);
  const empty: ThreadDetail = { conversationId: conversation.id, trust: null, application: null, blocked: false };
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return empty;
    const [peer, blocked, applications] = await Promise.all([
      peerId ? getProfileById(peerId) : Promise.resolve(null),
      peerId ? viewerBlockedIds() : Promise.resolve([] as string[]),
      link ? readApplications(supabase, link, unique([viewerId, peerId])) : Promise.resolve([]),
    ]);
    const profile = peer?.data ?? null;
    const application: ThreadApplication | null = threadApplication(applications, viewerId, peerId);
    return {
      conversationId: conversation.id,
      trust: profile ? peerTrustLine(profile) : null,
      application,
      blocked: peerId !== null && blocked.includes(peerId),
    };
  } catch {
    return empty;
  }
}
