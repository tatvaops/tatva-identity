import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { conversationIdentity, isOrganisationThread } from "@/lib/domain/conversation-identity";
import { completedCheck, credentialState, isDemoRecordId } from "@/lib/domain/demo";
import { enquiryDisplayBody } from "@/lib/domain/enquiry";
import { parseProjectStatus } from "@/lib/domain/project-directory";
import { UNNAMED_PROFILE_FILTER } from "@/lib/domain/unnamed-profile";
import {
  firstParam,
  isPastEndError,
  pastEndTotal,
  recoverFailedRead,
  sanitizeFilter,
  throwOnFailedRead,
} from "@/lib/data/list-guards";
import { trackEvent } from "@/lib/actions/notify";
import { logEvent } from "@/lib/observability/log";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";
import {
  mapCert,
  mapExperience,
  mapGig,
  mapJob,
  mapOrganisation,
  mapPost,
  mapProject,
  mapPublicProfile,
  mapSkill,
  inferPassportKind,
  ORGANISATION_GRANTED_COLUMNS,
  ORGANISATION_OWNER_COLUMNS,
  ORGANISATION_SAFE_COLUMNS,
} from "@/lib/data/mappers";
import {
  itemFail,
  itemMissing,
  itemOk,
  listFail,
  listOk,
  pageRange,
  unconfiguredItem,
  unconfiguredList,
  getAuthContext,
  isUuidSyntax,
  type ItemResult,
  type ListResult,
} from "@/lib/data/query";
import { rankGigs, rankJobs, rankOrganisations, rankPeople, rankProjects } from "@/lib/domain/search-rank";
import type {
  ConversationSummary,
  Experience,
  GigPost,
  JobPost,
  ListOptions,
  MessageRow,
  NetworkProject,
  NotificationRow,
  OccupationMode,
  OrgCredential,
  OrgService,
  Organisation,
  Post,
  PostComment,
  ProfileCertification,
  ProfileSkill,
  PublicProfile,
  RecommendationRow,
  ReviewRow,
  SkillCatalogItem,
} from "@/lib/types/identity";

export type PeopleFilters = {
  query?: string;
  city?: string;
  availability?: string;
  organisationId?: string;
  skill?: string;
  trade?: string;
  /** Only these occupations (applied in the query, so counts and pages are right). */
  occupationModes?: readonly OccupationMode[];
  /** Never return these people (for example the viewer and people they are connected to). */
  excludeIds?: readonly string[];
};

export type PeopleListOptions = ListOptions & {
  /** "name" (default, stable A-Z with id tiebreak) or "recent" (recently updated first). */
  order?: "name" | "recent";
  /** Exact total for pagination. Off for rails and suggestion pools that never paginate. */
  withCount?: boolean;
};

/** Occupations listed on /professionals and /gig-workers. */
export const PROFESSIONAL_OCCUPATIONS: readonly OccupationMode[] = ["white_collar", "freelancer"];
export const GIG_OCCUPATIONS: readonly OccupationMode[] = ["blue_collar", "contractor"];

/**
 * People the signed-in viewer has blocked, once per render. Row Level Security
 * (blocks_own: blocker_id = auth.uid()) returns only the caller's own blocks,
 * so no user id or extra Auth round trip is needed. A signed-out visitor has
 * blocked nobody, so nothing is read for them: the session cookie only decides
 * whether to ask, never what may be seen. Who blocked the viewer is not visible
 * here; that direction is enforced by the database on writes.
 */
export const viewerBlockedIds = cache(async function viewerBlockedIds(): Promise<string[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return [];
  const { data, error } = await supabase.from("profile_blocks").select("blocked_id").limit(1000);
  if (error) return [];
  return (data ?? []).map((row) => row.blocked_id as string).filter(isUuidSyntax);
});

/** PostgREST `not.in` list for ids that are already known to be UUIDs. */
export function idListFilter(ids: readonly string[]) {
  const safe = [...new Set(ids.filter(isUuidSyntax))];
  return safe.length > 0 ? `(${safe.join(",")})` : null;
}

export type ConnectionState = "connect" | "pending" | "incoming" | "connected";
/** The signed-in person's connections and open requests, by the other person's id. */
export type ViewerConnections = Record<string, ConnectionState>;

const NETWORK_PROJECT_COLUMNS =
  "id, slug, name, summary, project_type, status, city, locality, verified, client_organisation_id, main_contractor_id, cover_image_url, youtube_url, value_label, duration_label, qc_notes, testimonial";

async function profileIdsForSkill(supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>, needle: string) {
  const [{ data: catalog }, { data: facts }] = await Promise.all([
    supabase.from("skills").select("id").or(`name.ilike.%${needle}%,category.ilike.%${needle}%`),
    supabase.from("skill_passport_facts").select("profile_id").ilike("skill_name", `%${needle}%`),
  ]);
  const skillIds = (catalog ?? []).map((row) => row.id as string);
  const fromFacts = (facts ?? []).map((row) => row.profile_id as string);
  if (skillIds.length === 0) return [...new Set(fromFacts)];
  const { data: linked } = await supabase.from("profile_skills").select("profile_id").in("skill_id", skillIds.slice(0, 400));
  return [...new Set([...(linked ?? []).map((row) => row.profile_id as string), ...fromFacts])];
}

/** Directory failure: log the loader and Postgres code, never the caller's search text. */
function directoryFail<T>(loader: string, error?: { code?: string; message?: string } | string | null): ListResult<T> {
  const code = error && typeof error === "object" ? (error.code ?? null) : null;
  logEvent("error", "db.query_failed", { loader, error_code: code });
  return listFail<T>(typeof error === "string" ? error : error?.message);
}

export async function listPublicProfiles(
  filters: PeopleFilters = {},
  options: PeopleListOptions = {},
  supabaseClient?: SupabaseClient | null,
): Promise<ListResult<PublicProfile>> {
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return unconfiguredList();
  try {
    const query = sanitizeFilter(filters.query);
    const city = sanitizeFilter(filters.city);
    const skill = sanitizeFilter(filters.skill || filters.trade);
    const withCount = options.withCount !== false;
    let q = supabase.from("public_profiles").select("*", withCount ? { count: "exact" } : undefined);
    q =
      options.order === "recent"
        ? q.order("updated_at", { ascending: false }).order("id")
        : q.order("full_name").order("id");
    q = q.not("full_name", "in", UNNAMED_PROFILE_FILTER);
    if (filters.occupationModes && filters.occupationModes.length > 0) q = q.in("occupation_mode", [...filters.occupationModes]);
    if (city) q = q.ilike("city", `%${city}%`);
    if (filters.availability) q = q.eq("availability_status", filters.availability);
    // The view reports "not_looking" for anyone who hides their availability. Under a "Not looking"
    // filter list only people who chose to show that status publicly.
    if (filters.availability === "not_looking") q = q.eq("availability_visible_to", "public");
    if (filters.organisationId && isUuidSyntax(filters.organisationId)) q = q.eq("current_organisation_id", filters.organisationId);
    if (query) {
      q = q.or(`full_name.ilike.%${query}%,headline.ilike.%${query}%,about.ilike.%${query}%`);
    }
    // Cookie-less / cached callers must stay user-agnostic: skip per-viewer blocks.
    const blocked = supabaseClient ? [] : await viewerBlockedIds();
    const excluded = idListFilter([...(filters.excludeIds ?? []), ...blocked]);
    if (excluded) q = q.not("id", "in", excluded);
    if (skill) {
      const ids = await profileIdsForSkill(supabase, skill);
      if (ids.length === 0) return listOk([], 0);
      q = q.in("id", ids.slice(0, 400));
    }
    const range = pageRange(options, 48);
    if (range) q = q.range(range.from, range.to);
    const { data, error, count } = await q;
    // A page past the last row is an empty page, not a failed read.
    if (isPastEndError(error)) return listOk([], pastEndTotal(error));
    if (error) return directoryFail("listPublicProfiles", error);
    return listOk((data ?? []).map(mapPublicProfile), count ?? undefined);
  } catch (error) {
    return directoryFail("listPublicProfiles", error instanceof Error ? { message: error.message } : null);
  }
}

