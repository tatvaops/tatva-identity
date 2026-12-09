import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  emptyMeta,
  getAuthContext,
  itemOk,
  listOk,
  unconfiguredItem,
  unconfiguredList,
  type ItemResult,
  type ListResult,
} from "@/lib/data/query";
import { publicErrorMessage } from "@/lib/public-error";
import { isUuid } from "@/lib/domain/messaging-rules";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import {
  mapHealthToUi,
  sanitizeJournalSearchTerm,
  toSiteJournalProject,
  type FieldNoteView,
  type JournalContributorRow,
  type JournalPerson,
  type MyJournalInvitation,
  type MyJournalItem,
  type SiteJournalEntryRow,
  type SiteJournalProject,
  type SiteJournalRow,
} from "@/lib/domain/site-journal";

const PUBLIC_JOURNAL_CACHE_REVALIDATE = 60;

export type JournalListFilters = {
  q?: string;
  city?: string;
  projectType?: string;
  risk?: "stable" | "watch" | "risk" | "all";
  includeUnpublished?: boolean;
  ownerId?: string;
};

const SITE_JOURNAL_COLUMNS =
  "id, slug, title, description, cover_media, project_type, city, region, budget_range, timeline_start_date, status, health_status, owner_id, tags, visibility, ai_summary, featured, moderation_status, created_at, updated_at";
const SITE_JOURNAL_ENTRY_COLUMNS =
  "id, journal_id, week_number, entry_type, title, content, media, location_city, location_region, location_area, risk_level, tags, ai_insight, related_discussion_ids, created_by, moderation_status, created_at";

function asJournal(row: Record<string, unknown>): SiteJournalRow {
  return row as unknown as SiteJournalRow;
}

function asEntry(row: Record<string, unknown>): SiteJournalEntryRow {
  return row as unknown as SiteJournalEntryRow;
}

type FieldNoteRow = {
  id: string;
  entry_id: string;
  parent_id: string | null;
  author_id: string;
  content: string;
  deleted_at: string | null;
  created_at: string;
};

function rpcRows(data: unknown): Record<string, unknown>[] {
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}

/**
 * Field notes for the given entries. Unlisted journals are link-only: their
 * entries and notes are hidden from table reads by anyone but the owner and
 * contributors, so notes are read through journal_field_notes_for, which
 * returns notes for any journal the caller could open by slug (and never for
 * restricted entries or private journals of other people).
 */
async function fieldNoteRows(entryIds: string[]): Promise<{ rows: FieldNoteRow[]; error: string | null }> {
  if (entryIds.length === 0) return { rows: [], error: null };
  const supabase = await createServerSupabase();
  if (!supabase) return { rows: [], error: null };
  const { data, error } = await supabase.rpc("journal_field_notes_for", { p_entry_ids: entryIds });
  if (error) return { rows: [], error: publicErrorMessage(error.message) };
  return { rows: rpcRows(data) as unknown as FieldNoteRow[], error: null };
}

function withoutParentId(note: {
  id: string;
  author_name: string;
  content: string;
  identity_key: string;
  created_at: string;
  deleted: boolean;
  parent_id: string | null;
}) {
  return {
    id: note.id,
    author_name: note.author_name,
    content: note.content,
    identity_key: note.identity_key,
    created_at: note.created_at,
    deleted: note.deleted,
    replies: [] as FieldNoteView[],
  };
}

async function peopleByIds(
  ids: string[],
  supabaseClient?: SupabaseClient | null,
): Promise<Record<string, JournalPerson>> {
  const unique = [...new Set(ids.filter((id) => isUuid(id)))];
  if (unique.length === 0) return {};
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return {};
  const { data } = await supabase.from("public_profiles").select("id, full_name, handle, occupation_mode").in("id", unique);
  const map: Record<string, JournalPerson> = {};
  for (const row of data ?? []) {
    map[row.id] = {
      name: row.full_name,
      href: row.handle ? personPublicHref(row.handle, row.occupation_mode) : null,
    };
  }
  return map;
}

const CONTRIBUTOR_COLUMNS = "profile_id, role, badge, status, created_at";

/**
 * Contributor rows the viewer may read: accepted contributors of a journal they
 * can open, their own row, and (for the owner) open invitations.
 */
