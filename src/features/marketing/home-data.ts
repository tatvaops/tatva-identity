import { unstable_cache } from "next/cache";
import {
  getCachedIdentitiBrands,
  listFeaturedProjects,
  listIdentitiBrands,
  type IdentitiBrand,
  type IdentitiProject,
} from "@/lib/data/identiti";
import {
  GIG_OCCUPATIONS,
  OPEN_GIG_SEATS_FILTER,
  PROFESSIONAL_OCCUPATIONS,
  PUBLIC_DIRECTORY_CACHE_REVALIDATE,
  getCachedPeopleDirectory,
  getCachedProjects,
  getOrganisationsByIds,
  getProfilesByIds,
  hiddenAuthorIds,
  listFeedPosts,
  listGigs,
  listJobs,
  listProjects,
  listPublicProfiles,
  viewerBlockedIds,
} from "@/lib/data/network";
import { countLive, type CountLiveFilters } from "@/lib/data/count-live";
import { DirectoryReadError, recoverFailedRead } from "@/lib/data/list-guards";
import { mapGig, mapJob, mapPost, mapProject } from "@/lib/data/mappers";
import { listFail, listOk, unconfiguredList } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import {
  BULK_SAMPLE_ID_PREFIXES,
  SAMPLE_FOLD_FEATURE,
  bulkSampleOnlyFilter,
  partitionSamples,
  seedIdExclusionFilters,
} from "@/lib/domain/sample-records";
import { sortGigsNearby } from "@/lib/domain/search-rank";
import { UNNAMED_PROFILE_FILTER } from "@/lib/domain/unnamed-profile";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";
import { createServerSupabase } from "@/lib/supabase/server";
import { HOME_POSTS_SHOWN, cachedThenLive, failedRead as failed, homePostsPageSize } from "@/features/marketing/home-retry";
import {
  HOME_FEATURES_OFF,
  liveFirst,
  orderShowcaseProjects,
  type HomeCounts,
  type HomeFeatures,
  type HomeSamples,
} from "@/features/marketing/home-model";
import { HOME_SPECIMEN_FEATURE, type PassportSpecimen } from "@/features/marketing/specimen";
import { getPassportSpecimen } from "@/features/marketing/specimen-data";
import type { GigPost, JobPost, NetworkProject, Organisation, Post, PublicProfile } from "@/lib/types/identity";

export type { HomeCounts, HomeFeatures, HomeSamples } from "@/features/marketing/home-model";

export type HomePayload = {
  serviceBrands: IdentitiBrand[];
  productBrands: IdentitiBrand[];
  professionals: PublicProfile[];
  gigWorkers: PublicProfile[];
  projects: IdentitiProject[];
  jobs: JobPost[];
  gigs: GigPost[];
  posts: Post[];
  /** Authors of the posts shown, for avatars and names. */
  postAuthors: PublicProfile[];
  /** Organisations behind the jobs, gigs and posts shown, for logos and names. */
  organisations: Organisation[];
  /** Live totals: demonstration rows never count. */
  counts: HomeCounts;
  /**
   * Shelves whose query failed. The page leaves these out instead of claiming
   * that nothing has been published.
   */
  unavailable: HomeShelf[];
  /** The passport the hero shows, when the specimen switch is on and one could be read. */
  specimen: PassportSpecimen | null;
  /** Filler held back from the shelves by the sample fold (see HomeSamples). */
  samples: HomeSamples;
  /** The switches this payload was read with. */
  features: HomeFeatures;
};

export type HomeShelf =
  | "professionals"
  | "gigWorkers"
  | "serviceBrands"
  | "productBrands"
  | "projects"
  | "jobs"
  | "gigs"
  | "posts";

/** A failed shelf never takes the landing page down: it simply shows nothing. */
async function soft<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch {
    return fallback;
  }
}

type Listed<T> = { data: T[]; total?: number; meta: { error: string | null } };

function failedList<T>(): Listed<T> {
  return { data: [], meta: { error: "failed" } };
}

/* ------------------------------------------------------------ Live counts */

type CountKey = "professionals" | "gigWorkers" | "projects" | "jobs" | "gigs";

/** The rows each directory lists, in countLive's terms. countLive itself leaves every demonstration row out. */
const COUNT_QUERIES: Record<CountKey, { table: string; filters: CountLiveFilters }> = {
  professionals: {
    table: "public_profiles",
    filters: { in: { occupation_mode: PROFESSIONAL_OCCUPATIONS }, or: [`full_name.not.in.${UNNAMED_PROFILE_FILTER}`] },
  },
  gigWorkers: {
    table: "public_profiles",
    filters: { in: { occupation_mode: GIG_OCCUPATIONS }, or: [`full_name.not.in.${UNNAMED_PROFILE_FILTER}`] },
  },
  projects: { table: "network_projects", filters: {} },
  jobs: { table: "job_posts", filters: { is: { closed_at: null } } },
  gigs: { table: "gig_posts", filters: { is: { closed_at: null }, or: [OPEN_GIG_SEATS_FILTER] } },
};

