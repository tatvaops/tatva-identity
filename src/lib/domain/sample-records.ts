import { formatCount, pluralNoun, type CountNoun } from "@/lib/domain/count-line";
import { isDemoRecordId } from "@/lib/domain/demo";

/**
 * Bulk sample records.
 *
 * Two kinds of demonstration record exist (both are labelled "Demo"):
 *   - curated demos, written by hand: Aurum Habitat, Nandi Surfaces, Aditi Menon,
 *     the five curated jobs and four curated gigs. Ids `a0000000-…`, `aa000000-…`,
 *     `b0000000-…`, `bb000000-…`, `c0000000-…`, `d0000000-…`, `d1000000-…`,
 *     `e0000000-…`, `f0000000-…`. They read like real records and stay inline.
 *   - bulk filler, machine-made by seed_identiti_network()
 *     (supabase/migrations/20261208120000_identiti_network_seed.sql):
 *       organisations  b2100000-…  "Demonstration studio N — City",
 *                                  "Demonstration materials N — Trade",
 *                                  "Demonstration contractor N — City" (slug demo-net-…)
 *       services       b2200000-…
 *       projects       c2100000-…  "Demonstration project N — City Trade"
 *       jobs           f2100000-…  "Demonstration role: Role — City"
 *       gigs           a2100000-…  "Demonstration gig: Trade crew — City"
 *       journals       d2100000-…  "Demonstration journal N — City"
 *       journal weeks  d2200000-…  "Demonstration week N"
 *       posts          e2100000-…  "Demonstration network post. Fictional update N …"
 *     Their first id group has three hex digits whose third is not 0, then five
 *     zeros. Boards fold these under a "Sample listings" band (SampleFold,
 *     switch discovery-sample-fold) so live and curated records lead.
 *
 * The id is the authority: a later copy fix may rename the filler (see
 * supabase/proposals/fix_demo_record_copy.sql), but ids never change. Wording is
 * only consulted when no id is given, and a live id is never treated as filler.
 */

/** Operator switch for the fold. Callers check it; SampleFold itself does not. */
export const SAMPLE_FOLD_FEATURE = "discovery-sample-fold";

const BULK_SAMPLE_ID = /^[0-9a-f]{2}[1-9a-f]0{5}-0000-4000-8000-0{6}[0-9a-f]{6}$/;

const BULK_SAMPLE_TEXT: readonly RegExp[] = [
  /^Demonstration role: /,
  /^Demonstration gig: /,
  /^Demonstration (?:studio|materials|contractor|project|journal) \d+ — /,
  /^Demonstration network post\./,
  /^Demonstration week \d+$/,
];

const BULK_SAMPLE_SLUG_PREFIX = "demo-net-";

/** The fields a list row usually has; any subset is enough. */
export type SampleCandidate = Readonly<{
  id?: string | null;
  title?: string | null;
  name?: string | null;
  body?: string | null;
  slug?: string | null;
}>;

export type SamplePartition<T> = { primary: T[]; samples: T[] };

/** True for an id written by the bulk network seed. Curated demo and live ids are false. */
export function isBulkSampleId(id: string | null | undefined): boolean {
  if (typeof id !== "string" || id.length !== 36) return false;
  return BULK_SAMPLE_ID.test(id.toLowerCase());
}

function text(value: string | null | undefined) {
  return typeof value === "string" ? value.trim() : "";
}

function matchesBulkWording(record: SampleCandidate) {
  if (text(record.slug).startsWith(BULK_SAMPLE_SLUG_PREFIX)) return true;
  const values = [text(record.title), text(record.name), text(record.body)].filter(Boolean);
  return values.some((value) => BULK_SAMPLE_TEXT.some((pattern) => pattern.test(value)));
}

/**
 * True for machine-made bulk filler. Decided by the id when there is one; a
 * live id is never filler, whatever the row says. Without an id, the seed's
 * exact wording ("Demonstration role: …", slug "demo-net-…") decides.
 */
export function isBulkSample(record: SampleCandidate | null | undefined): boolean {
  if (!record) return false;
  const id = text(record.id);
  if (id) {
    if (isBulkSampleId(id)) return true;
    if (!isDemoRecordId(id)) return false;
  }
  return matchesBulkWording(record);
}

type PartitionOptions = Readonly<{
  /** The fold's switch. False keeps every row in `primary`, in order (today's lists). */
  enabled?: boolean;
}>;

/**
 * Splits rows into `primary` (live and curated, in their original order) and
 * `samples` (bulk filler, in their original order). Pass `candidate` when the
 * row keeps its id or title under other names.
 */
