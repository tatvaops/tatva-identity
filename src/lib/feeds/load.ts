import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mapGig, mapJob } from "@/lib/data/mappers";
import { FEED_ITEM_LIMIT, buildFeedOpenings, isSyndicationDemoId, type FeedOpening, type FeedOrganisation } from "@/lib/feeds/job-feeds";
import { collectKept, readWithRetry } from "@/lib/feeds/paging";
import { siteOrigin } from "@/lib/seo/site";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

/**
 * Loads open jobs and gigs for the distribution feeds.
 *
 * Same tables, columns, filter and order as listJobs / listGigs in
 * src/lib/data/network.ts (open = closed_at is null, newest first; gigs with
 * no seats left are also left out), but with
 * an anon-key client that never reads cookies: a feed is fetched by job boards
 * and cached by the CDN, so it must only ever be the signed-out view. Row
 * level security ("jobs_read" / "gigs_read" via security_org_listed) already
 * withholds openings of hidden or unlisted organisations; the organisation
 * read below applies the same rule a second time, because an opening whose
 * organisation an anonymous visitor cannot read is left out.
 *
 * Demonstration (seed) rows are recognised by id shape (isSyndicationDemoId).
 * The authoritative list is the seed_manifest table, which the anon role
 * cannot read; tests/db/demo-ids.test.ts is what keeps seed ids in that shape.
 */

const JOB_COLUMNS =
  "id, organisation_id, recruiter_profile_id, title, city, employment_type, experience_label, salary_label, skills, description, responsibilities, requirements, easy_apply, closed_at, created_at";
const GIG_COLUMNS =
  "id, organisation_id, title, site_name, project_id, trade, shift_label, pay_label, distance_km, start_label, seats, duration, description, closed_at, created_at";
const ORGANISATION_COLUMNS = "id, slug, name, organisation_type, passport_kind, city, state, country";

/** PostgREST returns at most 1000 rows per request. */
const PAGE_SIZE = 1000;
/** Upper bound on pages read per table, so a table full of demonstration rows cannot make a feed request unbounded. */
const MAX_PAGES = 10;
const ORGANISATION_CHUNK = 100;
const REQUEST_TIMEOUT_MS = 8000;

export type FeedLoad = { ok: true; items: FeedOpening[]; origin: string } | { ok: false; origin: string };

type JobRow = Parameters<typeof mapJob>[0];
type GigRow = Parameters<typeof mapGig>[0];
type OrganisationRow = {
  id: string;
  slug: string | null;
  name: string | null;
  organisation_type: string | null;
  passport_kind: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
};

/**
 * The feed's own fetch: a hard timeout per request and nothing else. It does
 * not use the shared resilient fetch on purpose. That one carries a
 * process-wide circuit breaker: once the pages had opened it, every feed poll
 * during its cool-down would answer 503, and failed feed reads would count
 * towards opening it for the pages. Failed reads are retried once instead
 * (paging.ts).
 */
const feedFetch: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return fetch(input, {
    ...init,
    cache: "no-store",
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
};

function anonClient(): SupabaseClient | null {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    db: { retry: false },
    global: { fetch: feedFetch },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Rows, or null when the read failed (so a failure is never mistaken for "no openings"). */
async function rows<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[] | null> {
  try {
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return null;
    return data as T[];
  } catch {
    return null;
  }
}

const notDemo = (row: { id: string; organisation_id: string }) =>
  !isSyndicationDemoId(row.id) && !isSyndicationDemoId(row.organisation_id);

/** Open rows of one table, newest first, demonstration rows removed page by page. */
function openRows<T extends { id: string; organisation_id: string }>(
  supabase: SupabaseClient,
  table: "job_posts" | "gig_posts",
  columns: string,
): Promise<T[] | null> {
  return collectKept<T>({
    readPage: (from, to) => {
      const open = supabase.from(table).select(columns).is("closed_at", null);
      // A gig with every seat taken is not open (nobody can apply), so it is
      // left out here and does not use up the item window. No seat count
      // stated means the gig is not limited. buildFeedOpenings applies the
      // same rule again.
      const available = table === "gig_posts" ? open.or("seats.is.null,seats.gt.0") : open;
      return rows<T>(available.order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to));
    },
    keep: notDemo,
    want: FEED_ITEM_LIMIT,
    pageSize: PAGE_SIZE,
    maxPages: MAX_PAGES,
  });
}

export async function loadFeedOpenings(): Promise<FeedLoad> {
  const origin = siteOrigin();
  const supabase = anonClient();
  if (!supabase) return { ok: false, origin };

  const [jobRows, gigRows] = await Promise.all([
    openRows<JobRow>(supabase, "job_posts", JOB_COLUMNS),
    openRows<GigRow>(supabase, "gig_posts", GIG_COLUMNS),
  ]);
  if (!jobRows || !gigRows) return { ok: false, origin };

  const jobs = jobRows.map(mapJob);
  const gigs = gigRows.map(mapGig);

  const organisationIds = [...new Set([...jobs, ...gigs].map((opening) => opening.organisationId))];
  const chunks: string[][] = [];
  for (let i = 0; i < organisationIds.length; i += ORGANISATION_CHUNK) {
    chunks.push(organisationIds.slice(i, i + ORGANISATION_CHUNK));
  }
  const organisationPages = await Promise.all(
    chunks.map((ids) =>
      readWithRetry(() => rows<OrganisationRow>(supabase.from("organisations").select(ORGANISATION_COLUMNS).in("id", ids))),
    ),
  );
  if (organisationPages.some((page) => page === null)) return { ok: false, origin };

  const organisations: FeedOrganisation[] = organisationPages.flatMap((page) =>
    (page ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      organisationType: row.organisation_type,
      passportKind: row.passport_kind,
      city: row.city,
      state: row.state,
      country: row.country,
    })),
  );

  return { ok: true, origin, items: buildFeedOpenings({ jobs, gigs, organisations, origin }) };
}