/**
 * One live count, shared by every visitor for a minute. The cookie-less anon
 * client sees what any visitor sees. A failed count is thrown so the cache
 * does not keep it, and comes back as null: no number, never a zero.
 */
const cachedLiveCount = unstable_cache(
  async (key: CountKey): Promise<number> => {
    const query = COUNT_QUERIES[key];
    const count = await countLive(query.table, query.filters, { anon: true });
    if (count === null) throw new DirectoryReadError();
    return count;
  },
  ["home-live-count", "v1"],
  {
    revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE,
    tags: ["home-live-counts", "people-directory-professionals", "people-directory-gig_workers", "network-projects"],
  },
);

function liveCount(key: CountKey): Promise<number | null> {
  return recoverFailedRead<number | null>(cachedLiveCount(key), () => null);
}

/** The brand directories return every public brand, so their live rows are the real total. */
function liveBrandCount(result: { data: IdentitiBrand[]; meta: { error?: string | null } }): number | null {
  if (result.meta.error && result.data.length === 0) return null;
  return result.data.filter((brand) => !isDemoRecordId(brand.id)).length;
}

/* --------------------------------------------------------------- Shelves */

/**
 * One page of a public people directory. The shared 60 second cache answers
 * first; when it holds a failed read, the live query gets one attempt.
 */
function loadPeople(directory: "professionals" | "gig_workers"): Promise<Listed<PublicProfile>> {
  return cachedThenLive<Listed<PublicProfile>>(
    () => getCachedPeopleDirectory(directory, {}, { page: 1, pageSize: 6 }),
    () =>
      listPublicProfiles(
        {
          occupationModes: directory === "gig_workers" ? GIG_OCCUPATIONS : PROFESSIONAL_OCCUPATIONS,
        },
        { pageSize: 6, withCount: true },
      ),
    failedList<PublicProfile>(),
  );
}

type BrandList = { data: IdentitiBrand[]; meta: { error: string | null } };

/**
 * Every public brand of one kind. Same rule as the people shelves: a failed
 * read held by the shared cache is not shown for its whole lifetime; the live
 * query gets one attempt first.
 */
function loadBrands(kind: "service_brand" | "product_brand"): Promise<BrandList> {
  return cachedThenLive<BrandList>(
    () => getCachedIdentitiBrands(kind),
    () => listIdentitiBrands(kind),
    { data: [], meta: { error: "failed" } },
  );
}

/** The first directory page of projects (the cover-photo fallback), with the same retry. */
function loadProjectPage(): Promise<Listed<NetworkProject>> {
  return cachedThenLive<Listed<NetworkProject>>(
    () => getCachedProjects({ page: 1, pageSize: 24 }),
    () => listProjects({ page: 1, pageSize: 24 }),
    failedList<NetworkProject>(),
  );
}

function fromDirectoryProject(project: NetworkProject): IdentitiProject {
  return {
    id: project.id,
    slug: project.slug,
    name: project.name,
    type: project.type,
    city: project.city,
    sizeLabel: null,
    valueLabel: project.valueLabel,
    durationLabel: project.durationLabel,
    youtubeUrl: project.youtubeUrl,
    youtubeDuration: null,
    coverImageUrl: project.coverImageUrl,
    summary: project.summary,
    qcNotes: project.qcNotes,
    testimonial: project.testimonial,
    customerVerified: false,
    verified: project.verified,
  };
}

/** The project directory's own columns (see listProjects). */
const PROJECT_SHELF_COLUMNS =
  "id, slug, name, summary, project_type, status, city, locality, verified, client_organisation_id, main_contractor_id, cover_image_url, youtube_url, value_label, duration_label, qc_notes, testimonial";

/**
 * Live projects with a cover photograph, verified and newest first, so real
 * delivered work leads the proof shelf however many demonstrations sort
 * before it by name. A failed read only means the shelf falls back to the
 * featured list.
 */
