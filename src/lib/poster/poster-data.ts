import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ORGANISATION_GRANTED_COLUMNS,
  ORGANISATION_SAFE_COLUMNS,
  mapGig,
  mapJob,
  mapOrganisation,
  mapPublicProfile,
} from "@/lib/data/mappers";
import { isDemoRecordId } from "@/lib/domain/demo";
import { showProjects, publicViewer } from "@/lib/domain/visibility";
import { createAnonSupabase } from "@/lib/supabase/anon";
import type { Organisation, PublicProfile } from "@/lib/types/identity";
import {
  companyPoster,
  gigPoster,
  jobPoster,
  personPoster,
  verifiedProjectCount,
  type CompanyPoster,
  type ListingPoster,
  type PersonPoster,
} from "@/lib/poster/poster-model";

/**
 * Loaders for the share posters.
 *
 * A poster is a public image that is cached by the CDN and passed around on
 * WhatsApp, so it is always read with the cookie-less anon client and never
 * with the viewer's session: it can only contain what a signed-out visitor may
 * see. Row level security hides admin-hidden listings, hidden or blocked
 * people, hidden organisations and switched-off demonstration data, and the
 * public_profiles view applies each person's audience settings. Such records
 * come back as "missing" and the routes answer 404.
 */

export type PosterLoad<T> =
  | { status: "ok"; poster: T }
  | { status: "missing" }
  /** Not configured, or a read failed: answer 503, never a wrong poster. */
  | { status: "unavailable" };

const MISSING = { status: "missing" } as const;
const UNAVAILABLE = { status: "unavailable" } as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HANDLE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/;

class PosterReadError extends Error {}

type Row = Record<string, unknown>;
type Read = { data: unknown; error: { message: string } | null };

function rowOf(result: Read): Row | null {
  if (result.error) throw new PosterReadError(result.error.message);
  return (result.data as Row | null) ?? null;
}

function rowsOf(result: Read): Row[] {
  if (result.error) throw new PosterReadError(result.error.message);
  return Array.isArray(result.data) ? (result.data as Row[]) : [];
}

async function guarded<T>(build: (supabase: SupabaseClient) => Promise<T | null>): Promise<PosterLoad<T>> {
  const supabase = createAnonSupabase();
  if (!supabase) return UNAVAILABLE;
  try {
    const poster = await build(supabase);
    return poster ? { status: "ok", poster } : MISSING;
  } catch {
    return UNAVAILABLE;
  }
}

/** Organisation by one column: the full column set, or the base set on older databases. */
async function readOrganisation(supabase: SupabaseClient, column: "slug" | "id", value: string): Promise<Organisation | null> {
  let last: Read = { data: null, error: { message: "unavailable" } };
  for (const columns of [ORGANISATION_GRANTED_COLUMNS, ORGANISATION_SAFE_COLUMNS]) {
    last = await supabase.from("organisations").select(columns as string as "*").eq(column, value).limit(1).maybeSingle();
    if (!last.error) break;
  }
  const row = rowOf(last);
  return row ? mapOrganisation(row as Parameters<typeof mapOrganisation>[0], null) : null;
}

export function loadJobPoster(id: string): Promise<PosterLoad<ListingPoster>> {
  if (!UUID.test(id)) return Promise.resolve(MISSING);
  return guarded(async (supabase) => {
    const row = rowOf(await supabase.from("job_posts").select("*").eq("id", id).maybeSingle());
    if (!row) return null;
    const job = mapJob(row as Parameters<typeof mapJob>[0]);
    // Checked before the organisation is read: a closed listing costs one query.
    if (job.closedAt || !UUID.test(job.organisationId)) return null;
    return jobPoster(job, await readOrganisation(supabase, "id", job.organisationId));
  });
}

export function loadGigPoster(id: string): Promise<PosterLoad<ListingPoster>> {
  if (!UUID.test(id)) return Promise.resolve(MISSING);
  return guarded(async (supabase) => {
    const row = rowOf(await supabase.from("gig_posts").select("*").eq("id", id).maybeSingle());
    if (!row) return null;
    const gig = mapGig(row as Parameters<typeof mapGig>[0]);
    if (gig.closedAt || !UUID.test(gig.organisationId)) return null;
    return gigPoster(gig, await readOrganisation(supabase, "id", gig.organisationId));
  });
}

/** Enough to list five and count the rest; an organisation with more open roles still gets a true "more" floor. */
const OPEN_ROLE_READ_LIMIT = 100;

export function loadCompanyPoster(slug: string): Promise<PosterLoad<CompanyPoster>> {
  if (!SLUG.test(slug)) return Promise.resolve(MISSING);
  return guarded(async (supabase) => {
    const org = await readOrganisation(supabase, "slug", slug);
    if (!org) return null;
    const [jobs, gigs] = await Promise.all([
      supabase
        .from("job_posts")
        .select("*")
        .eq("organisation_id", org.id)
        .is("closed_at", null)
        .order("created_at", { ascending: false })
        .limit(OPEN_ROLE_READ_LIMIT),
      supabase
        .from("gig_posts")
        .select("*")
        .eq("organisation_id", org.id)
        .is("closed_at", null)
        .order("created_at", { ascending: false })
        .limit(OPEN_ROLE_READ_LIMIT),
    ]);
    return companyPoster(
      org,
      rowsOf(jobs).map((row) => mapJob(row as Parameters<typeof mapJob>[0])),
      rowsOf(gigs).map((row) => mapGig(row as Parameters<typeof mapGig>[0])),
    );
  });
}

/**
 * Verified projects the person opted in to, as the public profile counts them.
 * Zero when the person does not show projects publicly, and zero when the read
 * fails: a missing chip is honest, a guessed one is not.
 */
async function countVerifiedProjects(supabase: SupabaseClient, profile: PublicProfile): Promise<number> {
  // A demonstration person never counts a project as checked, so nothing is read for them.
  if (isDemoRecordId(profile.id) || !showProjects(profile, publicViewer())) return 0;
  try {
    const links = await supabase
      .from("project_contributors")
      .select("project_id")
      .eq("profile_id", profile.id)
      .eq("opted_in", true);
    if (links.error) return 0;
    const ids = [...new Set((links.data ?? []).map((row) => row.project_id).filter((value): value is string => UUID.test(String(value))))];
    if (ids.length === 0) return 0;
    const projects = await supabase.from("network_projects").select("id, verified").in("id", ids).eq("verified", true);
    if (projects.error) return 0;
    return verifiedProjectCount(profile.id, projects.data ?? []);
  } catch {
    return 0;
  }
}

export function loadPersonPoster(handle: string): Promise<PosterLoad<PersonPoster>> {
  if (!HANDLE.test(handle)) return Promise.resolve(MISSING);
  return guarded(async (supabase) => {
    let row = rowOf(await supabase.from("public_profiles").select("*").eq("handle", handle).maybeSingle());
    if (!row) {
      // A poster link shared before a handle change keeps working: follow the rename.
      const resolved = await supabase.rpc("identity_resolve_handle", { p_handle: handle });
      const id = typeof resolved.data === "string" ? resolved.data : null;
      if (resolved.error || !id) return null;
      row = rowOf(await supabase.from("public_profiles").select("*").eq("id", id).maybeSingle());
      if (!row) return null;
    }
    const profile = mapPublicProfile(row as Parameters<typeof mapPublicProfile>[0]);
    return personPoster(profile, { verifiedProjects: await countVerifiedProjects(supabase, profile) });
  });
}