/**
 * One page of the /professionals or /gig-workers directory. The occupation
 * filter runs in the query, so every matching person is reachable by paging
 * and the total is the real count for that directory.
 */
export async function listPeopleDirectory(
  directory: "professionals" | "gig_workers",
  filters: Omit<PeopleFilters, "occupationModes"> = {},
  options: ListOptions = {},
  supabaseClient?: SupabaseClient | null,
): Promise<ListResult<PublicProfile>> {
  return listPublicProfiles(
    { ...filters, occupationModes: directory === "gig_workers" ? GIG_OCCUPATIONS : PROFESSIONAL_OCCUPATIONS },
    { ...options, order: "name", withCount: true },
    supabaseClient,
  );
}

/** ISR cache for public people directories (anon client — never cookies inside unstable_cache). */
export const PUBLIC_DIRECTORY_CACHE_REVALIDATE = 60;

export function getCachedPeopleDirectory(
  directory: "professionals" | "gig_workers",
  filters: Omit<PeopleFilters, "occupationModes"> = {},
  options: ListOptions = {},
): Promise<ListResult<PublicProfile>> {
  // The key is built from the values the query actually uses (first value of a repeated
  // parameter, sanitised, 80 characters), so equivalent requests share one entry and a
  // long or array-valued parameter can neither break the read nor mint new entries.
  const range = pageRange(options, 24) ?? { page: 1, pageSize: 24 };
  const { page, pageSize } = range;
  const q = sanitizeFilter(filters.query);
  const city = sanitizeFilter(filters.city);
  const availability = publicAvailabilityFilter(filters.availability);
  const skill = sanitizeFilter(filters.skill) || sanitizeFilter(filters.trade);
  return recoverFailedRead(
    unstable_cache(
      throwOnFailedRead(async () => {
        const supabase = createAnonSupabase();
        if (!supabase) return unconfiguredList<PublicProfile>();
        return listPeopleDirectory(directory, { query: q, city, availability, skill }, { page, pageSize }, supabase);
      }),
      ["people-directory", directory, q, city, availability, skill, String(page), String(pageSize)],
      { revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE, tags: [`people-directory-${directory}`] },
    )(),
    () => listFail<PublicProfile>(),
  );
}

/** An availability value from the URL: a status word, or nothing. */
function publicAvailabilityFilter(value: unknown): string {
  const text = firstParam(value, 40) ?? "";
  return /^[a-z_]+$/.test(text) ? text : "";
}

/**
 * Memoised per request: generateMetadata and the page body share one query.
 * Safe because React cache() is scoped to a single server render and the
 * lookup runs with that request's own session.
 */
export const getProfileByHandle = cache(async function getProfileByHandle(handle: string): Promise<ItemResult<PublicProfile>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  if (!handle || handle.length > 64) return itemMissing();
  const { data, error } = await supabase.from("public_profiles").select("*").eq("handle", handle).maybeSingle();
  if (error) return itemFail(error.message);
  return itemOk(data ? mapPublicProfile(data) : null);
});

/**
 * The current profile behind a handle that was renamed (old shared links and
 * printed QR codes). Null when the handle was never used or the person is
 * hidden. Callers redirect permanently to the current URL.
 */
export async function findRenamedProfile(handle: string): Promise<PublicProfile | null> {
  if (!handle || handle.length > 64) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const resolved = await supabase.rpc("identity_resolve_handle", { p_handle: handle });
  const id = typeof resolved.data === "string" ? resolved.data : null;
  if (resolved.error || !id) return null;
  const { data } = await supabase.from("public_profiles").select("*").eq("id", id).maybeSingle();
  if (!data || data.handle === handle) return null;
  return mapPublicProfile(data);
}

export async function getProfileById(id: string): Promise<ItemResult<PublicProfile>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  if (!isUuidSyntax(id)) return itemMissing();
  const { data, error } = await supabase.from("public_profiles").select("*").eq("id", id).maybeSingle();
  if (error) return itemFail(error.message);
  return itemOk(data ? mapPublicProfile(data) : null);
}

export async function getProfilesByIds(ids: string[]): Promise<PublicProfile[]> {
  const unique = [...new Set(ids.filter(isUuidSyntax))];
  if (unique.length === 0) return [];
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase.from("public_profiles").select("*").in("id", unique);
  return (data ?? []).map(mapPublicProfile);
}

type OrganisationPage = { rows: Organisation[]; count: number | null; error: string | null; code?: string | null };

/**
 * Organisation reads try the richest column set the caller may select first:
 * signed-in callers also read created_by (granted to authenticated only) so
 * Organisation.isOwner is true for the creator; then the granted marketplace
 * columns; then the columns every deployment has. A failure falls through to
 * the next set instead of rendering an error for a missing grant.
 */
async function readOrganisations(viewerId: string | null, run: (columns: OrganisationColumns) => PromiseLike<OrganisationPage>) {
  const sets: OrganisationColumns[] = viewerId
    ? [ORGANISATION_OWNER_COLUMNS, ORGANISATION_GRANTED_COLUMNS, ORGANISATION_SAFE_COLUMNS]
    : [ORGANISATION_GRANTED_COLUMNS, ORGANISATION_SAFE_COLUMNS];
  let last: OrganisationPage = { rows: [], count: null, error: "unavailable" };
  for (const columns of sets) {
    last = await run(columns);
    if (!last.error) return last;
  }
  return last;
}

type OrganisationColumns =
  | typeof ORGANISATION_OWNER_COLUMNS
  | typeof ORGANISATION_GRANTED_COLUMNS
  | typeof ORGANISATION_SAFE_COLUMNS;

/**
 * The column list typed as "*" for supabase-js: the rows are mapped through
 * OrganisationRow either way, and a union of three literal lists would make
 * the select-string type parser do needless work.
 */
function organisationSelect(columns: OrganisationColumns) {
  return columns as string as "*";
}

type OrganisationRow = Parameters<typeof mapOrganisation>[0];

function organisationPage(
  result: { data: unknown[] | null; error: { message: string; code?: string; details?: string } | null; count?: number | null },
  viewerId: string | null,
): OrganisationPage {
  // A page past the last row is an empty page (with the real total), not a failed read.
  if (isPastEndError(result.error)) return { rows: [], count: pastEndTotal(result.error) ?? null, error: null };
  if (result.error) return { rows: [], count: null, error: result.error.message, code: result.error.code ?? null };
  return {
    rows: (result.data ?? []).map((row) => mapOrganisation(row as OrganisationRow, viewerId)),
    count: result.count ?? null,
    error: null,
  };
}

