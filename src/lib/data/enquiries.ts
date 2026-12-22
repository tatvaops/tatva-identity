import { cache } from "react";
import { unstable_cache } from "next/cache";
import { isOnOrganisationTeam, resolveOrgRecipient } from "@/lib/actions/org-recipient";
import { getOrganisationsByIds, idListFilter, viewerBlockedIds } from "@/lib/data/network";
import { isUuidSyntax } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import {
  ENQUIRIES_FEATURE,
  ENQUIRIES_TABLE,
  isEnquiryAsk,
  isEnquiryBudget,
  isEnquiryReplyVia,
  isEnquiryStatus,
  isEnquiryTiming,
  ownerReplyMedian,
  PERSON_CALLBACK_FEATURE,
  REPLY_TIME_FEATURE,
  REPLY_WINDOW_DAYS,
  replyTimeBucket,
  replyTimeLine,
  type EnquiryAsk,
  type EnquiryBudget,
  type EnquiryReplyVia,
  type EnquiryStatus,
  type EnquiryTarget,
  type EnquiryTargetKind,
  type EnquiryTiming,
} from "@/lib/domain/enquiry";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { isFeatureEnabled } from "@/lib/features/flags";
import { tableReady } from "@/lib/features/table-ready";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * Enquiries: reads for request buttons, /enquiries, the request card in
 * /messages and the owner strip on business pages.
 *
 * Nothing of this shows until the switch is on AND the table exists
 * (supabase/migrations/20261223100000_enquiries.sql), probed with the cached,
 * fail-closed tableReady(). Until then the loaders return null or "off" and
 * pages look exactly as they did, earlier contact dialog included.
 *
 * Every read goes through the member's own client: row level security shows a
 * request only to the two people involved. The public reply time is a median
 * from enquiry_reply_median, which gives away no counts or rows.
 */

/** Switch on and table there. Memoised per request; fails closed. */
export const enquiriesReady = cache(async function enquiriesReady(): Promise<boolean> {
  try {
    if (!(await isFeatureEnabled(ENQUIRIES_FEATURE))) return false;
    return await tableReady(ENQUIRIES_TABLE);
  } catch {
    return false;
  }
});

/** The structured request sheet is on for this kind of page: switches on and table there. Fails closed. */
export const enquiriesEnabled = cache(async function enquiriesEnabled(kind: EnquiryTargetKind): Promise<boolean> {
  try {
    if (!(await enquiriesReady())) return false;
    return kind === "profile" ? await isFeatureEnabled(PERSON_CALLBACK_FEATURE) : true;
  } catch {
    return false;
  }
});

/* --------------------------------------------------------------- reply time */

/** A missing function (migration not applied, or PostgREST not reloaded) is "no figure", and is cached. */
function functionMissing(error: { code?: string | null }) {
  return error.code === "42883" || error.code === "PGRST202";
}

const readReplyMedian = unstable_cache(
  async (kind: EnquiryTargetKind, id: string): Promise<number | null> => {
    const supabase = createAnonSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase.rpc("enquiry_reply_median", { p_kind: kind, p_id: id });
    if (error) {
      if (functionMissing(error)) return null;
      // Not stored: the next request tries again.
      throw new Error(`enquiry_reply_median failed: ${error.message}`);
    }
    return typeof data === "number" && Number.isFinite(data) ? data : null;
  },
  ["enquiry-reply-median"],
  { revalidate: 600, tags: ["enquiry-reply-time"] },
);

/** The public median seconds to a first reply, only from real first replies; null otherwise or on any failure. */
export const getReplySeconds = cache(async function getReplySeconds(kind: EnquiryTargetKind, id: string): Promise<number | null> {
  if (!isUuidSyntax(id) || isDemoRecordId(id)) return null;
  try {
    if (!(await isFeatureEnabled(REPLY_TIME_FEATURE))) return null;
    if (!(await enquiriesReady())) return null;
    return await readReplyMedian(kind, id);
  } catch {
    return null;
  }
});

/* --------------------------------------------------------- page-level reads */

export type OpenEnquiry = Readonly<{ id: string; conversationId: string; status: EnquiryStatus }>;

function targetColumn(kind: EnquiryTargetKind) {
  return kind === "organisation" ? "organisation_id" : "profile_id";
}

