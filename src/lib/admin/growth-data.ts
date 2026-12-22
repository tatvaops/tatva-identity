import { requirePlatformAdminResult } from "@/lib/admin/access";
import { bucketByWeek, chunk, createLimiter, lastIstWeeks, type GrowthWeek, type Limiter } from "@/lib/admin/growth-metrics";
import type { createAdminSupabase } from "@/lib/supabase/admin";

/**
 * Operator growth dashboard loader. Server-only: it reads with the service role
 * and re-checks the operator gate itself, so it is safe even if a caller forgets.
 *
 * Every figure is a real count. A failed query yields `null` ("Unavailable" in
 * the UI), never 0. Demonstration rows are identified through `seed_manifest`
 * and subtracted; when that cannot be done the metric says so. A row counts as
 * demonstration when it is on the manifest itself or when the profile or
 * organisation it belongs to is, which is how the database treats listings of a
 * demonstration organisation (see `trust_listing_refusal`).
 *
 * Query budget per page load: seed manifest (1–5 pages, only the kinds used
 * here), then per metric one head count, one windowed read (paged, capped) and
 * a few chunked reads for demonstration rows. Every request goes through one
 * limiter, so at most MAX_CONCURRENT are in flight however many are queued.
 */

type AdminClient = NonNullable<ReturnType<typeof createAdminSupabase>>;

type Where = { column: string; op: "eq"; value: string | boolean } | { column: string; op: "notNull" };

type MetricSpec = {
  key: string;
  label: string;
  group: GrowthGroup;
  /** What one unit of this metric is. */
  description: string;
  table: string;
  /** Timestamp column the weekly series is bucketed on. */
  timeColumn: string;
  /** Shown when the timestamp is not the moment the label implies. */
  timeNote?: string;
  where: readonly Where[];
  /**
   * How demonstration rows are recognised. A row is a demonstration row when ANY
   * of these columns holds an id that the manifest lists under that kind.
   */
  seed: readonly SeedMatch[];
};

type SeedMatch = { kind: string; column: string };

export type GrowthGroup = "People" | "Organisations and work" | "Trust" | "Content and network";

export const GROWTH_GROUPS: readonly GrowthGroup[] = ["People", "Organisations and work", "Trust", "Content and network"];