export async function listOrganisations(
  query?: string,
  type?: string,
  options: ListOptions = {},
): Promise<ListResult<Organisation>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  try {
    const ctx = await getAuthContext();
    // The raw ?q= value would otherwise be spliced into a PostgREST or() filter.
    const needle = sanitizeFilter(query);
    const range = pageRange(options, 48);
    const page = await readOrganisations(ctx.userId, async (columns) => {
      // Organisations with a cover photo lead across pages. Among those the order follows the stored
      // cover path (PostgREST cannot sort on "has a cover"), which is stable but not alphabetical;
      // organisations without a cover follow by name. id keeps ties stable.
      let q = supabase
        .from("organisations")
        .select(organisationSelect(columns), { count: "exact" })
        .order("cover_path", { ascending: false, nullsFirst: false })
        .order("name")
        .order("id");
      if (needle) q = q.or(`name.ilike.%${needle}%,tagline.ilike.%${needle}%,industry.ilike.%${needle}%`);
      if (type) q = q.eq("organisation_type", type);
      if (range) q = q.range(range.from, range.to);
      return organisationPage(await q, ctx.userId);
    });
    if (page.error) return directoryFail("listOrganisations", { message: page.error, code: page.code ?? undefined });
    return listOk(page.rows, page.count ?? undefined);
  } catch (error) {
    return directoryFail("listOrganisations", error instanceof Error ? { message: error.message } : null);
  }
}

/** Memoised per request (metadata + page body share one lookup). */
export const getOrganisationBySlug = cache(async function getOrganisationBySlug(slug: string): Promise<ItemResult<Organisation>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  if (!slug || slug.length > 160) return itemMissing();
  const ctx = await getAuthContext();
  const page = await readOrganisations(ctx.userId, async (columns) =>
    organisationPage(await supabase.from("organisations").select(organisationSelect(columns)).eq("slug", slug).limit(1), ctx.userId),
  );
  if (page.error) return itemFail(page.error);
  return itemOk(page.rows[0] ?? null);
});

export async function getOrganisationById(id: string): Promise<ItemResult<Organisation>> {
  const rows = await getOrganisationsByIds([id]);
  return itemOk(rows[0] ?? null);
}

export async function getOrganisationsByIds(ids: string[]): Promise<Organisation[]> {
  const unique = [...new Set(ids.filter(isUuidSyntax))];
  if (unique.length === 0) return [];
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const ctx = await getAuthContext();
  const page = await readOrganisations(ctx.userId, async (columns) =>
    organisationPage(await supabase.from("organisations").select(organisationSelect(columns)).in("id", unique), ctx.userId),
  );
  return page.rows;
}

export type ProjectListOptions = ListOptions & {
  query?: string;
  city?: string;
  projectType?: string;
  /** Ignored unless it is completed, in_progress or handover. */
  status?: string;
  /** Client or main contractor. Ignored unless it is a UUID. */
  organisationId?: string;
};

export async function listProjects(
  options: ProjectListOptions = {},
  supabaseClient?: SupabaseClient | null,
): Promise<ListResult<NetworkProject>> {
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return unconfiguredList();
  try {
    const range = pageRange(options, 80);
    const query = sanitizeFilter(options.query);
    const city = sanitizeFilter(options.city);
    const projectType = sanitizeFilter(options.projectType);
    const status = parseProjectStatus(options.status);
    const organisationId = isUuidSyntax(options.organisationId) ? options.organisationId : "";
    // Projects with a cover photo lead across pages. Among those the order follows the stored cover
    // URL (PostgREST cannot sort on "has a cover"), which is stable but not alphabetical; projects
    // without a cover follow newest first. Names are not used: as text they sort "19", "2", "20".
    // id keeps ties stable (rows created in one batch share a timestamp).
    let q = supabase
      .from("network_projects")
      .select(NETWORK_PROJECT_COLUMNS, { count: "exact" })
      .order("cover_image_url", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id");
    if (query) {
      q = q.or(
        `name.ilike.%${query}%,summary.ilike.%${query}%,city.ilike.%${query}%,locality.ilike.%${query}%,project_type.ilike.%${query}%`,
      );
    }
    if (city) q = q.ilike("city", `%${city}%`);
    if (projectType) q = q.ilike("project_type", `%${projectType}%`);
    if (status) q = q.eq("status", status);
    if (organisationId) {
      q = q.or(`client_organisation_id.eq.${organisationId},main_contractor_id.eq.${organisationId}`);
    }
    if (range) q = q.range(range.from, range.to);
    const { data, error, count } = await q;
    // A page past the last row is an empty page, not a failed read.
    if (isPastEndError(error)) return listOk([], pastEndTotal(error));
    if (error) return directoryFail("listProjects", error);
    return listOk((data ?? []).map(mapProject), count ?? undefined);
  } catch (error) {
    return directoryFail("listProjects", error instanceof Error ? { message: error.message } : null);
  }
}

/** Cached public project directory (cookie-less anon client). */
export function getCachedProjects(options: ProjectListOptions = {}): Promise<ListResult<NetworkProject>> {
  // Key parts are the sanitised values the query uses, so equivalent requests share one entry.
  const { page, pageSize } = pageRange(options, 80) ?? { page: 1, pageSize: 80 };
  const query = sanitizeFilter(options.query);
  const city = sanitizeFilter(options.city);
  const projectType = sanitizeFilter(options.projectType);
  const status = parseProjectStatus(options.status) ?? "";
  const organisationId = isUuidSyntax(options.organisationId) ? options.organisationId : "";
  return recoverFailedRead(
    unstable_cache(
      // A failed read is thrown, never stored: the next request retries instead of replaying the failure.
      throwOnFailedRead(async () => {
        const supabase = createAnonSupabase();
        if (!supabase) return unconfiguredList<NetworkProject>();
        return listProjects({ page, pageSize, query, city, projectType, status, organisationId }, supabase);
      }),
      // "cover-first-v3" names the list ordering. Change it whenever listProjects orders differently, so pages
      // cached under an older order are never served beside new ones (that repeated projects across pages).
      ["network-projects", "cover-first-v3", query, city, projectType, status, organisationId, String(page), String(pageSize)],
      { revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE, tags: ["network-projects"] },
    )(),
    () => listFail<NetworkProject>(),
  );
}

/**
 * A project by its slug, or by its id for older links. Non-UUID values are
 * never sent to the uuid column (that raised 22P02 and rendered an error page
 * instead of the site-journal redirect or a 404). Memoised per request.
 */
export const getProjectBySlug = cache(async function getProjectBySlug(slug: string): Promise<ItemResult<NetworkProject>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  if (!slug || slug.length > 200) return itemMissing();
  const { data, error } = await supabase.from("network_projects").select(NETWORK_PROJECT_COLUMNS).eq("slug", slug).maybeSingle();
  if (error) return itemFail(error.message);
  if (data) return itemOk(mapProject(data));
  if (!isUuidSyntax(slug)) return itemMissing();
  const byId = await supabase.from("network_projects").select(NETWORK_PROJECT_COLUMNS).eq("id", slug).maybeSingle();
  if (byId.error) return itemFail(byId.error.message);
  return itemOk(byId.data ? mapProject(byId.data) : null);
});

