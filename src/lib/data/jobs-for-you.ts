import { getOrganisationsByIds, listGigs, listJobs, viewerBlockedIds } from "@/lib/data/network";
import { loadViewerOpening, prefersGigWork } from "@/lib/data/opening-context";
import { getAuthContext, type ListResult } from "@/lib/data/query";
import {
  gigMatchTarget,
  jobMatchTarget,
  matchMemberFrom,
  openingMatchReadiness,
  rankOpenings,
  scoreOpening,
  type OpeningMatchReadiness,
  type OpeningMatchReason,
  type OpeningMatchTarget,
} from "@/lib/domain/opening-match";
import { isFeatureEnabled } from "@/lib/features/flags";
import { createServerSupabase } from "@/lib/supabase/server";
import type { GigPost, JobPost, Organisation } from "@/lib/types/identity";

/**
 * "For you" on the jobs, careers and gigs boards: the open roles or gigs that
 * fit the signed-in member, with the reason for each.
 *
 * Listings come through listJobs / listGigs, so the board's own rules (open,
 * published, readable by this member under RLS) apply unchanged. Everything is
 * read with the member's own client. One capped read of the list, one of the
 * member's skills, then, for the few best candidates only, their organisations
 * and which of them the member already applied to.
 */

/** Operator switch (/admin/features). Off: the boards render exactly as they did before. */
export const JOBS_FOR_YOU_FEATURE = "posting-jobs-for-you";

/** Newest open listings scanned per board view: two board pages. */
const SCAN = 48;

/** Most openings shown. Phones scroll through all of them; wide screens show the first four. */
export const FOR_YOU_LIMIT = 6;

export type ForYouItem<T> = {
  opening: T;
  organisation: Organisation | null;
  reasons: OpeningMatchReason[];
  /** The member's own words that matched, for a one-line card: "Carpentry · Pune". */
  summary: string | null;
  /** Orders the list only. Never shown. */
  score: number;
};

export type ForYouBoard<T> = {
  items: ForYouItem<T>[];
  /** What the member's passport gives the matcher, for the nudge when it is too little. */
  readiness: OpeningMatchReadiness;
  /**
   * Nothing is shown, yet open listings do fit the passport: every one is the member's own
   * posting, their own organisation's, one they applied to, or from someone they blocked. The
   * board must not then say that nothing names their skills.
   */
  leftOut: boolean;
};

type ForYouSource<T> = {
  list: () => Promise<ListResult<T>>;
  target: (item: T) => OpeningMatchTarget;
  /** The member who posted it, when the listing records one. */
  postedBy: (item: T) => string | null;
  applied: (profileId: string, ids: string[]) => Promise<ReadonlySet<string>>;
};

/** Ids among `ids` this member has an application for, in any state. Empty when the read fails. */
async function appliedJobIds(profileId: string, ids: string[]): Promise<ReadonlySet<string>> {
  const supabase = await createServerSupabase();
  if (!supabase || ids.length === 0) return new Set();
  const { data, error } = await supabase
    .from("job_applications")
    .select("job_id")
    .eq("profile_id", profileId)
    .in("job_id", ids);
  if (error) return new Set();
  return new Set((data ?? []).map((row) => String(row.job_id)));
}

async function appliedGigIds(profileId: string, ids: string[]): Promise<ReadonlySet<string>> {
  const supabase = await createServerSupabase();
  if (!supabase || ids.length === 0) return new Set();
  const { data, error } = await supabase
    .from("gig_applications")
    .select("gig_id")
    .eq("profile_id", profileId)
    .in("gig_id", ids);
  if (error) return new Set();
  return new Set((data ?? []).map((row) => String(row.gig_id)));
}

/**
 * Null when nothing should render: the switch is off, nobody is signed in, the
 * member has no passport yet, or a read failed (the board shows its own notice).
 */
