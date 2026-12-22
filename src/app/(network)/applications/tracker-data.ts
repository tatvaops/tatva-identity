import { createServerSupabase } from "@/lib/supabase/server";
import { getOrganisationsByIds } from "@/lib/data/network";
import { mapGig, mapJob } from "@/lib/data/mappers";
import { isUuidSyntax } from "@/lib/data/query";
import { listMyGigApplications, listMyJobApplications } from "@/lib/data/workspace";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { gigFacts, jobFacts } from "@/lib/domain/opening-facts";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import type { ApplicationTrackerRow } from "@/features/jobs/applications-view";
import type { GigPost, JobPost, OpportunityApplication, Organisation } from "@/lib/types/identity";

/*
 * The member's own applications with the opening and employer behind each one,
 * read as the member (row rules decide what is visible). A failed read of either
 * list is reported, never turned into "no applications"; an opening that could
 * not be read is told apart from one that was removed.
 */

export type ApplicationTrackerLoad = {
  rows: ApplicationTrackerRow[];
  /** Which list could not be read. Its rows are missing, so no count or empty state may be drawn from them. */
  failed: { jobs: boolean; gigs: boolean };
  /** False when the app has no database configured. */
  configured: boolean;
  /** The first read error, for the notice. */
  error: string | null;
};

/** PostgREST takes the ids in the URL, so long lists are read in slices. */
const ID_CHUNK = 100;

type Openings<T> = { byId: Map<string, T>; failed: boolean };

async function readOpenings<T extends { id: string }>(
  table: "job_posts" | "gig_posts",
  ids: string[],
  map: (row: never) => T,
): Promise<Openings<T>> {
  const unique = [...new Set(ids.filter(isUuidSyntax))];
  const byId = new Map<string, T>();
  if (unique.length === 0) return { byId, failed: false };
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return { byId, failed: true };
    const slices: string[][] = [];
    for (let index = 0; index < unique.length; index += ID_CHUNK) slices.push(unique.slice(index, index + ID_CHUNK));
    const results = await Promise.all(slices.map((slice) => supabase.from(table).select("*").in("id", slice)));
    for (const result of results) {
      if (result.error) return { byId: new Map(), failed: true };
      for (const row of result.data ?? []) {
        const opening = map(row as never);
        byId.set(opening.id, opening);
      }
    }
    return { byId, failed: false };
  } catch {
    return { byId: new Map(), failed: true };
  }
}

/** Removed or hidden (read fine, no row) is told apart from a read that failed. */
function unavailable(
  kind: "job" | "gig",
  failed: boolean,
): Pick<ApplicationTrackerRow, "openingId" | "title" | "href" | "facts" | "opening"> {
  return {
    openingId: null,
    title: kind === "job" ? "Job" : "Gig",
    href: kind === "job" ? "/jobs" : "/gigs",
    facts: [],
    opening: failed ? "failed" : "gone",
  };
}

function present(items: Array<string | null | undefined>): string[] {
  return items.filter((item): item is string => Boolean(item?.trim()));
}

function employerOf(organisation: Organisation | undefined): ApplicationTrackerRow["employer"] {
  if (!organisation?.name?.trim() || !organisation.slug) return null;
  return {
    name: organisation.name,
    logoPath: organisation.logoPath,
    href: brandPublicHref(organisation.passportKind, organisation.slug),
    messageHref: `/messages?org=${encodeURIComponent(organisation.slug)}`,
  };
}

function jobRow(application: OpportunityApplication, job: JobPost | undefined, failed: boolean, organisations: Map<string, Organisation>): ApplicationTrackerRow {
  const base = { id: application.id, kind: "job" as const, status: application.status, createdAt: application.createdAt };
  if (!job) return { ...base, ...unavailable("job", failed), employer: null };
  // The same display rules as the boards: seed filler ("Demonstration band") is not printed as a fact.
  const facts = jobFacts(job);
  return {
    ...base,
    openingId: job.id,
    title: job.title,
    href: `/jobs/${job.id}`,
    facts: present([facts.city, job.employmentType ? employmentTypeLabel(job.employmentType) : null, facts.pay]),
    opening: job.closedAt ? "closed" : "open",
    employer: employerOf(organisations.get(job.organisationId)),
  };
}

function gigRow(application: OpportunityApplication, gig: GigPost | undefined, failed: boolean, organisations: Map<string, Organisation>): ApplicationTrackerRow {
  const base = { id: application.id, kind: "gig" as const, status: application.status, createdAt: application.createdAt };
  if (!gig) return { ...base, ...unavailable("gig", failed), employer: null };
  const facts = gigFacts(gig);
  // A gig whose seats are all taken no longer takes applications either.
  const closed = Boolean(gig.closedAt) || facts.full;
  return {
    ...base,
    openingId: gig.id,
    title: gig.title,
    href: `/gigs/${gig.id}`,
    facts: present([facts.trade, facts.site, facts.pay]),
    opening: closed ? "closed" : "open",
    employer: employerOf(organisations.get(gig.organisationId)),
  };
}

export async function loadApplicationTracker(
  profileId: string,
  options: { employers: boolean },
): Promise<ApplicationTrackerLoad> {
  const [jobs, gigs] = await Promise.all([listMyJobApplications(profileId), listMyGigApplications(profileId)]);
  const failed = { jobs: Boolean(jobs.meta.error), gigs: Boolean(gigs.meta.error) };
  const [jobPosts, gigPosts] = await Promise.all([
    readOpenings("job_posts", jobs.data.map((row) => row.entityId), mapJob as (row: never) => JobPost),
    readOpenings("gig_posts", gigs.data.map((row) => row.entityId), mapGig as (row: never) => GigPost),
  ]);
  // The employer's name and logo. Decorative: a failed lookup only drops them.
  const organisationIds = options.employers
    ? [...jobPosts.byId.values(), ...gigPosts.byId.values()].map((opening) => opening.organisationId)
    : [];
  const organisations = new Map(
    (await getOrganisationsByIds(organisationIds).catch(() => [] as Organisation[])).map((org) => [org.id, org] as const),
  );
  const rows = [
    ...jobs.data.map((application) =>
      jobRow(application, jobPosts.byId.get(application.entityId), jobPosts.failed, organisations),
    ),
    ...gigs.data.map((application) =>
      gigRow(application, gigPosts.byId.get(application.entityId), gigPosts.failed, organisations),
    ),
  ];
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    rows,
    failed,
    configured: jobs.meta.configured && gigs.meta.configured,
    error: jobs.meta.error ?? gigs.meta.error ?? null,
  };
}