/**
 * Whether the Tatva team typed a project's client note in (network_projects.testimonial_operator_entered).
 * Read on its own, not through NETWORK_PROJECT_COLUMNS, so project reads keep working on a database
 * without 20261206160000. Null when there is no client, the read fails, there is no row or no boolean.
 */
export async function getProjectTestimonialOperatorEntered(projectId: string): Promise<boolean | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("network_projects")
    .select("testimonial_operator_entered")
    .eq("id", projectId)
    .maybeSingle();
  if (error || !data) return null;
  const value: unknown = (data as { testimonial_operator_entered?: unknown }).testimonial_operator_entered;
  return typeof value === "boolean" ? value : null;
}

const JOB_LIST_COLUMNS =
  "id, organisation_id, recruiter_profile_id, title, city, employment_type, experience_label, salary_label, skills, description, responsibilities, requirements, easy_apply, closed_at, created_at";

export async function listJobs(
  filters: { city?: string; employmentType?: string; query?: string; easyApply?: boolean } = {},
  options: ListOptions = {},
): Promise<ListResult<JobPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const query = sanitizeFilter(filters.query);
  let q = supabase
    .from("job_posts")
    .select(JOB_LIST_COLUMNS, { count: "exact" })
    .is("closed_at", null)
    .order("created_at", { ascending: false });
  if (filters.city) q = q.ilike("city", `%${sanitizeFilter(filters.city)}%`);
  if (filters.employmentType) q = q.eq("employment_type", filters.employmentType);
  if (filters.easyApply) q = q.eq("easy_apply", true);
  if (query) q = q.or(`title.ilike.%${query}%,description.ilike.%${query}%,city.ilike.%${query}%`);
  const range = pageRange(options, 24);
  if (range) q = q.range(range.from, range.to);
  const { data, error, count } = await q;
  // A page past the last row is an empty page, not a failed read.
  if (isPastEndError(error)) return listOk([], pastEndTotal(error));
  if (error) return directoryFail("listJobs", error);
  return listOk((data ?? []).map(mapJob), count ?? undefined);
}

/** A job by id; a value that is not a UUID is simply not found. Memoised per request. */
export const getJob = cache(async function getJob(id: string): Promise<ItemResult<JobPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  if (!isUuidSyntax(id)) return itemMissing();
  const { data, error } = await supabase.from("job_posts").select("*").eq("id", id).maybeSingle();
  if (error) return itemFail(error.message);
  return itemOk(data ? mapJob(data) : null);
});

const GIG_LIST_COLUMNS =
  "id, organisation_id, title, site_name, project_id, trade, shift_label, pay_label, distance_km, start_label, seats, duration, description, closed_at, created_at";

/** Seats not stated, or at least one left. Matches listingIsOpen() for a gig that is not closed. */
export const OPEN_GIG_SEATS_FILTER = "seats.is.null,seats.gt.0";

/**
 * Free-text gig match: title, trade, site and description. Global search sends
 * only this text, so a trade name must find gigs whose title does not repeat it.
 * `needle` must already be sanitised.
 */
export function gigTextFilter(needle: string) {
  return ["title", "trade", "site_name", "description"].map((column) => `${column}.ilike.%${needle}%`).join(",");
}

export async function listGigs(
  filters: { city?: string; trade?: string; query?: string } = {},
  options: ListOptions = {},
): Promise<ListResult<GigPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const titleQuery = sanitizeFilter(filters.query);
  const trade = sanitizeFilter(filters.trade);
  const city = sanitizeFilter(filters.city);
  let q = supabase
    .from("gig_posts")
    .select(GIG_LIST_COLUMNS, { count: "exact" })
    .is("closed_at", null)
    // "Open" means it still takes applications: a gig whose seats were set to 0 is full. It stays on
    // its own page and its organisation's page as "All seats filled", but is not counted or listed as open.
    .or(OPEN_GIG_SEATS_FILTER)
    .order("created_at", { ascending: false });
  if (trade) q = q.ilike("trade", `%${trade}%`);
  if (city) q = q.or(`site_name.ilike.%${city}%,trade.ilike.%${city}%`);
  if (titleQuery) q = q.or(gigTextFilter(titleQuery));
  const range = pageRange(options, 24);
  if (range) q = q.range(range.from, range.to);
  const { data, error, count } = await q;
  // A page past the last row is an empty page, not a failed read.
  if (isPastEndError(error)) return listOk([], pastEndTotal(error));
  if (error) return directoryFail("listGigs", error);
  // Newest first, as read. The distance on a gig is a number its employer typed, not measured from
  // the reader, so it never reorders the board.
  return listOk((data ?? []).map(mapGig), count ?? undefined);
}

/** A gig by id; a value that is not a UUID is simply not found. Memoised per request. */
export const getGig = cache(async function getGig(id: string): Promise<ItemResult<GigPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  if (!isUuidSyntax(id)) return itemMissing();
  const { data, error } = await supabase.from("gig_posts").select("*").eq("id", id).maybeSingle();
  if (error) return itemFail(error.message);
  return itemOk(data ? mapGig(data) : null);
});

export async function listFeedPosts(
  options: ListOptions & { viewerId?: string | null; projectId?: string; /** Words in the post text. */ query?: string } = {},
): Promise<ListResult<Post>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const range = pageRange(options, 20);
  let q = supabase
    .from("posts")
    .select("*, post_media(storage_path)", { count: "exact" })
    .is("hidden_at", null)
    // Seeded posts share timestamps: the id tiebreak keeps pages from repeating or skipping posts.
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (options.projectId) q = q.eq("linked_project_id", options.projectId);
  const text = sanitizeFilter(options.query);
  if (text) q = q.ilike("body", `%${text}%`);
  if (range) q = q.range(range.from, range.to);
  const { data, error, count } = await q;
  // A page past the last post is an empty page, not a failed read.
  if (isPastEndError(error)) return listOk([], pastEndTotal(error));
  if (error) return directoryFail("listFeedPosts", error);
  let posts = (data ?? []).map(mapPost);
  if (options.viewerId) {
    const hidden = await hiddenAuthorIds(options.viewerId);
    posts = posts.filter((post) => !post.authorProfileId || !hidden.has(post.authorProfileId));
  }
  return listOk(posts, count ?? undefined);
}

/**
 * People whose posts and comments the viewer does not see: those they blocked or muted.
 * Read once per request, however many lists ask for it. Who blocked the viewer cannot be
 * read (see viewerBlockedIds), so a public post by that person still shows, as it does to
 * anyone signed out.
 */
export const hiddenAuthorIds = cache(async function hiddenAuthorIds(viewerId: string): Promise<ReadonlySet<string>> {
  const supabase = await createServerSupabase();
  if (!supabase) return new Set();
  const [blocked, { data: muted }] = await Promise.all([
    viewerBlockedIds(),
    supabase.from("profile_mutes").select("muted_id").eq("muter_id", viewerId),
  ]);
  return new Set([...blocked, ...(muted ?? []).map((row) => row.muted_id as string)]);
});