export function partitionSamples<T extends SampleCandidate>(
  rows: readonly T[],
  options?: PartitionOptions,
): SamplePartition<T>;
export function partitionSamples<T>(
  rows: readonly T[],
  options: PartitionOptions & { candidate: (row: T) => SampleCandidate | null | undefined },
): SamplePartition<T>;
export function partitionSamples<T>(
  rows: readonly T[],
  options: PartitionOptions & { candidate?: (row: T) => SampleCandidate | null | undefined } = {},
): SamplePartition<T> {
  if (options.enabled === false) return { primary: [...rows], samples: [] };
  const pick = options.candidate ?? ((row: T) => row as unknown as SampleCandidate);
  const primary: T[] = [];
  const samples: T[] = [];
  for (const row of rows) {
    if (isBulkSample(pick(row))) samples.push(row);
    else primary.push(row);
  }
  return { primary, samples };
}

/** "30 fictional jobs that show how IDENTITI works", for the fold's band. */
export function sampleFoldDetail(count: number, noun: CountNoun): string {
  const whole = Math.max(0, Math.trunc(count));
  return `${formatCount(whole)} fictional ${pluralNoun(whole, noun)} that ${whole === 1 ? "shows" : "show"} how IDENTITI works`;
}

/*
 * Database filters.
 *
 * `id` columns are uuid, and Postgres has no LIKE for uuid: PostgREST answers
 * `.like("id", …)` / `.not("id", "like", …)` with error 42883 ("operator does
 * not exist: uuid ~~ unknown"). Seeded ids are instead excluded by uuid ranges,
 * which Postgres compares natively and which use the primary key index. Every
 * seeded record of prefix P lies in P-0000-4000-8000-000000000000 …
 * P-0000-4000-8000-000000ffffff; a random live v4 id practically never does.
 */

/**
 * First id group of every seeded demonstration record in supabase/**.sql.
 * sample-records.test.ts fails when a seed adds a prefix that is missing here.
 */
export const DEMO_ID_PREFIXES: readonly string[] = [
  "a0000000",
  "aa000000",
  "b0000000",
  "bb000000",
  "c0000000",
  "d0000000",
  "d1000000",
  "e0000000",
  "f0000000",
  "a2100000",
  "b2100000",
  "b2200000",
  "c2100000",
  "d2100000",
  "d2200000",
  "e2100000",
  "f2100000",
];

/** The bulk filler's prefixes: the network seed's three-digit form. */
export const BULK_SAMPLE_ID_PREFIXES: readonly string[] = DEMO_ID_PREFIXES.filter((prefix) =>
  isBulkSampleId(`${prefix}-0000-4000-8000-000000000001`),
);

const SAFE_COLUMN = /^[a-z_][a-z0-9_]*$/;

function seedRange(prefix: string) {
  return { low: `${prefix}-0000-4000-8000-000000000000`, high: `${prefix}-0000-4000-8000-000000ffffff` };
}

function column(name: string) {
  if (!SAFE_COLUMN.test(name)) throw new Error(`Unsupported column name for a seed filter: ${name}`);
  return name;
}

/**
 * PostgREST or-groups that leave out seeded records, one group per prefix. AND
 * them by applying each with its own `.or(group)`. Defaults to every seeded
 * demonstration record (live rows only); pass BULK_SAMPLE_ID_PREFIXES to drop
 * only the bulk filler and keep curated demos.
 */
export function seedIdExclusionFilters(idColumn = "id", prefixes: readonly string[] = DEMO_ID_PREFIXES): string[] {
  const col = column(idColumn);
  return prefixes.map((prefix) => {
    const { low, high } = seedRange(prefix);
    return `${col}.lt.${low},${col}.gt.${high}`;
  });
}

/**
 * One PostgREST or-group matching only seeded ids (apply with a single `.or()`).
 * Defaults to every demonstration record, for an operator's "Demo" tab.
 */
export function seedIdOnlyFilter(idColumn = "id", prefixes: readonly string[] = DEMO_ID_PREFIXES): string {
  const col = column(idColumn);
  return prefixes
    .map((prefix) => {
      const { low, high } = seedRange(prefix);
      return `and(${col}.gte.${low},${col}.lte.${high})`;
    })
    .join(",");
}

/** One PostgREST or-group matching only bulk filler ids, for sizing a fold with a head count. */
export function bulkSampleOnlyFilter(idColumn = "id"): string {
  return seedIdOnlyFilter(idColumn, BULK_SAMPLE_ID_PREFIXES);
}