async function contributorRows(journalId: string): Promise<{ rows: JournalContributorRow[]; error: string | null }> {
  const supabase = await createServerSupabase();
  if (!supabase) return { rows: [], error: null };
  const { data, error } = await supabase
    .from("site_journal_contributors")
    .select(CONTRIBUTOR_COLUMNS)
    .eq("journal_id", journalId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return { rows: [], error: publicErrorMessage(error.message) };
  return { rows: (data ?? []) as unknown as JournalContributorRow[], error: null };
}

/** Journals the signed-in person contributes to (accepted only). */
async function contributedJournalIds(userId: string): Promise<string[]> {
  const supabase = await createServerSupabase();
  if (!supabase || !isUuid(userId)) return [];
  const { data } = await supabase
    .from("site_journal_contributors")
    .select("journal_id")
    .eq("profile_id", userId)
    .eq("status", "accepted")
    .limit(200);
  return (data ?? []).map((row) => row.journal_id as string).filter((id) => isUuid(id));
}

/** PostgREST filter for "owned by me or contributed to by me". Ids are validated UUIDs. */
function ownOrContributedFilter(userId: string, journalIds: string[]) {
  return journalIds.length > 0 ? `owner_id.eq.${userId},id.in.(${journalIds.join(",")})` : `owner_id.eq.${userId}`;
}

function countRootNotes(rows: FieldNoteRow[]) {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (row.deleted_at || row.parent_id) continue;
    counts[row.entry_id] = (counts[row.entry_id] ?? 0) + 1;
  }
  return counts;
}

async function noteCountsForEntries(entryIds: string[], viaLink = false, supabaseClient?: SupabaseClient | null) {
  const counts: Record<string, number> = {};
  if (entryIds.length === 0) return { counts, error: null as string | null };
  if (viaLink) {
    const notes = await fieldNoteRows(entryIds);
    return { counts: countRootNotes(notes.rows), error: notes.error };
  }
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return { counts, error: null as string | null };
  const { data, error } = await supabase
    .from("site_journal_field_notes")
    .select("entry_id")
    .in("entry_id", entryIds)
    .is("deleted_at", null)
    .is("parent_id", null);
  if (error) return { counts, error: publicErrorMessage(error.message) };
  for (const row of data ?? []) {
    counts[row.entry_id] = (counts[row.entry_id] ?? 0) + 1;
  }
  return { counts, error: null as string | null };
}

async function loadEntries(journalIds: string[], supabaseClient?: SupabaseClient | null) {
  if (journalIds.length === 0) return { entries: [] as SiteJournalEntryRow[], error: null as string | null };
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return { entries: [], error: null as string | null };
  const { data, error } = await supabase
    .from("site_journal_entries")
    .select(SITE_JOURNAL_ENTRY_COLUMNS)
    .in("journal_id", journalIds)
    .order("week_number", { ascending: false })
    .limit(500);
  if (error) return { entries: [], error: publicErrorMessage(error.message) };
  return { entries: (data ?? []).map((row) => asEntry(row as Record<string, unknown>)), error: null as string | null };
}

/** Entries of one journal opened by slug (unlisted ones included) via journal_entries_for. */
async function loadEntriesViaLink(journalId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return { entries: [] as SiteJournalEntryRow[], error: null as string | null };
  const { data, error } = await supabase.rpc("journal_entries_for", { p_journal_id: journalId });
  if (error) return { entries: [] as SiteJournalEntryRow[], error: publicErrorMessage(error.message) };
  return { entries: rpcRows(data).map(asEntry), error: null as string | null };
}

function matchesRisk(journal: SiteJournalRow, risk?: JournalListFilters["risk"]) {
  if (!risk || risk === "all") return true;
  return mapHealthToUi(journal.health_status) === risk;
}