const SPECS: readonly MetricSpec[] = [
  {
    key: "members",
    label: "Profiles created",
    group: "People",
    description: "Member profiles created, including accounts an operator set up on a person's behalf",
    table: "profiles",
    timeColumn: "created_at",
    where: [],
    seed: [{ kind: "profile", column: "id" }],
  },
  {
    key: "members_with_photo",
    label: "Profiles with a photo",
    group: "People",
    description: "Profiles that currently have a profile photo",
    table: "profiles",
    timeColumn: "created_at",
    timeNote: "Charted by the week the profile was created; the upload date of a photo is not recorded.",
    where: [{ column: "avatar_path", op: "notNull" }],
    seed: [{ kind: "profile", column: "id" }],
  },
  {
    key: "organisations",
    label: "Organisations",
    group: "Organisations and work",
    description: "Organisation and brand pages created",
    table: "organisations",
    timeColumn: "created_at",
    where: [],
    seed: [{ kind: "organisation", column: "id" }],
  },
  {
    key: "projects",
    label: "Projects",
    group: "Organisations and work",
    description: "Projects added",
    table: "network_projects",
    timeColumn: "created_at",
    where: [],
    seed: [
      { kind: "project", column: "id" },
      { kind: "organisation", column: "client_organisation_id" },
      { kind: "organisation", column: "main_contractor_id" },
    ],
  },
  {
    key: "jobs",
    label: "Jobs posted",
    group: "Organisations and work",
    description: "Job listings created, open or closed",
    table: "job_posts",
    timeColumn: "created_at",
    where: [],
    seed: [
      { kind: "job", column: "id" },
      { kind: "organisation", column: "organisation_id" },
    ],
  },
  {
    key: "gigs",
    label: "Gigs posted",
    group: "Organisations and work",
    description: "Gig listings created, open or closed",
    table: "gig_posts",
    timeColumn: "created_at",
    where: [],
    seed: [
      { kind: "gig", column: "id" },
      { kind: "organisation", column: "organisation_id" },
    ],
  },
  {
    key: "job_applications",
    label: "Job applications",
    group: "Organisations and work",
    description: "Applications submitted to jobs",
    table: "job_applications",
    timeColumn: "created_at",
    where: [],
    seed: [{ kind: "profile", column: "profile_id" }],
  },
  {
    key: "gig_applications",
    label: "Gig applications",
    group: "Organisations and work",
    description: "Applications submitted to gigs",
    table: "gig_applications",
    timeColumn: "created_at",
    where: [],
    seed: [{ kind: "profile", column: "profile_id" }],
  },
  {
    key: "verifications_approved",
    label: "Verifications approved",
    group: "Trust",
    description: "Passport verification requests an operator approved",
    table: "verification_requests",
    timeColumn: "reviewed_at",
    timeNote: "Charted by the week of the operator decision. Approvals with no recorded decision time count in the total only.",
    where: [{ column: "status", op: "eq", value: "approved" }],
    seed: [{ kind: "profile", column: "profile_id" }],
  },
  {
    key: "credentials_added",
    label: "Credentials added",
    group: "Trust",
    description: "Certificates and licences members added to their passport, in any verification state",
    table: "profile_certifications",
    timeColumn: "created_at",
    where: [],
    seed: [{ kind: "profile", column: "profile_id" }],
  },
  {
    key: "organisation_checks",
    label: "Organisation check recordings (verified)",
    group: "Trust",
    description:
      "Each time an operator recorded a GST or KYC check as verified. Repeat recordings count again, and a check later recorded as not verified still counts",
    table: "organisation_verification_records",
    timeColumn: "recorded_at",
    where: [{ column: "verified", op: "eq", value: true }],
    seed: [{ kind: "organisation", column: "organisation_id" }],
  },
  {
    key: "journals_published",
    label: "Site journals published",
    group: "Content and network",
    description: "Site journals whose status is published now",
    table: "site_journals",
    timeColumn: "created_at",
    timeNote: "Charted by the week the journal was started; the publish date is not recorded.",
    where: [{ column: "status", op: "eq", value: "published" }],
    seed: [
      { kind: "journal", column: "id" },
      { kind: "profile", column: "owner_id" },
    ],
  },
  {
    key: "posts",
    label: "Posts",
    group: "Content and network",
    description: "Feed posts by people and organisations",
    table: "posts",
    timeColumn: "created_at",
    where: [],
    seed: [
      { kind: "post", column: "id" },
      { kind: "profile", column: "author_profile_id" },
      { kind: "organisation", column: "author_organisation_id" },
    ],
  },
  {
    key: "connections",
    label: "Connections made",
    group: "Content and network",
    description: "Connection requests that were accepted",
    table: "connections",
    timeColumn: "updated_at",
    timeNote: "Charted by the week the connection was last updated, which is when it was accepted.",
    where: [{ column: "status", op: "eq", value: "accepted" }],
    seed: [
      { kind: "profile", column: "requester_id" },
      { kind: "profile", column: "addressee_id" },
    ],
  },
];

export type GrowthDemo =
  /** Demonstration rows were identified and removed from the total and the weekly series. */
  | { status: "excluded"; count: number }
  /** Demonstration rows could not be separated, so the figures may contain them. */
  | { status: "included"; reason: string };

export type GrowthMetric = {
  key: string;
  label: string;
  group: GrowthGroup;
  description: string;
  /** Human-readable source, e.g. "profiles.created_at". */
  source: string;
  timeNote: string | null;
  /** Since-launch total after demonstration rows are removed where possible. Null = unavailable. */
  total: number | null;
  demo: GrowthDemo;
  /** One count per week in `weeks`, or null when the series could not be loaded. */
  weekly: number[] | null;
  weeklyIssue: string | null;
  /** True when the series is missing because a read failed, not because of the deliberate row cap. */
  weeklyFailed: boolean;
};

export type GrowthDashboard =
  | { available: false; reason: string }
  | { available: true; generatedAt: string; weeks: GrowthWeek[]; metrics: GrowthMetric[]; manifestIssue: string | null };

const PAGE = 1000;
const MAX_MANIFEST_ROWS = 5000;
const MAX_WINDOW_ROWS = 10000;
const ID_CHUNK = 100;
const MAX_SEED_IDS_PER_KIND = 2000;
/** Most demonstration rows of one metric that are read to de-duplicate a multi-column match. */
const MAX_SEED_ROWS = 10000;
/** Requests in flight at once for the whole page load. */
const MAX_CONCURRENT = 6;

/** Only these manifest kinds are read; comments, reactions, follows and the rest are irrelevant here. */
const SEED_KINDS = Array.from(new Set(SPECS.flatMap((spec) => spec.seed.map((match) => match.kind)))).sort();

type Row = Record<string, string | null>;

type Ctx = { admin: AdminClient; run: Limiter };