/** The viewer's own request to this page that is still open, or null (also when unknown). */
export async function getOpenEnquiry(viewerId: string, target: EnquiryTarget): Promise<OpenEnquiry | null> {
  if (!isUuidSyntax(viewerId) || !isUuidSyntax(target.id)) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("enquiries")
    .select("id, conversation_id, status")
    .eq("sender_id", viewerId)
    .eq(targetColumn(target.kind), target.id)
    .neq("status", "closed")
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) return null;
  const row = (data ?? [])[0] as { id: string; conversation_id: string; status: string } | undefined;
  if (!row || !isEnquiryStatus(row.status)) return null;
  return { id: row.id, conversationId: row.conversation_id, status: row.status };
}

export type EnquiryOwnerStats = Readonly<{
  /** Requests waiting for a first reply. */
  newCount: number;
  /** Every request this page has brought the viewer. */
  total: number;
  /** Median seconds to a first reply in the last 90 days, by the public rules; null without enough requests. */
  medianSeconds: number | null;
}>;

type SampleRow = { id: string; sender_id: string; created_at: string; first_reply_at: string | null; closed_by: string | null };

/** The recipient's own figures, for one page or (without a target) for everything they receive. Null when a read failed. */
export async function getOwnerEnquiryStats(viewerId: string, target: EnquiryTarget | null): Promise<EnquiryOwnerStats | null> {
  if (!isUuidSyntax(viewerId)) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const since = new Date(Date.now() - REPLY_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
  let freshQuery = supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("recipient_id", viewerId).eq("status", "new");
  let allQuery = supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("recipient_id", viewerId);
  let sampleQuery = supabase
    .from("enquiries")
    .select("id, sender_id, created_at, first_reply_at, closed_by")
    .eq("recipient_id", viewerId)
    .gte("created_at", since);
  if (target) {
    const column = targetColumn(target.kind);
    freshQuery = freshQuery.eq(column, target.id);
    allQuery = allQuery.eq(column, target.id);
    sampleQuery = sampleQuery.eq(column, target.id);
  }
  const [fresh, all, samples] = await Promise.all([freshQuery, allQuery, sampleQuery.limit(1000)]);
  if (fresh.error || all.error || samples.error || fresh.count == null || all.count == null) return null;
  const rows = (samples.data ?? []) as SampleRow[];
  return {
    newCount: fresh.count,
    total: all.count,
    medianSeconds: ownerReplyMedian(
      rows.map((row) => ({
        id: row.id,
        senderId: row.sender_id,
        createdAt: row.created_at,
        firstReplyAt: row.first_reply_at,
        closedBy: row.closed_by,
      })),
    ),
  };
}

/**
 * For the Enquiries link above the inbox: whether the viewer ever sent or
 * received a request, and how many wait for their first reply. Null when
 * either read failed.
 */
export async function enquiryInboxSummary(viewerId: string): Promise<Readonly<{ any: boolean; newCount: number }> | null> {
  if (!isUuidSyntax(viewerId)) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const [fresh, mine] = await Promise.all([
    supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("recipient_id", viewerId).eq("status", "new"),
    supabase.from("enquiries").select("id").or(`sender_id.eq.${viewerId},recipient_id.eq.${viewerId}`).limit(1),
  ]);
  if (fresh.error || fresh.count == null || mine.error) return null;
  return { any: fresh.count > 0 || (mine.data ?? []).length > 0, newCount: fresh.count };
}

type RecipientRoute = { recipientId: string | null; blocked: boolean; onTeam: boolean };

/**
 * Who this page's requests go to (an organisation's creator, else its earliest
 * active owner; a person themself), whether the viewer works for the
 * organisation, and whether the viewer and the recipient have blocked each
 * other. Null when it could not be read: the button then stays as it is and
 * the server decides on send.
 */
async function recipientRoute(viewerId: string, target: EnquiryTarget): Promise<RecipientRoute | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  let recipientId: string | null = target.id;
  let onTeam = false;
  if (target.kind === "organisation") {
    const org = await supabase.from("organisations").select("created_by").eq("id", target.id).maybeSingle();
    if (org.error || !org.data) return null;
    const createdBy = (org.data.created_by as string | null) ?? null;
    const [resolved, team] = await Promise.all([
      resolveOrgRecipient(supabase, target.id, createdBy),
      isOnOrganisationTeam(supabase, viewerId, target.id, createdBy),
    ]);
    if (!resolved.ok || team === null) return null;
    recipientId = resolved.recipientId;
    onTeam = team;
  }
  if (!recipientId || recipientId === viewerId || onTeam) return { recipientId, blocked: false, onTeam };
  const blocked = await supabase.rpc("social_blocked", { a: viewerId, b: recipientId });
  return { recipientId, blocked: !blocked.error && blocked.data === true, onTeam };
}