export async function listSiteJournals(
  filters: JournalListFilters = {},
  supabaseClient?: SupabaseClient | null,
): Promise<ListResult<SiteJournalProject>> {
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return unconfiguredList();
  try {
    // Anon / cached public lists never need session; skip auth round-trip.
    const session = supabaseClient ? { userId: null as string | null } : await getAuthContext();
    let query = supabase.from("site_journals").select(SITE_JOURNAL_COLUMNS).order("updated_at", { ascending: false }).limit(80);
    // Only your own journals (owned, or contributed to after accepting an
    // invitation) include drafts and unlisted ones. Listing someone else's by
    // ownerId used to reveal their unlisted (link-only) journals.
    if (!filters.includeUnpublished) {
      query = query.eq("status", "published").eq("visibility", "public");
    } else if (session.userId && isUuid(session.userId) && (!filters.ownerId || filters.ownerId === session.userId)) {
      query = query.or(ownOrContributedFilter(session.userId, await contributedJournalIds(session.userId)));
    } else {
      query = query.eq("status", "published").eq("visibility", "public");
    }
    if (filters.city) query = query.eq("city", filters.city);
    if (filters.projectType) query = query.eq("project_type", filters.projectType);
    if (filters.q) {
      const q = sanitizeJournalSearchTerm(filters.q);
      if (q) query = query.or(`title.ilike.%${q}%,city.ilike.%${q}%,description.ilike.%${q}%`);
    }
    const { data, error } = await query;
    if (error) return { data: [], meta: emptyMeta(publicErrorMessage(error.message)) };
    const journals = (data ?? []).map((row) => asJournal(row as Record<string, unknown>)).filter((row) => matchesRisk(row, filters.risk));
    // Soft-fail enrichment: a journals list must still render when entries/notes
    // are unavailable (never wipe a working primary query into "Couldn't load").
    const entriesResult = await loadEntries(
      journals.map((row) => row.id),
      supabase,
    );
    const entries = entriesResult.entries;
    const notesResult = entriesResult.error
      ? { counts: {} as Record<string, number>, error: null as string | null }
      : await noteCountsForEntries(
          entries.map((row) => row.id),
          false,
          supabase,
        );
    const notes = notesResult.counts;
    const people = await peopleByIds(
      [...journals.map((row) => row.owner_id), ...entries.map((row) => row.created_by)],
      supabase,
    );
    return listOk(
      journals.map((journal) =>
        toSiteJournalProject({
          journal,
          entries: entries.filter((entry) => entry.journal_id === journal.id),
          noteCounts: notes,
          people,
          viewerId: session.userId,
        }),
      ),
    );
  } catch {
    return { data: [], meta: emptyMeta(publicErrorMessage()) };
  }
}

export async function getSiteJournalBySlug(slug: string, includeUnpublished = false): Promise<ItemResult<SiteJournalProject>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  const session = await getAuthContext();
  const { data, error } = await supabase.from("site_journals").select(SITE_JOURNAL_COLUMNS).eq("slug", slug).maybeSingle();
  if (error) return { data: null, meta: emptyMeta(publicErrorMessage(error.message)) };
  let journalRow = data as Record<string, unknown> | null;
  // Table reads only show public journals to outsiders. An unlisted (link-only)
  // journal is still readable by whoever holds its slug, through the RPC.
  const viaLink = !journalRow;
  if (!journalRow) {
    const linked = await supabase.rpc("journal_get_by_slug", { p_slug: slug });
    if (linked.error) return { data: null, meta: emptyMeta(publicErrorMessage(linked.error.message)) };
    journalRow = rpcRows(linked.data)[0] ?? null;
  }
  if (!journalRow) return itemOk<SiteJournalProject>(null);
  const journal = asJournal(journalRow);
  if (!includeUnpublished && journal.status !== "published" && journal.owner_id !== session.userId) {
    return itemOk<SiteJournalProject>(null);
  }
  const entriesResult = viaLink ? await loadEntriesViaLink(journal.id) : await loadEntries([journal.id]);
  if (entriesResult.error) return { data: null, meta: emptyMeta(entriesResult.error) };
  const notesResult = await noteCountsForEntries(entriesResult.entries.map((row) => row.id), viaLink);
  if (notesResult.error) return { data: null, meta: emptyMeta(notesResult.error) };
  const entries = entriesResult.entries;
  const notes = notesResult.counts;
  // Link-only readers cannot list contributors; they see the owner only.
  const contributors = viaLink ? { rows: [] as JournalContributorRow[], error: null } : await contributorRows(journal.id);
  if (contributors.error) return { data: null, meta: emptyMeta(contributors.error) };
  const [people, similar] = await Promise.all([
    peopleByIds([journal.owner_id, ...entries.map((row) => row.created_by), ...contributors.rows.map((row) => row.profile_id)]),
    listRelatedSiteJournals({ city: journal.city, projectType: journal.project_type, excludeId: journal.id }),
  ]);
  return itemOk(
    toSiteJournalProject({
      journal,
      entries,
      noteCounts: notes,
      people,
      viewerId: session.userId,
      similarSlugs: similar.map((row) => row.slug),
      contributorRows: contributors.rows,
    }),
  );
}