async function loadForYou<T extends { id: string; organisationId: string }>(
  source: ForYouSource<T>,
  limit: number,
): Promise<ForYouBoard<T> | null> {
  if (!(await isFeatureEnabled(JOBS_FOR_YOU_FEATURE))) return null;
  const session = await getAuthContext();
  const profile = session.profile;
  if (!session.userId || !profile) return null;

  const [viewer, openings] = await Promise.all([loadViewerOpening(), source.list()]);
  // Unread skills would make the nudge ask for skills the member may already list.
  if (!viewer.skillsKnown || !openings.meta.configured || openings.meta.error) return null;

  // Catalogue skills and Skill Passport skills; roles, specialisation and places come from the passport.
  const member = matchMemberFrom(profile, viewer.skills);
  const readiness = openingMatchReadiness(member);
  if (!readiness.canMatch) return { items: [], readiness, leftOut: false };

  // Twice the limit, so openings dropped below can be replaced from the same read.
  const ranked = rankOpenings(
    openings.data.filter((item) => source.postedBy(item) !== profile.id),
    member,
    source.target,
    limit * 2,
  );
  if (ranked.length === 0) {
    // The member's own postings are never offered to them, but one that fits is still an open listing that fits.
    const ownMatch = openings.data.some(
      (item) => source.postedBy(item) === profile.id && scoreOpening(member, source.target(item)).score > 0,
    );
    return { items: [], readiness, leftOut: ownMatch };
  }

  const [applied, blocked, organisations] = await Promise.all([
    source.applied(
      profile.id,
      ranked.map(({ item }) => item.id),
    ),
    viewerBlockedIds(),
    getOrganisationsByIds(ranked.map(({ item }) => item.organisationId)),
  ]);
  const blockedIds = new Set(blocked);
  const orgById = new Map(organisations.map((org) => [org.id, org]));

  const items: ForYouItem<T>[] = [];
  for (const { item, match } of ranked) {
    if (applied.has(item.id)) continue;
    const poster = source.postedBy(item);
    if (poster && blockedIds.has(poster)) continue;
    const organisation = orgById.get(item.organisationId) ?? null;
    // The member's own organisation's openings are theirs to fill, not to be offered.
    if (organisation?.isOwner) continue;
    items.push({ opening: item, organisation, reasons: match.reasons, summary: match.summary ?? null, score: match.score });
    if (items.length >= limit) break;
  }
  // Openings fitted (ranked is never empty here), so an empty list means all of them were left out above.
  return { items, readiness, leftOut: items.length === 0 };
}

/** Open roles that fit the signed-in member, best first. */
export function loadJobsForYou(limit = FOR_YOU_LIMIT): Promise<ForYouBoard<JobPost> | null> {
  return loadForYou<JobPost>(
    {
      list: () => listJobs({}, { page: 1, pageSize: SCAN }),
      target: jobMatchTarget,
      postedBy: (job) => job.recruiterProfileId,
      applied: appliedJobIds,
    },
    limit,
  );
}

/** Open gigs that fit the signed-in member, best first (nearest first among equals). */
export function loadGigsForYou(limit = FOR_YOU_LIMIT): Promise<ForYouBoard<GigPost> | null> {
  return loadForYou<GigPost>(
    {
      list: () => listGigs({}, { page: 1, pageSize: SCAN }),
      target: gigMatchTarget,
      postedBy: () => null,
      applied: appliedGigIds,
    },
    limit,
  );
}

/** One opening for the feed's "Openings for you": a job or a gig, with the words that matched. */
export type FeedOpening =
  | { kind: "job"; item: ForYouItem<JobPost> }
  | { kind: "gig"; item: ForYouItem<GigPost> };

/** Most openings the feed shows: a phone strip of six, or the first three in the wide rail. */
export const FEED_OPENINGS_LIMIT = 6;

export type FeedOpenings = {
  items: FeedOpening[];
  /** The member works gigs first (open to gigs, or a gig occupation): "See more" goes to Gigs. */
  prefersGigs: boolean;
};

/**
 * Open jobs and gigs that fit the signed-in member, best first, for the feed.
 * Ties go to the kind of work the member prefers (gigs for "open to gigs" and
 * gig occupations). Null when For you is off, nobody is signed in, or a read
 * failed: the feed then shows nothing here.
 */
export async function loadOpeningsForYou(limit = FEED_OPENINGS_LIMIT): Promise<FeedOpenings | null> {
  const [jobs, gigs, viewer] = await Promise.all([loadJobsForYou(limit), loadGigsForYou(limit), loadViewerOpening()]);
  if (!jobs && !gigs) return null;
  const gigsFirst = prefersGigWork(viewer);
  const merged: (FeedOpening & { order: number })[] = [
    ...(jobs?.items ?? []).map((item, index) => ({ kind: "job" as const, item, order: (gigsFirst ? 1 : 0) + index * 2 })),
    ...(gigs?.items ?? []).map((item, index) => ({ kind: "gig" as const, item, order: (gigsFirst ? 0 : 1) + index * 2 })),
  ];
  merged.sort((a, b) => b.item.score - a.item.score || a.order - b.order);
  const items = merged
    .slice(0, Math.max(0, limit))
    .map((entry): FeedOpening => (entry.kind === "job" ? { kind: "job", item: entry.item } : { kind: "gig", item: entry.item }));
  return { items, prefersGigs: gigsFirst };
}