export type EnquiryPageContext = Readonly<{
  /** The structured request sheet is on for this page. */
  enabled: boolean;
  /** The enquiries table is there, so the open request and counts below are real. */
  ready: boolean;
  /** The viewer's open request to this page: the button reads "Request sent · View". */
  open: OpenEnquiry | null;
  /** "Usually replies within a day", or null. */
  replyTime: string | null;
  /** The same figure as "within a day", for an "At a glance" row; null alike. */
  replyWithin: string | null;
  /** The viewer's own city, to fill "Where". */
  viewerCity: string | null;
  /** The viewer and the person who receives this page's requests have blocked each other (either way). */
  blocked: boolean;
  /** Known to have nobody who receives requests (an organisation without a creator or active owner). */
  noRecipient: boolean;
  /** The signed-in viewer is the person this page's requests go to. */
  isRecipient: boolean;
  /** The signed-in viewer works for the organisation (creator or active member): no request button. */
  onTeam: boolean;
  /**
   * For the person this page's requests go to: their figures, null when they
   * could not be read. Undefined for everyone else, and until the table exists.
   */
  owner?: EnquiryOwnerStats | null;
}>;

export const NO_ENQUIRY_CONTEXT: EnquiryPageContext = {
  enabled: false,
  ready: false,
  open: null,
  replyTime: null,
  replyWithin: null,
  viewerCity: null,
  blocked: false,
  noRecipient: false,
  isRecipient: false,
  onTeam: false,
};

/**
 * Everything a business or person page needs for its request button, in one
 * go: the switches, readiness, who receives the requests, blocks, the viewer's
 * open request, the reply time and, for the recipient, their own figures.
 * Never throws.
 */
export async function getEnquiryPageContext(input: {
  target: EnquiryTarget;
  viewerId: string | null;
  viewerCity?: string | null;
}): Promise<EnquiryPageContext> {
  try {
    if (!isUuidSyntax(input.target.id) || isDemoRecordId(input.target.id)) {
      // Demonstration pages keep their (disabled) button; nothing about them is read.
      const enabled = await enquiriesEnabled(input.target.kind);
      return enabled ? { ...NO_ENQUIRY_CONTEXT, enabled } : NO_ENQUIRY_CONTEXT;
    }
    const [enabled, ready] = await Promise.all([enquiriesEnabled(input.target.kind), enquiriesReady()]);
    if (!enabled) return NO_ENQUIRY_CONTEXT;
    const viewerId = input.viewerId && isUuidSyntax(input.viewerId) ? input.viewerId : null;
    const route = viewerId ? await recipientRoute(viewerId, input.target) : null;
    const isRecipient = Boolean(viewerId && route?.recipientId === viewerId);
    const [open, replySeconds, owner] = await Promise.all([
      ready && viewerId && !isRecipient ? getOpenEnquiry(viewerId, input.target) : Promise.resolve(null),
      getReplySeconds(input.target.kind, input.target.id),
      ready && viewerId && isRecipient ? getOwnerEnquiryStats(viewerId, input.target) : Promise.resolve(undefined),
    ]);
    return {
      enabled,
      ready,
      open,
      replyTime: replyTimeLine(replySeconds),
      replyWithin: replyTimeBucket(replySeconds),
      viewerCity: input.viewerCity?.trim() || null,
      blocked: route?.blocked ?? false,
      noRecipient: route ? route.recipientId === null : false,
      isRecipient,
      onTeam: route?.onTeam ?? false,
      ...(owner === undefined ? {} : { owner }),
    };
  } catch {
    return NO_ENQUIRY_CONTEXT;
  }
}

/* ------------------------------------------------------------------- lists */

export type EnquiryParty = Readonly<{
  id: string;
  name: string;
  avatarPath: string | null;
  /** Their public page; null when it is hidden or unreadable. */
  href: string | null;
  /** Square for a business. */
  square: boolean;
}>;

export type EnquiryListRow = Readonly<{
  id: string;
  conversationId: string;
  /** Received: the viewer is the recipient. Sent: the viewer asked. */
  side: "received" | "sent";
  status: EnquiryStatus;
  ask: EnquiryAsk;
  need: string;
  city: string | null;
  timing: EnquiryTiming;
  budget: EnquiryBudget | null;
  replyVia: EnquiryReplyVia;
  /** Shared only when the buyer chose a call or WhatsApp. */
  phone: string | null;
  note: string | null;
  createdAt: string;
  firstReplyAt: string | null;
  closedAt: string | null;
  /** Who closed it: "you", "them", or null while open. */
  closedBy: "you" | "them" | null;
  /** The person on the other side: the buyer for a received request, the page for a sent one. */
  party: EnquiryParty;
  /** The organisation a request was sent to, when it was; null for a person's page. */
  organisation: Readonly<{ id: string; name: string; href: string | null }> | null;
}>;