export async function listPostReactionState(postIds: string[], viewerId?: string | null) {
  const supabase = await createServerSupabase();
  const empty = { counts: new Map<string, number>(), liked: new Set<string>() };
  if (!supabase || postIds.length === 0) return empty;
  const { data } = await supabase.from("post_reactions").select("post_id, profile_id").in("post_id", postIds);
  const counts = new Map<string, number>();
  const liked = new Set<string>();
  for (const row of data ?? []) {
    counts.set(row.post_id, (counts.get(row.post_id) ?? 0) + 1);
    if (viewerId && row.profile_id === viewerId) liked.add(row.post_id);
  }
  return { counts, liked };
}

export async function seedDataEnabled(): Promise<boolean> {
  const supabase = await createServerSupabase();
  if (!supabase) return false;
  const { data } = await supabase.from("platform_settings").select("seed_data_enabled").eq("id", 1).maybeSingle();
  return Boolean(data?.seed_data_enabled);
}

export async function listCommentsForPosts(postIds: string[]): Promise<ListResult<PostComment>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  if (postIds.length === 0) return listOk([]);
  const { data, error } = await supabase
    .from("comments")
    .select("*")
    .in("post_id", postIds)
    .order("created_at");
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((row) => ({
      id: row.id,
      postId: row.post_id,
      authorId: row.author_profile_id,
      body: row.body,
      createdAt: row.created_at,
    })),
  );
}

export async function listPostsByAuthor(profileId?: string, organisationId?: string): Promise<ListResult<Post>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  let q = supabase.from("posts").select("*, post_media(storage_path)").is("hidden_at", null).order("created_at", { ascending: false });
  if (profileId) q = q.eq("author_profile_id", profileId);
  if (organisationId) q = q.eq("author_organisation_id", organisationId);
  const { data, error } = await q;
  if (error) return listFail(error.message);
  return listOk((data ?? []).map(mapPost));
}

export async function listExperiences(profileId: string): Promise<ListResult<Experience>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("professional_experiences")
    .select("*")
    .eq("profile_id", profileId)
    .order("start_date", { ascending: false });
  if (error) return listFail(error.message);
  return listOk((data ?? []).map(mapExperience));
}

/** Cached per request: the jobs board and Jobs for you both read the viewer's skills on one page load. */
export const listProfileSkills = cache(async function listProfileSkills(profileId: string): Promise<ListResult<ProfileSkill>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("profile_skills")
    .select("id, profile_id, verification_level, rating, years_experience, category, skills(name)")
    .eq("profile_id", profileId);
  if (error) return listFail(error.message);
  return listOk((data ?? []).map(mapSkill));
});

export async function listPublicCertifications(profileId: string): Promise<ListResult<ProfileCertification>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("profile_certifications")
    .select("*")
    .eq("profile_id", profileId)
    .eq("public_visible", true);
  if (error) return listFail(error.message);
  return listOk((data ?? []).map(mapCert));
}

export async function listRecommendations(profileId: string): Promise<ListResult<RecommendationRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("recommendations")
    .select("id, from_profile_id, relationship, body, created_at")
    .eq("to_profile_id", profileId);
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((r) => ({
      id: r.id,
      fromProfileId: r.from_profile_id,
      relationship: r.relationship,
      body: r.body,
      createdAt: r.created_at,
    })),
  );
}

export type PersonPortfolioItem = {
  id: string;
  profile_id: string;
  kind: string;
  image_url: string;
  caption: string | null;
  work_category: string | null;
  location: string | null;
  product_used: string | null;
  supervisor_verified: boolean;
  brand_verified: boolean;
  project?: { slug: string; name: string } | null;
};

export type PersonSupervisorReview = {
  id: string;
  reviewer_name: string;
  reviewer_designation: string | null;
  company_name: string | null;
  quality_rating: number | null;
  body: string | null;
  verified_relationship: boolean;
  /** True when the Tatva team typed the review in. Absent before 20261206160000. */
  operator_entered?: boolean | null;
};

export type PersonSkillFact = {
  id: string;
  skill_name: string;
  proficiency: string | null;
  years_experience: number | null;
  verified_projects: number;
  tools_owned: string[];
};

/**
 * Work photos for one person's public page. Unlike the directory loader in
 * identiti.ts this reports a failed read, so the page can say "couldn't load"
 * instead of "no photos". A failed project lookup only drops the project link.
 */
export async function listPersonPortfolio(profileId: string): Promise<ListResult<PersonPortfolioItem>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("work_portfolio_items")
    .select("*")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false });
  if (error) return listFail(error.message);
  const rows = (data ?? []) as Array<PersonPortfolioItem & { project_id?: string | null }>;
  const projectIds = [...new Set(rows.map((row) => row.project_id).filter((id): id is string => Boolean(id)))];
  const projects = projectIds.length
    ? await supabase.from("network_projects").select("id, slug, name").in("id", projectIds)
    : { data: [] as Array<{ id: string; slug: string; name: string }> };
  const byId = new Map((projects.data ?? []).map((row) => [row.id, { slug: row.slug, name: row.name }]));
  return listOk(
    rows.map((row) => ({
      ...row,
      supervisor_verified: completedCheck(profileId, row.supervisor_verified),
      brand_verified: completedCheck(profileId, row.brand_verified),
      project: row.project_id ? byId.get(row.project_id) ?? null : null,
    })),
  );
}

/** Supervisor reviews for one person's public page; reports a failed read. */
export async function listPersonSupervisorReviews(profileId: string): Promise<ListResult<PersonSupervisorReview>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("supervisor_reviews")
    .select("*")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false });
  if (error) return listFail(error.message);
  const reviews = (data ?? []) as PersonSupervisorReview[];
  // A demonstration worker was never rated: the sample text stays, the rating and the check do not.
  return listOk(
    isDemoRecordId(profileId)
      ? reviews.map((review) => ({ ...review, quality_rating: null, verified_relationship: false }))
      : reviews,
  );
}

/** Skill passport facts for one person's public page; reports a failed read. */
export async function listPersonSkillFacts(profileId: string): Promise<ListResult<PersonSkillFact>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase.from("skill_passport_facts").select("*").eq("profile_id", profileId);
  if (error) return listFail(error.message);
  const facts = (data ?? []) as PersonSkillFact[];
  return listOk(isDemoRecordId(profileId) ? facts.map((fact) => ({ ...fact, verified_projects: 0 })) : facts);
}

export async function listOptedInProjects(profileId: string): Promise<ListResult<NetworkProject>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("project_contributors")
    .select("network_projects(*)")
    .eq("profile_id", profileId)
    .eq("opted_in", true);
  if (error) return listFail(error.message);
  const projects = (data ?? [])
    .map((row) => {
      const p = row.network_projects as unknown;
      return p && typeof p === "object" ? mapProject(p as Parameters<typeof mapProject>[0]) : null;
    })
    .filter((p): p is NetworkProject => p !== null);
  return listOk(projects);
}

export async function listOrgPeople(organisationId: string): Promise<ListResult<PublicProfile>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("organisation_members")
    .select("profile_id, public_profiles(*)")
    .eq("organisation_id", organisationId)
    .eq("visibility", "public")
    .eq("invite_status", "active");
  if (error) return listFail(error.message);
  const people = (data ?? [])
    .map((row) => {
      const p = row.public_profiles as unknown;
      return p && typeof p === "object" ? mapPublicProfile(p as Parameters<typeof mapPublicProfile>[0]) : null;
    })
    .filter((p): p is PublicProfile => p !== null);
  return listOk(people);
}