/**
 * Runs a query through the limiter and turns a thrown fetch error into null.
 * The builder is passed lazily: a Supabase query only starts when awaited.
 */
async function settle<T extends { error: unknown }>(ctx: Ctx, build: () => PromiseLike<T>): Promise<T | null> {
  try {
    const result = await ctx.run(build);
    return result.error ? null : result;
  } catch {
    return null;
  }
}

function filtered(admin: AdminClient, spec: MetricSpec, columns: string, mode: "head" | "counted" | "rows") {
  let query =
    mode === "rows"
      ? admin.from(spec.table).select(columns)
      : admin.from(spec.table).select(columns, { count: "exact", head: mode === "head" });
  for (const clause of spec.where) {
    query = clause.op === "eq" ? query.eq(clause.column, clause.value) : query.not(clause.column, "is", null);
  }
  return query;
}

type SeedManifest = { ok: true; byKind: Map<string, string[]> } | { ok: false; reason: string };

async function loadSeedManifest(ctx: Ctx): Promise<SeedManifest> {
  const byKind = new Map<string, string[]>();
  let fetched = 0;
  for (;;) {
    const from = fetched;
    const page = await settle(ctx, () =>
      ctx.admin
        .from("seed_manifest")
        .select("entity_kind, entity_id", { count: "exact" })
        .in("entity_kind", SEED_KINDS)
        .order("entity_kind", { ascending: true })
        .order("entity_id", { ascending: true })
        .range(from, from + PAGE - 1),
    );
    if (!page) return { ok: false, reason: "The demonstration-record list could not be read." };
    const rows = (page.data ?? []) as Array<{ entity_kind: string; entity_id: string }>;
    for (const row of rows) {
      const list = byKind.get(row.entity_kind);
      if (list) list.push(row.entity_id);
      else byKind.set(row.entity_kind, [row.entity_id]);
    }
    fetched += rows.length;
    const total = page.count ?? fetched;
    if (fetched >= total || rows.length === 0) return { ok: true, byKind };
    if (fetched >= MAX_MANIFEST_ROWS) {
      return { ok: false, reason: "The demonstration-record list is too large to separate here." };
    }
  }
}

async function countTotal(ctx: Ctx, spec: MetricSpec): Promise<number | null> {
  const result = await settle(ctx, () => filtered(ctx.admin, spec, "id", "head"));
  return result && typeof result.count === "number" ? result.count : null;
}

/** True when any of the metric's seed columns points at a manifest id of the matching kind. */
function isSeedRow(spec: MetricSpec, row: Row, seedSets: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  return spec.seed.some((match) => {
    const value = row[match.column];
    return value ? (seedSets.get(match.kind)?.has(value) ?? false) : false;
  });
}

/** How many rows of this metric are demonstration rows. Null when it cannot be established. */
async function countSeedRows(ctx: Ctx, spec: MetricSpec, byKind: ReadonlyMap<string, string[]>): Promise<number | null> {
  const matches = spec.seed
    .map((match) => ({ column: match.column, ids: byKind.get(match.kind) ?? [] }))
    .filter((match) => match.ids.length > 0);
  if (matches.length === 0) return 0;
  if (matches.some((match) => match.ids.length > MAX_SEED_IDS_PER_KIND)) return null;

  // One column: the id chunks are disjoint, so their head counts simply add up.
  if (matches.length === 1) {
    const [only] = matches;
    const counts = await Promise.all(
      chunk(only.ids, ID_CHUNK).map(async (group) => {
        const result = await settle(ctx, () => filtered(ctx.admin, spec, "id", "head").in(only.column, group));
        return result && typeof result.count === "number" ? result.count : null;
      }),
    );
    let sum = 0;
    for (const count of counts) {
      if (count === null) return null;
      sum += count;
    }
    return sum;
  }

  // Several columns (a post that is seeded AND written by a seeded profile, a
  // connection between two seeded people): the same row can match more than
  // once, so read the matching row ids and count the distinct ones.
  const seen = new Set<string>();
  let failed = false;
  const readIds = async (column: string, group: readonly string[]) => {
    for (let from = 0; !failed; from += PAGE) {
      const page = await settle(ctx, () =>
        filtered(ctx.admin, spec, "id", "rows")
          .in(column, group)
          .order("id", { ascending: true })
          .range(from, from + PAGE - 1),
      );
      if (!page) {
        failed = true;
        return;
      }
      const rows = (page.data ?? []) as unknown as Row[];
      for (const row of rows) if (row.id) seen.add(row.id);
      // Refuse rather than undercount when there are too many rows to de-duplicate here.
      if (seen.size > MAX_SEED_ROWS) failed = true;
      if (rows.length < PAGE) return;
    }
  };
  await Promise.all(matches.flatMap((match) => chunk(match.ids, ID_CHUNK).map((group) => readIds(match.column, group))));
  return failed ? null : seen.size;
}