export type EnquiryListLoad = Readonly<{ rows: EnquiryListRow[]; failed: boolean }>;

type EnquiryRecord = {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  organisation_id: string | null;
  profile_id: string | null;
  ask: string;
  need: string;
  city: string | null;
  timing: string;
  budget_band: string | null;
  reply_via: string;
  callback_phone: string | null;
  note: string | null;
  status: string;
  first_reply_at: string | null;
  closed_at: string | null;
  closed_by: string | null;
  created_at: string;
};

const ENQUIRY_COLUMNS =
  "id, conversation_id, sender_id, recipient_id, organisation_id, profile_id, ask, need, city, timing, budget_band, reply_via, callback_phone, note, status, first_reply_at, closed_at, closed_by, created_at";

type ProfileFace = { id: string; handle: string; full_name: string | null; avatar_path: string | null; occupation_mode: string | null };

async function readProfiles(ids: string[]): Promise<Map<string, ProfileFace>> {
  const unique = [...new Set(ids.filter(isUuidSyntax))];
  if (unique.length === 0) return new Map();
  const supabase = await createServerSupabase();
  if (!supabase) return new Map();
  const { data } = await supabase
    .from("public_profiles")
    .select("id, handle, full_name, avatar_path, occupation_mode")
    .in("id", unique);
  return new Map(((data ?? []) as ProfileFace[]).map((row) => [row.id, row]));
}

function personParty(id: string, face: ProfileFace | undefined): EnquiryParty {
  // A hidden or removed profile is not readable: shown without a name or link.
  if (!face) return { id, name: "A member", avatarPath: null, href: null, square: false };
  return {
    id,
    name: face.full_name?.trim() || "A member",
    avatarPath: face.avatar_path,
    href: face.handle ? personPublicHref(face.handle, face.occupation_mode) : null,
    square: false,
  };
}

function mapRow(
  row: EnquiryRecord,
  viewerId: string,
  side: "received" | "sent",
  profiles: Map<string, ProfileFace>,
  organisations: Map<string, { id: string; name: string; href: string | null; logoPath: string | null }>,
): EnquiryListRow | null {
  if (!isEnquiryStatus(row.status) || !isEnquiryAsk(row.ask) || !isEnquiryTiming(row.timing) || !isEnquiryReplyVia(row.reply_via)) {
    return null;
  }
  const org = row.organisation_id ? organisations.get(row.organisation_id) ?? null : null;
  let party: EnquiryParty;
  if (side === "received") {
    party = personParty(row.sender_id, profiles.get(row.sender_id));
  } else if (row.organisation_id) {
    party = org
      ? { id: org.id, name: org.name, avatarPath: org.logoPath, href: org.href, square: true }
      : { id: row.organisation_id, name: "An organisation", avatarPath: null, href: null, square: true };
  } else {
    party = personParty(row.recipient_id, profiles.get(row.recipient_id));
  }
  return {
    id: row.id,
    conversationId: row.conversation_id,
    side,
    status: row.status,
    ask: row.ask,
    need: row.need,
    city: row.city,
    timing: row.timing,
    budget: isEnquiryBudget(row.budget_band) ? row.budget_band : null,
    replyVia: row.reply_via,
    phone: row.callback_phone,
    note: row.note,
    createdAt: row.created_at,
    firstReplyAt: row.first_reply_at,
    closedAt: row.closed_at,
    closedBy: row.status === "closed" ? (row.closed_by === viewerId ? "you" : "them") : null,
    party,
    organisation: org ? { id: org.id, name: org.name, href: org.href } : row.organisation_id ? { id: row.organisation_id, name: "An organisation", href: null } : null,
  };
}

async function enrich(rows: EnquiryRecord[], viewerId: string, side: "received" | "sent"): Promise<EnquiryListRow[]> {
  const personIds = rows.map((row) => (side === "received" ? row.sender_id : row.organisation_id ? null : row.recipient_id));
  const orgIds = rows.map((row) => row.organisation_id).filter((id): id is string => Boolean(id));
  const [profiles, orgs, blocked] = await Promise.all([
    readProfiles(personIds.filter((id): id is string => Boolean(id))),
    orgIds.length > 0 ? getOrganisationsByIds(orgIds) : Promise.resolve([]),
    viewerBlockedIds(),
  ]);
  const organisations = new Map(
    orgs.map((org) => [org.id, { id: org.id, name: org.name, logoPath: org.logoPath, href: brandPublicHref(org.passportKind, org.slug) }]),
  );
  const hidden = new Set(blocked);
  return rows
    .filter((row) => !hidden.has(side === "received" ? row.sender_id : row.recipient_id))
    .map((row) => mapRow(row, viewerId, side, profiles, organisations))
    .filter((row): row is EnquiryListRow => row !== null);
}