export async function listOrgServices(organisationId: string): Promise<ListResult<OrgService>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase.from("organisation_services").select("*").eq("organisation_id", organisationId);
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((s) => ({
      id: s.id,
      organisationId: s.organisation_id,
      name: s.name,
      description: s.description,
      locations: s.locations ?? [],
      pricingModel: s.pricing_model,
    })),
  );
}

export async function listOrgCredentials(organisationId: string): Promise<ListResult<OrgCredential>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("organisation_credentials")
    .select("*")
    .eq("organisation_id", organisationId)
    .eq("public_visible", true);
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      verificationState: credentialState(organisationId, c.verification_state),
      expiryLabel: c.expiry_label,
    })),
  );
}

export async function listOrgReviews(organisationId: string): Promise<ListResult<ReviewRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase.from("reviews").select("*").eq("organisation_id", organisationId);
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((r) => ({
      id: r.id,
      relationship: r.relationship,
      rating: Number(r.rating),
      body: r.body,
      reviewerName: r.reviewer_name,
      reviewerRole: r.reviewer_role,
      createdAt: r.created_at,
    })),
  );
}

export async function listOrgProjects(organisationId: string): Promise<ListResult<NetworkProject>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("project_organisations")
    .select("network_projects(*)")
    .eq("organisation_id", organisationId);
  if (error) return listFail(error.message);
  const projects = (data ?? [])
    .map((row) => {
      const p = row.network_projects as unknown;
      return p && typeof p === "object" ? mapProject(p as Parameters<typeof mapProject>[0]) : null;
    })
    .filter((p): p is NetworkProject => p !== null);
  return listOk(projects);
}

export async function listOrgJobs(organisationId: string): Promise<ListResult<JobPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase.from("job_posts").select("*").eq("organisation_id", organisationId);
  if (error) return listFail(error.message);
  return listOk((data ?? []).map(mapJob));
}

export async function listOrgGigs(organisationId: string): Promise<ListResult<GigPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase.from("gig_posts").select("*").eq("organisation_id", organisationId);
  if (error) return listFail(error.message);
  return listOk((data ?? []).map(mapGig));
}

/** Most skills one catalogue read returns. A page that shows exactly this many must say "the first". */
export const SKILLS_CATALOG_CAP = 80;

export async function listSkillsCatalog(
  query?: string,
  supabaseClient?: SupabaseClient | null,
): Promise<ListResult<SkillCatalogItem>> {
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return unconfiguredList();
  try {
    const needle = sanitizeFilter(query);
    let request = supabase.from("skills").select("*").order("name").limit(SKILLS_CATALOG_CAP);
    if (needle) request = request.ilike("name", `%${needle}%`);
    const { data, error } = await request;
    if (error) return directoryFail("listSkillsCatalog", error);
    return listOk((data ?? []).map((s) => ({ id: s.id, name: s.name, category: s.category })));
  } catch (error) {
    return directoryFail("listSkillsCatalog", error instanceof Error ? { message: error.message } : null);
  }
}

export function getCachedSkillsCatalog(query?: string): Promise<ListResult<SkillCatalogItem>> {
  const q = sanitizeFilter(query);
  return recoverFailedRead(
    unstable_cache(
      throwOnFailedRead(async () => {
        const supabase = createAnonSupabase();
        if (!supabase) return unconfiguredList<SkillCatalogItem>();
        return listSkillsCatalog(q, supabase);
      }),
      ["skills-catalog", q],
      { revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE, tags: ["skills-catalog"] },
    )(),
    () => listFail<SkillCatalogItem>(),
  );
}

export async function listAllServices(
  query?: string,
  supabaseClient?: SupabaseClient | null,
  /** Rows to load, 1 to 80. Callers that show only a preview pass a smaller number. */
  limit = 80,
): Promise<ListResult<OrgService>> {
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return unconfiguredList();
  try {
    const needle = sanitizeFilter(query);
    const rows = Math.min(80, Math.max(1, Math.floor(limit) || 80));
    let request = supabase.from("organisation_services").select("*").order("name").limit(rows);
    if (needle) request = request.or(`name.ilike.%${needle}%,description.ilike.%${needle}%`);
    const { data, error } = await request;
    if (error) return directoryFail("listAllServices", error);
    const orgIds = [...new Set((data ?? []).map((row) => row.organisation_id).filter(Boolean))];
    type OrgLinkRow = {
      id: string;
      slug: string;
      name: string;
      organisation_type: string;
      passport_kind?: string | null;
      logo_path?: string | null;
    };
    // logo_path is a public column; the same anon client and RLS as the companies directory.
    const orgColumns = "id, slug, name, organisation_type, passport_kind, logo_path";
    const withKind = orgIds.length
      ? await supabase.from("organisations").select(orgColumns).in("id", orgIds)
      : { data: [] as OrgLinkRow[], error: null };
    // Only a deployment without the passport_kind column falls back to the narrower list. Any other
    // failure is a failed read: services without their owner's name and link are not shown as loaded.
    const missingColumn = withKind.error?.code === "42703" || withKind.error?.code === "PGRST204";
    const orgs = missingColumn
      ? await supabase.from("organisations").select("id, slug, name, organisation_type, logo_path").in("id", orgIds)
      : withKind;
    if (orgs.error) return directoryFail("listAllServices", orgs.error);
    const byId = new Map(((orgs.data ?? []) as OrgLinkRow[]).map((row) => [row.id, row]));
    return listOk(
      (data ?? []).map((s) => {
        const org = byId.get(s.organisation_id);
        return {
          id: s.id,
          organisationId: s.organisation_id,
          organisationSlug: org?.slug ?? null,
          organisationName: org?.name ?? null,
          // Storage path as stored; rows resolve it with publicMediaUrl, like every organisation logo.
          organisationLogoPath: org?.logo_path ?? null,
          passportKind: org ? inferPassportKind(org.organisation_type, org.passport_kind ?? null) : "other",
          name: s.name,
          description: s.description,
          locations: s.locations ?? [],
          pricingModel: s.pricing_model,
        };
      }),
    );
  } catch (error) {
    return directoryFail("listAllServices", error instanceof Error ? { message: error.message } : null);
  }
}

export function getCachedServices(query?: string): Promise<ListResult<OrgService>> {
  const q = sanitizeFilter(query);
  return recoverFailedRead(
    unstable_cache(
      throwOnFailedRead(async () => {
        const supabase = createAnonSupabase();
        if (!supabase) return unconfiguredList<OrgService>();
        return listAllServices(q, supabase);
      }),
      ["org-services", q],
      { revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE, tags: ["org-services"] },
    )(),
    () => listFail<OrgService>(),
  );
}

/**
 * One search across every public kind. With a query each kind loads a full page
 * (24 rows; 80 services). Without one the page is only a preview of the network,
 * so each kind loads `browse[kind]` rows: by default the preview the search page
 * shows plus one row, which is how the page knows there is more.
 * `viewerId` drops posts by accounts the viewer blocked or muted, as the feed does.
 */