type WindowRows = { ok: true; rows: Row[] } | { ok: false; capped: boolean; reason: string };

async function loadWindow(ctx: Ctx, spec: MetricSpec, weeks: readonly GrowthWeek[]): Promise<WindowRows> {
  const columns = Array.from(new Set([spec.timeColumn, ...spec.seed.map((match) => match.column)])).join(", ");
  const from = weeks[0].startIso;
  const to = weeks[weeks.length - 1].endIso;
  const rows: Row[] = [];
  for (;;) {
    const offset = rows.length;
    const page = await settle(ctx, () =>
      filtered(ctx.admin, spec, columns, "counted")
        .gte(spec.timeColumn, from)
        .lt(spec.timeColumn, to)
        .order(spec.timeColumn, { ascending: true })
        .order("id", { ascending: true })
        .range(offset, offset + PAGE - 1),
    );
    if (!page) return { ok: false, capped: false, reason: "The weekly series could not be loaded." };
    const batch = (page.data ?? []) as unknown as Row[];
    rows.push(...batch);
    const total = page.count ?? rows.length;
    if (rows.length >= total || batch.length === 0) return { ok: true, rows };
    if (rows.length >= MAX_WINDOW_ROWS) {
      return {
        ok: false,
        capped: true,
        reason: `More than ${MAX_WINDOW_ROWS.toLocaleString("en-IN")} rows in 12 weeks; the weekly series is not charted.`,
      };
    }
  }
}

async function loadMetric(ctx: Ctx, spec: MetricSpec, weeks: readonly GrowthWeek[], manifest: SeedManifest): Promise<GrowthMetric> {
  const byKind = manifest.ok ? manifest.byKind : null;
  const [rawTotal, window, seedCount] = await Promise.all([
    countTotal(ctx, spec),
    loadWindow(ctx, spec, weeks),
    byKind ? countSeedRows(ctx, spec, byKind) : Promise.resolve(null),
  ]);

  // Demonstration rows are excluded only when both the list and the count are known.
  const demo: GrowthDemo =
    byKind && seedCount !== null
      ? { status: "excluded", count: seedCount }
      : {
          status: "included",
          reason: manifest.ok ? "Demonstration rows could not be counted for this metric." : manifest.reason,
        };

  let total: number | null = rawTotal;
  if (rawTotal !== null && demo.status === "excluded") total = Math.max(0, rawTotal - demo.count);

  let weekly: number[] | null = null;
  let weeklyIssue: string | null = null;
  let weeklyFailed = false;
  if (window.ok) {
    // The same own-id-or-parent test as the total, applied to the rows in the window.
    const seedSets =
      demo.status === "excluded" && byKind
        ? new Map(spec.seed.map((match) => [match.kind, new Set(byKind.get(match.kind) ?? [])] as const))
        : null;
    const kept = seedSets ? window.rows.filter((row) => !isSeedRow(spec, row, seedSets)) : window.rows;
    weekly = bucketByWeek(
      kept.map((row) => row[spec.timeColumn]),
      weeks,
    );
  } else {
    weeklyIssue = window.reason;
    weeklyFailed = !window.capped;
  }

  return {
    key: spec.key,
    label: spec.label,
    group: spec.group,
    description: spec.description,
    source: `${spec.table}.${spec.timeColumn}`,
    timeNote: spec.timeNote ?? null,
    total,
    demo,
    weekly,
    weeklyIssue,
    weeklyFailed,
  };
}

export async function loadGrowthDashboard(now: Date = new Date()): Promise<GrowthDashboard> {
  const gate = await requirePlatformAdminResult();
  if (!gate.ok) return { available: false, reason: "Growth figures are only available to platform operators." };
  const ctx: Ctx = { admin: gate.auth.admin, run: createLimiter(MAX_CONCURRENT) };
  const weeks = lastIstWeeks(now);
  const manifest = await loadSeedManifest(ctx);
  const metrics = await Promise.all(SPECS.map((spec) => loadMetric(ctx, spec, weeks, manifest)));
  return {
    available: true,
    generatedAt: now.toISOString(),
    weeks,
    metrics,
    manifestIssue: manifest.ok ? null : manifest.reason,
  };
}
