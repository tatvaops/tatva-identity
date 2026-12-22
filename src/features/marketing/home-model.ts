import { formatCount } from "@/lib/domain/count-line";
import { isDemoRecordId } from "@/lib/domain/demo";
import { isBulkSampleId } from "@/lib/domain/sample-records";
import type { IdentitiBrand } from "@/lib/data/identiti";
import type { GigPost, JobPost, Post } from "@/lib/types/identity";

/**
 * Pure rules for the visitor home page: which numbers are worth printing, the
 * order records appear in, and the fixed entry points. No React, no database.
 */

/** Operator switches the page reads once, on the server. Off everywhere: the page as it was. */
export type HomeFeatures = Readonly<{
  /** discovery-home-passport-specimen: the specimen hero, trade rail and shorter page. */
  passportSpecimen: boolean;
  /** discovery-sample-fold: machine-made filler leaves the shelves. */
  sampleFold: boolean;
  /** posting-hire-pages: "Hire people" goes to /hire. */
  hirePages: boolean;
}>;

export const HOME_FEATURES_OFF: HomeFeatures = { passportSpecimen: false, sampleFold: false, hirePages: false };

/**
 * Machine-made filler held back from the shelves while the fold is on. A
 * shelf only carries some when it has nothing else to show, and then shows it
 * inside a collapsed "Sample listings" band.
 */
export type HomeSamples = {
  serviceBrands: IdentitiBrand[];
  productBrands: IdentitiBrand[];
  jobs: JobPost[];
  gigs: GigPost[];
  posts: Post[];
};

export const NO_SAMPLES: HomeSamples = { serviceBrands: [], productBrands: [], jobs: [], gigs: [], posts: [] };

/**
 * Real totals for the landing page, demonstration rows left out. A value is
 * null when its query failed or returned no exact count, and the page then
 * shows no number for it at all.
 */
export type HomeCounts = {
  professionals: number | null;
  gigWorkers: number | null;
  serviceBrands: number | null;
  productBrands: number | null;
  projects: number | null;
  jobs: number | null;
  gigs: number | null;
};

export const NO_COUNTS: HomeCounts = {
  professionals: null,
  gigWorkers: null,
  serviceBrands: null,
  productBrands: null,
  projects: null,
  jobs: null,
  gigs: null,
};

/**
 * Below this a home page number reads as an empty network rather than a fact
 * worth saying, so it is not printed. The directories themselves still show
 * their own live counts.
 */
export const HOME_COUNT_MIN = 25;

/** A live count worth printing on the home page, or null: unknown, not whole, or below the threshold. */
export function homeCount(value: number | null | undefined, min: number = HOME_COUNT_MIN): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const count = Math.trunc(value);
  return count >= Math.max(1, Math.trunc(min)) ? count : null;
}

/** The same number as text with Indian digit grouping, or null. */
export function homeCountText(value: number | null | undefined, min: number = HOME_COUNT_MIN): string | null {
  const count = homeCount(value, min);
  return count === null ? null : formatCount(count);
}

export type HomeStat = Readonly<{ key: string; label: string; href: string; value: number; text: string }>;

/**
 * The hero's statistics: live passports, brands and projects, each only when
 * its live count reaches the threshold. Each figure links to the directory
 * that lists exactly those records, so the number a visitor clicks is the
 * number they find.
 */
export function heroStats(counts: HomeCounts, min: number = HOME_COUNT_MIN): HomeStat[] {
  const candidates: Array<{ key: keyof HomeCounts; label: string; href: string }> = [
    { key: "professionals", label: "Professionals", href: "/professionals" },
    { key: "gigWorkers", label: "Gig workers", href: "/gig-workers" },
    { key: "serviceBrands", label: "Service brands", href: "/service-brands" },
    { key: "productBrands", label: "Product brands", href: "/product-brands" },
    { key: "projects", label: "Projects", href: "/projects" },
  ];
  return candidates.flatMap((item) => {
    const value = homeCount(counts[item.key], min);
    return value === null ? [] : [{ ...item, value, text: formatCount(value) }];
  });
}

/** 0 for a live record, 1 for a curated demonstration record, 2 for machine-made filler. */
export function recordRank(id: string | null | undefined): number {
  if (isBulkSampleId(id)) return 2;
  return isDemoRecordId(id) ? 1 : 0;
}

/** Live records first, then curated demonstrations, then filler; otherwise the order is kept. */
export function liveFirst<T extends { id: string }>(rows: readonly T[]): T[] {
  return rows
    .map((row, index) => ({ row, index, rank: recordRank(row.id) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ row }) => row);
}

type ShowcaseProject = { id: string; verified: boolean; coverImageUrl: string | null };

/** Demonstration projects are never verified (completedCheck), so only live work is split by it. */
function showcaseRank(project: ShowcaseProject): number {
  const base = recordRank(project.id);
  if (base > 0) return base + 1;
  return project.verified ? 0 : 1;
}

/**
 * Projects for the proof-of-work shelf from one or more lists: those with a
 * cover photograph only, each once, live verified work first, then other live
 * work, then curated demonstrations, then filler. Within a group the lists'
 * own order is kept.
 */
export function orderShowcaseProjects<T extends ShowcaseProject>(lists: ReadonlyArray<readonly T[]>, limit: number): T[] {
  const seen = new Set<string>();
  const merged: Array<{ project: T; index: number; rank: number }> = [];
  for (const list of lists) {
    for (const project of list) {
      if (!project.coverImageUrl?.trim() || seen.has(project.id)) continue;
      seen.add(project.id);
      merged.push({ project, index: merged.length, rank: showcaseRank(project) });
    }
  }
  merged.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return merged.slice(0, Math.max(0, Math.trunc(limit))).map(({ project }) => project);
}

/** a[0], b[0], a[1], b[1] … then whatever is left of the longer list. */
export function interleave<A, B>(a: readonly A[], b: readonly B[]): Array<A | B> {
  const out: Array<A | B> = [];
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if (index < a.length) out.push(a[index] as A);
    if (index < b.length) out.push(b[index] as B);
  }
  return out;
}

/**
 * Trades a visitor most often looks for, as directory filters. Site trades go
 * to the gig worker directory's skill filter, which also matches skill
 * passport entries ("Site carpentry"); office roles go to the professional
 * directory.
 */
export const TRADE_RAIL: ReadonlyArray<Readonly<{ label: string; href: string }>> = [
  { label: "Carpenters", href: "/gig-workers?skill=Carpentry" },
  { label: "Electricians", href: "/gig-workers?skill=Electrical" },
  { label: "Plumbers", href: "/gig-workers?skill=Plumbing" },
  { label: "Masons", href: "/gig-workers?skill=Masonry" },
  { label: "Welders", href: "/gig-workers?skill=Welding" },
  { label: "Painters", href: "/gig-workers?skill=Painting" },
  { label: "Site engineers", href: "/professionals?skill=Site%20engineering" },
  { label: "Interior designers", href: "/professionals?q=Interior" },
];

/** Where "Hire people" goes: the hire-by-trade pages when that switch is on, otherwise the professional directory. */
export function hireHref(hirePages: boolean): string {
  return hirePages ? "/hire" : "/professionals";
}