async function loadLiveCoverProjects(): Promise<IdentitiProject[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  let q = supabase.from("network_projects").select(PROJECT_SHELF_COLUMNS).not("cover_image_url", "is", null);
  for (const group of seedIdExclusionFilters()) q = q.or(group);
  const { data, error } = await q
    .order("verified", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id")
    .limit(6);
  if (error) return [];
  return (data ?? []).map((row) => fromDirectoryProject(mapProject(row)));
}

/*
 * Jobs, gigs and posts while the sample fold is on. The boards' own queries
 * (listJobs, listGigs, listFeedPosts) with machine-made filler left out in
 * the database, so a page of filler newer than every real listing cannot
 * crowd the shelf. Filler is read only when a shelf has nothing else.
 */

type Scope = "primary" | "samples";

const SHELF_SIZE = 4;

/** PostgREST or-groups for a scope: everything but the filler, or the filler only. */
function scopeFilters(scope: Scope): string[] {
  return scope === "samples" ? [bulkSampleOnlyFilter()] : seedIdExclusionFilters("id", BULK_SAMPLE_ID_PREFIXES);
}

/** The careers board's columns (see listJobs). */
const JOB_SHELF_COLUMNS =
  "id, organisation_id, recruiter_profile_id, title, city, employment_type, experience_label, salary_label, skills, description, responsibilities, requirements, easy_apply, closed_at, created_at";

/** The gigs board's columns (see listGigs). */
const GIG_SHELF_COLUMNS =
  "id, organisation_id, title, site_name, project_id, trade, shift_label, pay_label, distance_km, start_label, seats, duration, description, closed_at, created_at";

async function readJobs(scope: Scope): Promise<Listed<JobPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList<JobPost>();
  let q = supabase.from("job_posts").select(JOB_SHELF_COLUMNS).is("closed_at", null);
  for (const group of scopeFilters(scope)) q = q.or(group);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(SHELF_SIZE);
  if (error) return listFail<JobPost>(error.message);
  return listOk((data ?? []).map(mapJob));
}

async function readGigs(scope: Scope): Promise<Listed<GigPost>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList<GigPost>();
  // Open means it still takes applications: not closed, and seats not stated or at least one left.
  let q = supabase.from("gig_posts").select(GIG_SHELF_COLUMNS).is("closed_at", null).or(OPEN_GIG_SEATS_FILTER);
  for (const group of scopeFilters(scope)) q = q.or(group);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(SHELF_SIZE);
  if (error) return listFail<GigPost>(error.message);
  return listOk(sortGigsNearby((data ?? []).map(mapGig)));
}

async function readPosts(scope: Scope, viewerId: string | null | undefined): Promise<Listed<Post>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList<Post>();
  let q = supabase.from("posts").select("*, post_media(storage_path)").is("hidden_at", null);
  for (const group of scopeFilters(scope)) q = q.or(group);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(homePostsPageSize(viewerId));
  if (error) return listFail<Post>(error.message);
  let posts = (data ?? []).map(mapPost);
  // Blocked and muted authors are left out, exactly as on /feed.
  if (viewerId) {
    const hidden = await hiddenAuthorIds(viewerId);
    posts = posts.filter((post) => !post.authorProfileId || !hidden.has(post.authorProfileId));
  }
  return listOk(posts);
}

type Shelf<T> = { list: Listed<T>; samples: T[] };

/**
 * A shelf's rows. With the fold off, the board's own loader as before. With
 * it on, real and curated rows only; filler is read (for a collapsed band)
 * only when the shelf would otherwise be empty, never when its read failed.
 */
async function loadShelf<T>(
  fold: boolean,
  board: () => Promise<Listed<T>>,
  read: (scope: Scope) => Promise<Listed<T>>,
): Promise<Shelf<T>> {
  if (!fold) return { list: await soft(board, failedList<T>()), samples: [] };
  const list = await soft(() => read("primary"), failedList<T>());
  if (list.meta.error || list.data.length > 0) return { list, samples: [] };
  const samples = await soft(() => read("samples"), failedList<T>());
  return { list, samples: samples.data };
}

/** The switches the page depends on. One cached flags read answers all three. */
async function loadHomeFeatures(): Promise<HomeFeatures> {
  const [passportSpecimen, sampleFold, hirePages] = await Promise.all([
    isFeatureEnabled(HOME_SPECIMEN_FEATURE),
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
    isFeatureEnabled(SURFACE_FLAGS.hirePages),
  ]);
  return { passportSpecimen, sampleFold, hirePages };
}

/**
 * Everything the landing page shows, read from the same loaders the
 * directories use. People come from the public directories in their A to Z
 * order; projects are the ones that carry a cover photograph, live work first.
 *
 * `viewerId` is the signed-in member, if any. The posts shelf then leaves out
 * authors they have blocked or muted, exactly as /feed does, and people they
 * blocked are left off the page.
 */