const LIST_LIMIT = 100;

/** Requests the viewer received, newest first, optionally one status or one organisation. */
export async function listReceivedEnquiries(
  viewerId: string,
  filter: { status?: EnquiryStatus | null; organisationId?: string | null } = {},
): Promise<EnquiryListLoad> {
  const supabase = await createServerSupabase();
  if (!supabase || !isUuidSyntax(viewerId)) return { rows: [], failed: true };
  let query = supabase.from("enquiries").select(ENQUIRY_COLUMNS).eq("recipient_id", viewerId);
  if (filter.status) query = query.eq("status", filter.status);
  if (filter.organisationId && isUuidSyntax(filter.organisationId)) query = query.eq("organisation_id", filter.organisationId);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(LIST_LIMIT);
  if (error) return { rows: [], failed: true };
  return { rows: await enrich((data ?? []) as EnquiryRecord[], viewerId, "received"), failed: false };
}

/** Requests the viewer sent, newest first. */
export async function listSentEnquiries(viewerId: string): Promise<EnquiryListLoad> {
  const supabase = await createServerSupabase();
  if (!supabase || !isUuidSyntax(viewerId)) return { rows: [], failed: true };
  const { data, error } = await supabase
    .from("enquiries")
    .select(ENQUIRY_COLUMNS)
    .eq("sender_id", viewerId)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) return { rows: [], failed: true };
  return { rows: await enrich((data ?? []) as EnquiryRecord[], viewerId, "sent"), failed: false };
}

export type ReceivedCounts = Readonly<{ new: number; replied: number; closed: number }>;

/**
 * Exact counts by status for the received list's chips, leaving out people the
 * viewer blocked (the list leaves them out too). Null when any read failed.
 */
export async function countReceivedByStatus(viewerId: string, organisationId?: string | null): Promise<ReceivedCounts | null> {
  const supabase = await createServerSupabase();
  if (!supabase || !isUuidSyntax(viewerId)) return null;
  const blocked = idListFilter(await viewerBlockedIds());
  const count = (status: EnquiryStatus) => {
    let query = supabase
      .from("enquiries")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", viewerId)
      .eq("status", status);
    if (organisationId && isUuidSyntax(organisationId)) query = query.eq("organisation_id", organisationId);
    if (blocked) query = query.not("sender_id", "in", blocked);
    return query;
  };
  const [fresh, replied, closed] = await Promise.all([count("new"), count("replied"), count("closed")]);
  if (fresh.error || replied.error || closed.error || fresh.count == null || replied.count == null || closed.count == null) return null;
  return { new: fresh.count, replied: replied.count, closed: closed.count };
}

/** The organisations the viewer receives requests for, for the filter. Empty when there is one or none. */
export async function receivedOrganisations(viewerId: string): Promise<Array<{ id: string; name: string }>> {
  const supabase = await createServerSupabase();
  if (!supabase || !isUuidSyntax(viewerId)) return [];
  const { data, error } = await supabase
    .from("enquiries")
    .select("organisation_id")
    .eq("recipient_id", viewerId)
    .not("organisation_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return [];
  const ids = [...new Set(((data ?? []) as { organisation_id: string | null }[]).map((row) => row.organisation_id).filter(isUuidSyntax))];
  if (ids.length < 2) return [];
  const orgs = await getOrganisationsByIds(ids);
  return orgs.map((org) => ({ id: org.id, name: org.name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** The request behind one conversation, for the card above the thread. Null when there is none or it is unknown. */
export async function getConversationEnquiry(viewerId: string, conversationId: string): Promise<EnquiryListRow | null> {
  const supabase = await createServerSupabase();
  if (!supabase || !isUuidSyntax(viewerId) || !isUuidSyntax(conversationId)) return null;
  const { data, error } = await supabase
    .from("enquiries")
    .select(ENQUIRY_COLUMNS)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) return null;
  const row = (data ?? [])[0] as EnquiryRecord | undefined;
  if (!row) return null;
  const side = row.recipient_id === viewerId ? "received" : row.sender_id === viewerId ? "sent" : null;
  if (!side) return null;
  const [mapped] = await enrich([row], viewerId, side);
  return mapped ?? null;
}