export async function searchNetwork(
  query: string,
  browse: Partial<Record<"people" | "organisations" | "projects" | "jobs" | "gigs" | "services" | "posts", number>> = {},
  viewerId: string | null = null,
) {
  const q = sanitizeFilter(query);
  const page = { pageSize: 24 as const };
  const rows = (requested: number | undefined, preview: number, most = 24) =>
    Math.min(most, Math.max(1, Math.floor(requested ?? preview) || preview));
  const size = (requested: number | undefined, preview: number) => (q ? page : { pageSize: rows(requested, preview) });
  const [people, peopleBySkill, companies, jobs, gigs, projects, posts, skills, services] = await Promise.all([
    listPublicProfiles(q ? { query: q } : {}, { ...size(browse.people, 6), withCount: false }),
    q.length >= 2 ? listPublicProfiles({ skill: q }, { ...page, withCount: false }) : Promise.resolve(listOk<PublicProfile>([])),
    listOrganisations(q || undefined, undefined, size(browse.organisations, 6)),
    listJobs({ query: q || undefined }, size(browse.jobs, 5)),
    listGigs({ query: q || undefined }, size(browse.gigs, 5)),
    listProjects({ ...size(browse.projects, 5), query: q || undefined }),
    listFeedPosts({ ...size(browse.posts, 4), viewerId, query: q || undefined }),
    listSkillsCatalog(q || undefined),
    listAllServices(q || undefined, undefined, q ? 80 : rows(browse.services, 5, 80)),
  ]);
  if (q) {
    const supabase = await createServerSupabase();
    // Counts the search only. The event's ID column takes a record ID, and what people type stays out of it.
    if (supabase) await trackEvent(supabase, "search_performed", "search");
  }
  const peopleById = new Map<string, PublicProfile>();
  for (const person of [...people.data, ...peopleBySkill.data]) peopleById.set(person.id, person);
  // A kind whose read failed is reported, so an empty section is not mistaken for "no matches".
  const reads = { people, organisations: companies, jobs, gigs, projects, posts, skills, services };
  const failedKinds = (Object.keys(reads) as Array<keyof typeof reads>).filter((kind) => reads[kind].meta.error);
  return {
    /** What was searched for, cleaned. Empty when the text held nothing to search for ("%"): the rows are then a preview. */
    query: q,
    people: rankPeople([...peopleById.values()], q),
    companies: rankOrganisations(companies.data, q),
    jobs: rankJobs(jobs.data, q),
    gigs: rankGigs(gigs.data, q),
    // listProjects already matched name, summary, city, locality and type in the database;
    // filtering again on name and summary alone dropped the city and type matches.
    projects: rankProjects(projects.data, q),
    posts: posts.data,
    skills: skills.data,
    services: services.data,
    meta: failedKinds.length > 0 ? reads[failedKinds[0]].meta : people.meta,
    /** Kinds whose read failed on this request; their lists above are empty for that reason. */
    failedKinds,
    /** Kinds that loaded only in part: people matched by skill are a second read, which can fail alone. */
    partialKinds: !people.meta.error && peopleBySkill.meta.error ? ["people"] : [],
  };
}

/**
 * The organisations the viewer's organisation threads are about, and which of
 * them the viewer works for (created, or holds an active membership in). A
 * failed membership read leaves the side unknown rather than guessed.
 */
async function conversationOrganisations(supabase: SupabaseClient, profileId: string, ids: string[]) {
  const orgById = new Map<string, Organisation>();
  const team = new Set<string>();
  if (ids.length === 0) return { orgById, team, teamKnown: true };
  const [orgs, memberships] = await Promise.all([
    getOrganisationsByIds(ids),
    supabase
      .from("organisation_members")
      .select("organisation_id")
      .eq("profile_id", profileId)
      .eq("invite_status", "active")
      .in("organisation_id", ids),
  ]);
  for (const org of orgs) {
    orgById.set(org.id, org);
    if (org.isOwner) team.add(org.id);
  }
  for (const row of (memberships.data ?? []) as { organisation_id: string }[]) team.add(row.organisation_id);
  return { orgById, team, teamKnown: !memberships.error };
}

/**
 * The member's conversations, newest first. With `businessFaces` (the
 * enquiries switch, once its table exists) a buyer sees the organisation they
 * wrote to, by name and logo, and its side sees the buyer with the
 * organisation named; without it every thread shows the other person, as before.
 */
export async function listConversations(
  profileId: string,
  options: Readonly<{ businessFaces?: boolean }> = {},
): Promise<ListResult<ConversationSummary>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data: memberships, error } = await supabase
    .from("conversation_members")
    .select("conversation_id, conversations(id, title, kind, created_at, organisation_id)")
    .eq("profile_id", profileId);
  if (error) return listFail(error.message);
  const items: ConversationSummary[] = [];
  const conversationIds = (memberships ?? [])
    .map((row) => (row.conversations as unknown as { id: string } | null)?.id)
    .filter((id): id is string => Boolean(id));
  const unreadByConversation = new Map<string, number>();
  if (conversationIds.length > 0) {
    const counted = await supabase.rpc("unread_message_counts");
    if (!counted.error && Array.isArray(counted.data)) {
      for (const row of counted.data as { conversation_id: string; unread: number | string }[]) {
        unreadByConversation.set(row.conversation_id, Number(row.unread) || 0);
      }
    } else {
      const unread = await supabase
        .from("messages")
        .select("conversation_id")
        .in("conversation_id", conversationIds)
        .neq("sender_id", profileId)
        .is("read_at", null)
        .limit(2000);
      for (const row of unread.data ?? []) {
        unreadByConversation.set(row.conversation_id, (unreadByConversation.get(row.conversation_id) ?? 0) + 1);
      }
    }
  }
  const peerIds = new Set<string>();
  const membersByConversation = new Map<string, string[]>();
  // Without the member read, nobody can tell whether a thread has someone on the other side.
  let membersKnown = true;
  if (conversationIds.length > 0) {
    const members = await supabase
      .from("conversation_members")
      .select("conversation_id, profile_id")
      .in("conversation_id", conversationIds);
    membersKnown = !members.error;
    for (const row of members.data ?? []) {
      const list = membersByConversation.get(row.conversation_id) ?? [];
      list.push(row.profile_id);
      membersByConversation.set(row.conversation_id, list);
      if (row.profile_id !== profileId) peerIds.add(row.profile_id);
    }
  }
  const peers =
    peerIds.size > 0
      ? await supabase.from("public_profiles").select("id, handle, full_name, avatar_path, occupation_mode").in("id", [...peerIds])
      : { data: [] as { id: string; handle: string; full_name: string; avatar_path: string | null; occupation_mode: string | null }[] };
  const peerById = new Map((peers.data ?? []).map((row) => [row.id, row]));
  const previews =
    conversationIds.length > 0
      ? await supabase.rpc("conversation_previews", { ids: conversationIds })
      : { data: [] as { conversation_id: string; body: string | null; created_at: string }[], error: null };
  const previewRows = (previews.data ?? []) as { conversation_id: string; body: string | null; created_at: string }[];
  const lastByConversation = new Map(
    previewRows.map((row) => [row.conversation_id, { body: row.body, created_at: row.created_at }]),
  );
  type ConversationRow = { id: string; title: string | null; kind: string; created_at: string; organisation_id: string | null };
  const conversationRows = (memberships ?? [])
    .map((row) => row.conversations as unknown as ConversationRow | null)
    .filter((c): c is ConversationRow => Boolean(c));
  const orgs = await conversationOrganisations(
    supabase,
    profileId,
    options.businessFaces
      ? [
          ...new Set(
            conversationRows
              .filter((c) => isOrganisationThread(c.kind, c.organisation_id))
              .map((c) => c.organisation_id)
              .filter((id): id is string => Boolean(id)),
          ),
        ]
      : [],
  );
  for (const c of conversationRows) {
    const last = lastByConversation.get(c.id);
    // As the thread shows it (enquiryDisplayBody), so the inbox search matches what the row says.
    const preview = last?.body == null ? null : enquiryDisplayBody(last.body, c.kind);
    const members = membersByConversation.get(c.id) ?? [];
    const otherId = members.find((id) => id !== profileId);
    const peer = otherId ? peerById.get(otherId) : null;
    if (!options.businessFaces) {
      items.push({
        id: c.id,
        title: peer?.full_name ?? c.title,
        kind: c.kind,
        preview,
        updatedAt: last?.created_at ?? c.created_at,
        unreadCount: unreadByConversation.get(c.id) ?? 0,
        peerId: peer?.id ?? null,
        peerAvatar: peer?.avatar_path ?? null,
        peerHref: peer ? personPublicHref(peer.handle, peer.occupation_mode) : null,
      });
      continue;
    }
    const org = c.organisation_id ? orgs.orgById.get(c.organisation_id) ?? null : null;
    const onTeam = c.organisation_id ? orgs.team.has(c.organisation_id) : false;
    const peerProfileHref = peer ? personPublicHref(peer.handle, peer.occupation_mode) : null;
    // A buyer sees the business, the organisation's side sees the buyer. When the
    // side is unknown (a failed read), the thread shows the other person as before.
    const identity = conversationIdentity({
      kind: c.kind,
      storedTitle: c.title,
      organisationId: onTeam || orgs.teamKnown ? c.organisation_id : null,
      memberCount: membersKnown ? members.length : 2,
      peer: peer ? { id: peer.id, name: peer.full_name, avatarPath: peer.avatar_path, href: peerProfileHref } : null,
      organisation: org
        ? { id: org.id, name: org.name, slug: org.slug, logoPath: org.logoPath, href: brandPublicHref(org.passportKind, org.slug) }
        : null,
      viewerOnOrganisationSide: onTeam,
    });
    items.push({
      id: c.id,
      title: identity.title,
      kind: c.kind,
      preview,
      updatedAt: last?.created_at ?? c.created_at,
      unreadCount: unreadByConversation.get(c.id) ?? 0,
      // Still the other person, for Report and Block, whichever face the thread shows.
      peerId: peer?.id ?? null,
      peerName: peer?.full_name ?? null,
      peerProfileHref,
      peerAvatar: identity.avatarPath,
      peerHref: identity.href,
      organisation: identity.organisation,
      viewerSide: identity.viewerSide,
      subtitle: identity.subtitle,
      avatarShape: identity.avatarShape,
      undeliverable: identity.undeliverable,
    });
  }
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return listOk(items);
}