export async function getHomePayload(viewerId?: string | null): Promise<HomePayload> {
  const features = await soft(loadHomeFeatures, HOME_FEATURES_OFF);
  const fold = features.sampleFold;
  const [
    professionals,
    gigWorkers,
    serviceBrands,
    productBrands,
    liveCovers,
    featured,
    projectPage,
    jobs,
    gigs,
    posts,
    specimen,
    blocked,
    [professionalCount, gigWorkerCount, projectCount, jobCount, gigCount],
  ] = await Promise.all([
    loadPeople("professionals"),
    loadPeople("gig_workers"),
    loadBrands("service_brand"),
    loadBrands("product_brand"),
    soft(loadLiveCoverProjects, [] as IdentitiProject[]),
    soft(() => listFeaturedProjects(12), [] as IdentitiProject[]),
    loadProjectPage(),
    loadShelf(fold, () => listJobs({}, { pageSize: SHELF_SIZE, page: 1 }), readJobs),
    loadShelf(fold, () => listGigs({}, { pageSize: SHELF_SIZE, page: 1 }), readGigs),
    loadShelf(
      fold,
      () => listFeedPosts({ pageSize: homePostsPageSize(viewerId), page: 1, viewerId }),
      (scope) => readPosts(scope, viewerId),
    ),
    features.passportSpecimen ? soft(getPassportSpecimen, null) : Promise.resolve(null),
    viewerId ? soft(viewerBlockedIds, [] as string[]) : Promise.resolve([] as string[]),
    Promise.all([
      liveCount("professionals"),
      liveCount("gigWorkers"),
      liveCount("projects"),
      liveCount("jobs"),
      liveCount("gigs"),
    ]),
  ]);
  const blockedIds = new Set(blocked);
  const visible = (person: PublicProfile) => !blockedIds.has(person.id);

  const shownPosts = posts.list.data.slice(0, HOME_POSTS_SHOWN);
  const samplePosts = posts.samples.slice(0, HOME_POSTS_SHOWN);

  // Covered projects from every source, each once: live work first, then the curated demonstrations.
  const projects = orderShowcaseProjects([liveCovers, featured, projectPage.data.map(fromDirectoryProject)], 6);

  // With the fold on, brand filler stays off the shelves; it is kept only for a shelf that has nothing else.
  const services = partitionSamples(serviceBrands.data, { enabled: fold });
  const products = partitionSamples(productBrands.data, { enabled: fold });
  // The directories list brands by name. The specimen page leads with live organisations however many demonstrations sort first.
  const leadingBrands = (brands: IdentitiBrand[]) => (features.passportSpecimen ? liveFirst(brands) : brands).slice(0, 6);
  const samples: HomeSamples = {
    serviceBrands: services.primary.length === 0 ? services.samples.slice(0, SHELF_SIZE) : [],
    productBrands: products.primary.length === 0 ? products.samples.slice(0, SHELF_SIZE) : [],
    jobs: jobs.samples,
    gigs: gigs.samples,
    posts: samplePosts,
  };

  const authorIds = [...shownPosts, ...samplePosts]
    .map((post) => post.authorProfileId)
    .filter((id): id is string => Boolean(id));
  const organisationIds = [
    ...[...jobs.list.data, ...jobs.samples].map((job) => job.organisationId),
    ...[...gigs.list.data, ...gigs.samples].map((gig) => gig.organisationId),
    ...[...shownPosts, ...samplePosts].map((post) => post.authorOrganisationId),
  ].filter((id): id is string => Boolean(id));
  const [postAuthors, organisations] = await Promise.all([
    soft(() => getProfilesByIds([...new Set(authorIds)]), [] as PublicProfile[]),
    soft(() => getOrganisationsByIds([...new Set(organisationIds)]), [] as Organisation[]),
  ]);

  return {
    serviceBrands: leadingBrands(services.primary),
    productBrands: leadingBrands(products.primary),
    professionals: professionals.data.filter(visible),
    gigWorkers: gigWorkers.data.filter(visible),
    projects,
    jobs: jobs.list.data,
    gigs: gigs.list.data,
    posts: shownPosts,
    postAuthors,
    organisations,
    counts: {
      professionals: professionalCount,
      gigWorkers: gigWorkerCount,
      serviceBrands: liveBrandCount(serviceBrands),
      productBrands: liveBrandCount(productBrands),
      projects: projectCount,
      jobs: jobCount,
      gigs: gigCount,
    },
    unavailable: (
      [
        ["professionals", failed(professionals)],
        ["gigWorkers", failed(gigWorkers)],
        ["serviceBrands", failed(serviceBrands)],
        ["productBrands", failed(productBrands)],
        ["projects", projects.length === 0 && failed(projectPage)],
        ["jobs", failed(jobs.list)],
        ["gigs", failed(gigs.list)],
        ["posts", failed(posts.list)],
      ] as const
    )
      .filter(([, down]) => down)
      .map(([key]) => key),
    // A person the viewer blocked never fronts their home page.
    specimen: specimen && !blockedIds.has(specimen.id) ? specimen : null,
    samples,
    features,
  };
}