/**
 * The signed-in member's own journals: owned, or contributed to after accepting
 * an invitation, in any status (drafts, in review, published, archived).
 */
export async function listMyJournals(): Promise<ListResult<MyJournalItem>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const session = await getAuthContext();
  if (!session.userId || !isUuid(session.userId)) return listOk([]);
  const contributed = await contributedJournalIds(session.userId);
  const { data, error } = await supabase
    .from("site_journals")
    .select("id, slug, title, status, visibility, moderation_status, owner_id, city, updated_at")
    .or(ownOrContributedFilter(session.userId, contributed))
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) return { data: [], meta: emptyMeta(publicErrorMessage(error.message)) };
  return listOk(
    (data ?? []).map((row) => ({
      id: row.id as string,
      slug: row.slug as string,
      title: row.title as string,
      status: row.status as MyJournalItem["status"],
      visibility: row.visibility as MyJournalItem["visibility"],
      moderationStatus: row.moderation_status as MyJournalItem["moderationStatus"],
      role: row.owner_id === session.userId ? "owner" : "contributor",
      city: (row.city as string | null) ?? "",
      updatedAt: row.updated_at as string,
    })),
  );
}

/** Open invitations to contribute, for the signed-in member. */
export async function listMyJournalInvitations(): Promise<ListResult<MyJournalInvitation>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const session = await getAuthContext();
  if (!session.userId) return listOk([]);
  const { data, error } = await supabase.rpc("journal_my_invitations");
  if (error) return { data: [], meta: emptyMeta(publicErrorMessage(error.message)) };
  return listOk(
    rpcRows(data).map((row) => ({
      journalId: String(row.journal_id),
      slug: String(row.slug),
      title: String(row.title),
      status: row.status as MyJournalInvitation["status"],
      ownerName: typeof row.owner_name === "string" && row.owner_name ? row.owner_name : "A member",
      role: typeof row.role === "string" ? row.role : null,
      invitedAt: String(row.invited_at),
    })),
  );
}

export async function listRelatedSiteJournals(input: {
  city?: string | null;
  projectType?: string | null;
  tags?: string[];
  excludeId?: string;
}): Promise<SiteJournalRow[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  let query = supabase.from("site_journals").select("id, slug, title, city, project_type, tags, status, visibility").eq("status", "published").eq("visibility", "public").limit(8);
  if (input.city) query = query.eq("city", input.city);
  const { data } = await query;
  return (data ?? [])
    .map((row) => asJournal(row as Record<string, unknown>))
    .filter((row) => row.id !== input.excludeId)
    .slice(0, 4);
}