export async function listMessages(conversationId: string): Promise<ListResult<MessageRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const session = await getAuthContext();
  if (!session.userId) return listFail();
  const member = await supabase
    .from("conversation_members")
    .select("profile_id")
    .eq("conversation_id", conversationId)
    .eq("profile_id", session.userId)
    .maybeSingle();
  // A failed membership read is a failed thread, never an empty one.
  if (member.error) return listFail(member.error.message);
  if (!member.data) return listOk([]);
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return listFail(error.message);
  const chronological = [...(data ?? [])].reverse();
  return listOk(
    chronological.map((m) => ({
      id: m.id,
      conversationId: m.conversation_id,
      senderId: m.sender_id,
      body: m.body,
      readAt: m.read_at ?? null,
      createdAt: m.created_at,
    })),
  );
}

export async function listNotifications(profileId: string): Promise<ListResult<NotificationRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      body: n.body,
      href: n.href,
      readAt: n.read_at,
      createdAt: n.created_at,
    })),
  );
}

export async function listConnections(profileId: string): Promise<ListResult<PublicProfile>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("connections")
    .select("requester_id, addressee_id")
    .eq("status", "accepted")
    .or(`requester_id.eq.${profileId},addressee_id.eq.${profileId}`);
  if (error) return listFail(error.message);
  const ids = (data ?? [])
    .map((c) => (c.requester_id === profileId ? c.addressee_id : c.requester_id))
    .filter(Boolean);
  if (ids.length === 0) return listOk([]);
  const { data: people, error: pErr } = await supabase.from("public_profiles").select("*").in("id", ids);
  if (pErr) return listFail(pErr.message);
  return listOk((people ?? []).map(mapPublicProfile));
}

export async function getConnectionState(viewerId: string, otherId: string): Promise<ConnectionState> {
  const states = await getConnectionStates(viewerId, [otherId]);
  return states.get(otherId) ?? "connect";
}

export async function getConnectionStates(
  viewerId: string | null | undefined,
  otherIds: string[],
): Promise<Map<string, ConnectionState>> {
  const known: ViewerConnections = viewerId && otherIds.length > 0 ? await loadConnections(viewerId) : {};
  return new Map(otherIds.map((id) => [id, known[id] ?? "connect"]));
}

/** One read per render, shared by the page shell and every list on the page. */
const loadConnections = cache(async function loadConnections(viewerId: string): Promise<ViewerConnections> {
  const supabase = await createServerSupabase();
  if (!supabase) return {};
  const { data } = await supabase
    .from("connections")
    .select("status, requester_id, addressee_id")
    .or(`requester_id.eq.${viewerId},addressee_id.eq.${viewerId}`);
  const states: ViewerConnections = {};
  for (const row of data ?? []) {
    const sent = row.requester_id === viewerId;
    const other = sent ? row.addressee_id : row.requester_id;
    if (row.status === "accepted") states[other] = "connected";
    else if (row.status === "pending") states[other] = sent ? "pending" : "incoming";
  }
  return states;
});

/**
 * For the page shell, so every Connect button on the page knows its state. The id comes straight
 * from the session cookie so this read runs beside the session check instead of after it; a
 * tampered cookie gains nothing, because the database verifies it before returning any row.
 */
export async function getViewerConnections(): Promise<ViewerConnections> {
  const supabase = await createServerSupabase();
  if (!supabase) return {};
  const { data } = await supabase.auth.getSession();
  const viewerId = tokenSubject(data.session?.access_token);
  return viewerId ? loadConnections(viewerId) : {};
}

function tokenSubject(token: string | undefined): string | null {
  try {
    const claims = JSON.parse(Buffer.from(token?.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown };
    return typeof claims.sub === "string" && isUuidSyntax(claims.sub) ? claims.sub : null;
  } catch {
    return null;
  }
}

export async function isFollowing(viewerId: string, target: { personId?: string; organisationId?: string }) {
  const supabase = await createServerSupabase();
  if (!supabase) return false;
  let q = supabase.from("follows").select("id").eq("follower_id", viewerId);
  if (target.personId) q = q.eq("person_id", target.personId);
  if (target.organisationId) q = q.eq("organisation_id", target.organisationId);
  const { data } = await q.maybeSingle();
  return Boolean(data);
}