export async function getSiteJournalFacets() {
  const listed = await listSiteJournals();
  const cities = [...new Set(listed.data.map((row) => row.city).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const types = [...new Set(listed.data.map((row) => row.projectType).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return { cities, types, meta: listed.meta };
}

export async function getProjectsMarketPulse() {
  const listed = await listSiteJournals();
  const watch = listed.data.filter((row) => row.health === "watch").length;
  const risk = listed.data.filter((row) => row.health === "risk").length;
  return {
    published: listed.data.length,
    watch,
    risk,
    cities: new Set(listed.data.map((row) => row.city).filter(Boolean)).size,
    meta: listed.meta,
  };
}

function journalMatchesFilters(journal: SiteJournalProject, filters: JournalListFilters) {
  if (filters.city && journal.city !== filters.city) return false;
  if (filters.projectType && journal.projectType !== filters.projectType) return false;
  if (filters.risk && filters.risk !== "all" && journal.health !== filters.risk) return false;
  if (filters.q) {
    const q = sanitizeJournalSearchTerm(filters.q).toLowerCase();
    if (!q) return true;
    const hay = `${journal.title} ${journal.city} ${journal.description ?? ""}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

/**
 * Public journals directory: one cached primary fetch, filter/facets in memory.
 * Avoids the old double listSiteJournals waterfall (2× journals + entries + notes).
 */
export async function getSiteJournalDirectory(filters: JournalListFilters = {}) {
  const all = await getCachedSiteJournals();
  if (all.meta.error && all.data.length === 0) {
    return {
      journals: all,
      facets: { cities: [] as string[], types: [] as string[] },
      pulse: { published: 0, watch: 0, risk: 0, cities: 0 },
      meta: all.meta,
    };
  }
  const filtered = all.data.filter((row) => journalMatchesFilters(row, filters));
  const cities = [...new Set(all.data.map((row) => row.city).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const types = [...new Set(all.data.map((row) => row.projectType).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return {
    journals: { data: filtered, meta: all.meta },
    facets: { cities, types },
    pulse: {
      published: all.data.length,
      watch: all.data.filter((row) => row.health === "watch").length,
      risk: all.data.filter((row) => row.health === "risk").length,
      cities: new Set(all.data.map((row) => row.city).filter(Boolean)).size,
    },
    meta: all.meta,
  };
}

/** Cookie-less cached public journals list. */
export function getCachedSiteJournals(): Promise<ListResult<SiteJournalProject>> {
  return unstable_cache(
    async () => {
      const supabase = createAnonSupabase();
      if (!supabase) return unconfiguredList<SiteJournalProject>();
      return listSiteJournals({}, supabase);
    },
    ["site-journals-public"],
    { revalidate: PUBLIC_JOURNAL_CACHE_REVALIDATE, tags: ["site-journals-public"] },
  )();
}

export async function listFieldNotes(entryId: string): Promise<ListResult<FieldNoteView>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  if (!isUuid(entryId)) return listOk([]);
  const { rows, error } = await fieldNoteRows([entryId]);
  if (error) return { data: [], meta: emptyMeta(error) };
  const people = await peopleByIds(rows.map((row) => row.author_id));
  const notes = rows.map((row) => ({
    id: row.id,
    author_name: row.deleted_at ? "Removed" : people[row.author_id]?.name ?? "Member",
    content: row.deleted_at ? "This field note was removed." : row.content,
    identity_key: row.author_id,
    created_at: row.created_at,
    deleted: Boolean(row.deleted_at),
    parent_id: row.parent_id,
  }));
  const roots = notes.filter((note) => !note.parent_id).map((note) => ({
    ...withoutParentId(note),
    replies: notes.filter((child) => child.parent_id === note.id).map(withoutParentId),
  }));
  return listOk(roots);
}

export async function listFieldNotesByEntries(entryIds: string[]) {
  const grouped: Record<string, FieldNoteView[]> = {};
  for (const id of entryIds) grouped[id] = [];
  const validIds = entryIds.filter(isUuid);
  if (validIds.length === 0) return grouped;
  const { rows } = await fieldNoteRows(validIds);
  const people = await peopleByIds(rows.map((row) => row.author_id));
  const notes = rows.map((row) => ({
    id: row.id,
    entryId: row.entry_id,
    author_name: row.deleted_at ? "Removed" : people[row.author_id]?.name ?? "Member",
    content: row.deleted_at ? "This field note was removed." : row.content,
    identity_key: row.author_id,
    created_at: row.created_at,
    deleted: Boolean(row.deleted_at),
    parent_id: row.parent_id,
  }));
  for (const note of notes.filter((row) => !row.parent_id)) {
    grouped[note.entryId] = grouped[note.entryId] ?? [];
    grouped[note.entryId].push({
      id: note.id,
      author_name: note.author_name,
      content: note.content,
      identity_key: note.identity_key,
      created_at: note.created_at,
      deleted: note.deleted,
      replies: notes
        .filter((child) => child.parent_id === note.id)
        .map((child) => ({
          id: child.id,
          author_name: child.author_name,
          content: child.content,
          identity_key: child.identity_key,
          created_at: child.created_at,
          deleted: child.deleted,
          replies: [],
        })),
    });
  }
  return grouped;
}
