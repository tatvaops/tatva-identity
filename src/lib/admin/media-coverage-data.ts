import { requirePlatformAdminResult } from "@/lib/admin/access";
import { inferPassportKind } from "@/lib/data/mappers";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { publicMediaUrl } from "@/lib/media/public-url";
import { supabaseUrl } from "@/lib/supabase/env";
import {
  MEDIA_CHECK_CONCURRENCY,
  MEDIA_CHECK_TIMEOUT_MS,
  MEDIA_SAMPLE_MAX,
  classifyHeadStatus,
  hasMedia,
  journalAdminHref,
  isAllowedStorageUrl,
  mapWithConcurrency,
  missingPage,
  missingSlots,
  readWasTruncated,
  selectMediaSample,
  summariseCoverage,
  type CoverageRecord,
  type CoverageSummary,
  type MediaCandidate,
  type MediaSampleItem,
  type MissingSlots,
} from "@/lib/admin/media-coverage-metrics";

/**
 * Loaders for the operator "Media coverage" report. Server-only: everything
 * here runs behind the operator gate with the service-role client, so it must
 * apply the public visibility rules itself (the same ones Row Level Security
 * applies for visitors):
 *
 * - people and organisations: not operator-hidden (`admin_hidden = false`)
 * - projects: every row (network_projects has no hidden state)
 * - products: the owning organisation is public AND a product brand (the only
 *   public product route is /product-brands/[slug]/products/[productSlug])
 * - site journals: published + public visibility + not restricted + a listed owner
 * - demonstration rows are public only while the seed switch is on. Visibility
 *   follows seed_manifest membership alone, exactly like the seed_visible() RLS
 *   helper; the reserved id pattern is used only for the "Demonstration" label.
 */

export type MediaEntityKey = "people" | "organisations" | "projects" | "products" | "journals";

export type MediaRecord = CoverageRecord & {
  name: string;
  adminHref: string;
  /** What the admin link opens, e.g. "Edit person". */
  adminLabel: string;
  publicHref: string | null;
  recordedAt: string | null;
  /** Listed in seed_manifest: hidden from visitors while the seed switch is off. */
  seeded: boolean;
};

export type MediaMissingRow = MediaRecord & { missing: MissingSlots };

export type MediaEntityReport = {
  key: MediaEntityKey;
  label: string;
  /** Which records count as public for this type. */
  scope: string;
  primaryLabel: string;
  secondaryLabel: string | null;
  adminListHref: string;
} & (
  | { available: false; reason: string | null }
  | {
      available: true;
      summary: CoverageSummary;
      /** Public records of this type. A floor, not a count, when `totalExact` is false. */
      total: number;
      /** False when the read was cut off and filtered, so `total` is only "at least". */
      totalExact: boolean;
      /** True when only the newest rows were read, so the numbers are a partial view. */
      partial: boolean;
      /** One page (50) of records missing an image: missing main image first, then newest. */
      missing: MediaMissingRow[];
      missingTotal: number;
      /** Records missing the main image; they lead the list. */
      missingPrimaryTotal: number;
      missingPageNumber: number;
      missingPages: number;
      /** 1-based position of the first listed row. */
      missingFrom: number;
      note: string | null;
    }
);

export type CheckedImage = MediaSampleItem & {
  status: number | null;
  /** Why there is no usable status code (timeout, network error, redirect, refused). */
  reason: string | null;
};

export type MediaCheckResult = {
  ranAt: string;
  checked: number;
  /** Storage answered 4xx: the stored object is not there. */
  broken: CheckedImage[];
  /** No answer, a redirect or a 5xx: says nothing about the image itself. */
  inconclusive: CheckedImage[];
  notSampled: number;
  external: number;
  unresolved: number;
};

export type MediaCoverageReport = {
  entities: MediaEntityReport[];
  /** null when the setting could not be read. */
  seedEnabled: boolean | null;
  /** False when seed_manifest could not be read in full and the split falls back to the demo id pattern. */
  manifestAvailable: boolean;
  /** True when the seed switch is off and the manifest is unusable, so which records are public cannot be told. */
  visibilityUnknown: boolean;
  /** Stored image values across all public records, for the on-demand check. */
  storedMediaCount: number;
  check: MediaCheckResult | null;
};

const PAGE = 1000;
const MAX_ROWS = 5000;

type Row = Record<string, unknown>;
type PageResult = { data: unknown; error: unknown; count?: number | null };
type PageReader = (from: number, to: number, withCount: boolean) => PromiseLike<PageResult>;

type Loaded = { rows: Row[]; exactCount: number | null; partial: boolean } | null;

const COUNTED = { count: "exact" } as const;

async function readPage(page: PageReader, from: number, withCount: boolean): Promise<{ rows: Row[]; count: number | null } | null> {
  try {
    const result = await page(from, from + PAGE - 1, withCount);
    if (result.error || !Array.isArray(result.data)) return null;
    return { rows: result.data as Row[], count: typeof result.count === "number" ? result.count : null };
  } catch {
    return null;
  }
}

/**
 * Reads up to MAX_ROWS newest rows. The exact count is asked for once, on the
 * first page; knowing it, the remaining pages are fetched together. Any failed
 * page fails the whole load (no partial zeros), and a read that stops at the
 * row cap is always reported as partial.
 */
async function loadAll(page: PageReader): Promise<Loaded> {
  const first = await readPage(page, 0, true);
  if (!first) return null;
  const rows = [...first.rows];
  let lastPageFull = first.rows.length === PAGE;
  if (lastPageFull) {
    if (first.count !== null) {
      const starts: number[] = [];
      for (let from = PAGE; from < Math.min(first.count, MAX_ROWS); from += PAGE) starts.push(from);
      const rest = await Promise.all(starts.map((from) => readPage(page, from, false)));
      for (const part of rest) {
        if (!part) return null;
        rows.push(...part.rows);
        lastPageFull = part.rows.length === PAGE;
      }
    } else {
      for (let from = PAGE; from < MAX_ROWS && lastPageFull; from += PAGE) {
        const part = await readPage(page, from, false);
        if (!part) return null;
        rows.push(...part.rows);
        lastPageFull = part.rows.length === PAGE;
      }
    }
  }
  return {
    rows,
    exactCount: first.count,
    partial: readWasTruncated({ rowsRead: rows.length, exactCount: first.count, maxRows: MAX_ROWS, lastPageFull }),
  };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
  return out;
}

type EntityMeta = Pick<MediaEntityReport, "key" | "label" | "scope" | "primaryLabel" | "secondaryLabel" | "adminListHref">;

const META: Record<MediaEntityKey, EntityMeta> = {
  people: {
    key: "people",
    label: "People",
    scope: "Passports that are not hidden by an operator",
    primaryLabel: "Photo",
    secondaryLabel: "Cover",
    adminListHref: "/admin/people",
  },
  organisations: {
    key: "organisations",
    label: "Organisations / brands",
    scope: "Organisations that are not hidden by an operator",
    primaryLabel: "Logo",
    secondaryLabel: "Cover",
    adminListHref: "/admin/organisations",
  },
  projects: {
    key: "projects",
    label: "Projects",
    scope: "All projects (projects have no hidden state)",
    primaryLabel: "Cover",
    secondaryLabel: "Gallery",
    adminListHref: "/admin/projects",
  },
  products: {
    key: "products",
    label: "Products",
    scope: "Products of product brands that are not hidden",
    primaryLabel: "Photo",
    secondaryLabel: null,
    adminListHref: "/admin/organisations",
  },
  journals: {
    key: "journals",
    label: "Site journals",
    scope: "Published, public, unrestricted journals with a listed owner",
    primaryLabel: "Cover",
    secondaryLabel: null,
    adminListHref: "/admin/site-journals?status=published",
  },
};

function unavailable(key: MediaEntityKey, reason: string | null = null): MediaEntityReport {
  return { ...META[key], available: false, reason };
}

function buildEntity(
  key: MediaEntityKey,
  loaded: {
    records: MediaRecord[];
    total: number;
    totalExact: boolean;
    partial: boolean;
    page: number;
    note?: string | null;
    hasSecondarySlot?: boolean;
  },
): MediaEntityReport {
  const meta = META[key];
  const hasSecondarySlot = loaded.hasSecondarySlot ?? meta.secondaryLabel !== null;
  const options = { hasSecondarySlot };
  const listed = missingPage(loaded.records, { hasSecondarySlot, page: loaded.page });
  return {
    ...meta,
    secondaryLabel: hasSecondarySlot ? meta.secondaryLabel : null,
    available: true,
    summary: summariseCoverage(loaded.records, options),
    total: loaded.total,
    totalExact: loaded.totalExact,
    partial: loaded.partial,
    missing: listed.rows.map((record) => ({ ...record, missing: missingSlots(record, options) })),
    missingTotal: listed.total,
    missingPrimaryTotal: listed.missingPrimary,
    missingPageNumber: listed.page,
    missingPages: listed.pages,
    missingFrom: listed.from,
    note: loaded.note ?? null,
  };
}

/**
 * Public total for a type. When rows were filtered out in code, the exact
 * database count no longer applies: the kept number is exact only if the whole
 * table was read, otherwise it is a floor ("at least").
 */
function publicTotal(loaded: NonNullable<Loaded>, kept: number): { total: number; totalExact: boolean } {
  if (kept === loaded.rows.length && loaded.exactCount !== null) return { total: loaded.exactCount, totalExact: true };
  return { total: kept, totalExact: !loaded.partial };
}

function candidatesFor(entity: string, slots: { primary: string; secondary: string | null }, records: readonly MediaRecord[]): MediaCandidate[] {
  const out: MediaCandidate[] = [];
  for (const record of records) {
    const base = { label: record.name, entity, adminHref: record.adminHref, recordedAt: record.recordedAt };
    if (hasMedia(record.primary)) out.push({ ...base, path: record.primary, slot: slots.primary });
    if (slots.secondary && hasMedia(record.secondary)) out.push({ ...base, path: record.secondary, slot: slots.secondary });
  }
  return out;
}

type HeadResult = { outcome: "ok" } | { outcome: "broken" | "inconclusive"; image: CheckedImage };

async function headOnce(item: MediaSampleItem, base: string | null): Promise<HeadResult> {
  // Re-checked at the point of the request: nothing but our own storage host is ever contacted.
  if (!isAllowedStorageUrl(item.url, base)) {
    return { outcome: "inconclusive", image: { ...item, status: null, reason: "Not requested: not this project's storage host" } };
  }
  try {
    const response = await fetch(item.url, {
      method: "HEAD",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(MEDIA_CHECK_TIMEOUT_MS),
    });
    const outcome = classifyHeadStatus(response.status);
    if (outcome === "ok") return { outcome };
    const redirected = response.status >= 300 && response.status <= 399;
    return {
      outcome,
      image: { ...item, status: response.status, reason: outcome === "inconclusive" ? (redirected ? "Redirected, not followed" : "Storage error") : null },
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    const timedOut = name === "TimeoutError" || name === "AbortError";
    return {
      outcome: "inconclusive",
      image: { ...item, status: null, reason: timedOut ? "No answer within 3 seconds" : "Request failed" },
    };
  }
}

async function runCheck(candidates: readonly MediaCandidate[]): Promise<MediaCheckResult> {
  const base = supabaseUrl();
  const picked = selectMediaSample(candidates, { resolve: publicMediaUrl, supabaseBaseUrl: base, max: MEDIA_SAMPLE_MAX });
  const results = await mapWithConcurrency(picked.sample, MEDIA_CHECK_CONCURRENCY, (item) => headOnce(item, base));
  const broken: CheckedImage[] = [];
  const inconclusive: CheckedImage[] = [];
  for (const result of results) {
    if (result.outcome === "broken") broken.push(result.image);
    else if (result.outcome === "inconclusive") inconclusive.push(result.image);
  }
  return {
    ranAt: new Date().toISOString(),
    checked: picked.sample.length,
    broken,
    inconclusive,
    notSampled: picked.notSampled,
    external: picked.external,
    unresolved: picked.unresolved,
  };
}

const VISIBILITY_UNKNOWN =
  "Demonstration data is switched off and the demonstration manifest could not be read in full, so which records visitors can see cannot be told.";

export async function loadMediaCoverage(
  options: { runCheck?: boolean; missingType?: string | null; missingPage?: number } = {},
): Promise<MediaCoverageReport | null> {
  const gate = await requirePlatformAdminResult();
  if (!gate.ok) return null;
  const admin = gate.auth.admin;
  const pageFor = (key: MediaEntityKey) => (options.missingType === key ? (options.missingPage ?? 1) : 1);

  const [settings, manifest, people, organisations, projects, projectMedia, products, journals] = await Promise.all([
    admin.from("platform_settings").select("seed_data_enabled").eq("id", 1).maybeSingle(),
    loadAll((from, to, withCount) =>
      admin
        .from("seed_manifest")
        .select("entity_kind, entity_id", withCount ? COUNTED : undefined)
        .in("entity_kind", ["profile", "organisation", "project", "journal"])
        .order("entity_kind")
        .order("entity_id")
        .range(from, to),
    ),
    loadAll((from, to, withCount) =>
      admin
        .from("profiles")
        .select("id, handle, full_name, occupation_mode, avatar_path, cover_path, created_at, updated_at", withCount ? COUNTED : undefined)
        .eq("admin_hidden", false)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    loadAll((from, to, withCount) =>
      admin
        .from("organisations")
        .select("id, slug, name, organisation_type, passport_kind, logo_path, cover_path, created_at, updated_at", withCount ? COUNTED : undefined)
        .eq("admin_hidden", false)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    loadAll((from, to, withCount) =>
      admin
        .from("network_projects")
        .select("id, slug, name, cover_image_url, created_at, updated_at", withCount ? COUNTED : undefined)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    loadAll((from, to, withCount) =>
      admin
        .from("project_media")
        .select("id, project_id, storage_path, created_at", withCount ? COUNTED : undefined)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    loadAll((from, to, withCount) =>
      admin
        .from("brand_products")
        .select("id, organisation_id, slug, name, photo_url, created_at", withCount ? COUNTED : undefined)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    loadAll((from, to, withCount) =>
      admin
        .from("site_journals")
        .select("id, slug, title, cover_media, owner_id, created_at, updated_at", withCount ? COUNTED : undefined)
        .eq("status", "published")
        .eq("visibility", "public")
        .neq("moderation_status", "restricted")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);

  const seedEnabled =
    settings.error || !settings.data ? null : Boolean((settings.data as { seed_data_enabled?: unknown }).seed_data_enabled);
  const manifestAvailable = manifest !== null && !manifest.partial;
  const seeded = new Set<string>();
  for (const row of manifest?.rows ?? []) seeded.add(`${String(row.entity_kind)}:${String(row.entity_id)}`);
  const inManifest = (kind: string, id: string) => seeded.has(`${kind}:${id}`);
  // Label only: the id pattern covers every labelled seed row too (src/lib/domain/demo.ts), so the
  // real / demonstration split still works without the manifest. It never decides visibility.
  const isDemo = (kind: string, id: string) => inManifest(kind, id) || isDemoRecordId(id);
  // Demonstration rows are public only while the seed switch is on. Unknown switch: keep them and say so on the page.
  const demoIsPublic = seedEnabled !== false;
  // Same rule as the seed_visible() RLS helper: manifest membership alone hides a row while the switch is off.
  const keep = (record: MediaRecord) => demoIsPublic || !record.seeded;
  // Switch off but no complete manifest: we cannot tell which rows visitors see, so nothing is counted.
  const visibilityUnknown = seedEnabled === false && !manifestAvailable;

  const candidates: MediaCandidate[] = [];
  const entities: MediaEntityReport[] = [];

  // People
  if (visibilityUnknown) {
    entities.push(unavailable("people", VISIBILITY_UNKNOWN));
  } else if (people) {
    const all = people.rows.map((row): MediaRecord => {
      const id = String(row.id);
      const handle = text(row.handle);
      return {
        id,
        name: text(row.full_name) ?? (handle ? `@${handle}` : "Unnamed passport"),
        primary: text(row.avatar_path),
        secondary: text(row.cover_path),
        demo: isDemo("profile", id),
        seeded: inManifest("profile", id),
        createdAt: text(row.created_at),
        recordedAt: text(row.updated_at) ?? text(row.created_at),
        adminHref: `/admin/people/${id}`,
        adminLabel: "Edit person",
        publicHref: handle ? personPublicHref(handle, text(row.occupation_mode)) : null,
      };
    });
    const records = all.filter(keep);
    entities.push(buildEntity("people", { records, ...publicTotal(people, records.length), partial: people.partial, page: pageFor("people") }));
    candidates.push(...candidatesFor("People", { primary: "Photo", secondary: "Cover" }, records));
  } else {
    entities.push(unavailable("people"));
  }

  // Organisations
  const publicOrgs = new Map<string, { slug: string; kind: string; name: string; demo: boolean; seeded: boolean }>();
  if (visibilityUnknown) {
    entities.push(unavailable("organisations", VISIBILITY_UNKNOWN));
  } else if (organisations) {
    const records = organisations.rows
      .map((row): MediaRecord => {
        const id = String(row.id);
        const slug = text(row.slug);
        const kind = inferPassportKind(text(row.organisation_type) ?? "", text(row.passport_kind)) ?? "other";
        const record: MediaRecord = {
          id,
          name: text(row.name) ?? slug ?? "Unnamed organisation",
          primary: text(row.logo_path),
          secondary: text(row.cover_path),
          demo: isDemo("organisation", id),
          seeded: inManifest("organisation", id),
          createdAt: text(row.created_at),
          recordedAt: text(row.updated_at) ?? text(row.created_at),
          adminHref: `/admin/organisations/${id}`,
          adminLabel: "Edit organisation",
          publicHref: slug ? brandPublicHref(kind, slug) : null,
        };
        if (slug && keep(record)) publicOrgs.set(id, { slug, kind, name: record.name, demo: record.demo, seeded: record.seeded });
        return record;
      })
      .filter(keep);
    entities.push(
      buildEntity("organisations", {
        records,
        ...publicTotal(organisations, records.length),
        partial: organisations.partial,
        page: pageFor("organisations"),
      }),
    );
    candidates.push(...candidatesFor("Organisations", { primary: "Logo", secondary: "Cover" }, records));
  } else {
    entities.push(unavailable("organisations"));
  }

  // Projects (cover + gallery)
  if (visibilityUnknown) {
    entities.push(unavailable("projects", VISIBILITY_UNKNOWN));
  } else if (projects) {
    const gallery = new Map<string, string>();
    for (const row of projectMedia?.rows ?? []) {
      const projectId = String(row.project_id);
      const path = text(row.storage_path);
      if (path && !gallery.has(projectId)) gallery.set(projectId, path);
    }
    const galleryKnown = projectMedia !== null && !projectMedia.partial;
    const records = projects.rows
      .map((row): MediaRecord => {
        const id = String(row.id);
        const slug = text(row.slug);
        return {
          id,
          name: text(row.name) ?? slug ?? "Unnamed project",
          primary: text(row.cover_image_url),
          secondary: gallery.get(id) ?? null,
          demo: isDemo("project", id),
          seeded: inManifest("project", id),
          createdAt: text(row.created_at),
          recordedAt: text(row.updated_at) ?? text(row.created_at),
          adminHref: slug ? `/admin/projects?q=${encodeURIComponent(slug)}` : "/admin/projects",
          adminLabel: "Open in projects",
          publicHref: slug ? `/projects/${slug}` : null,
        };
      })
      .filter(keep);
    entities.push(
      buildEntity("projects", {
        records,
        ...publicTotal(projects, records.length),
        partial: projects.partial,
        page: pageFor("projects"),
        hasSecondarySlot: galleryKnown,
        note: galleryKnown ? null : "Gallery photos could not be read in full, so only covers are reported for projects.",
      }),
    );
    candidates.push(...candidatesFor("Projects", { primary: "Cover", secondary: null }, records));
    const projectById = new Map(records.map((record) => [record.id, record]));
    for (const row of projectMedia?.rows ?? []) {
      const project = projectById.get(String(row.project_id));
      if (!project) continue;
      candidates.push({
        path: text(row.storage_path),
        slot: "Gallery photo",
        label: project.name,
        entity: "Projects",
        adminHref: project.adminHref,
        recordedAt: text(row.created_at),
      });
    }
  } else {
    entities.push(unavailable("projects"));
  }

  // Products: public when the owning organisation is public and a product brand, because the only
  // public product page (/product-brands/[slug]/products/[productSlug]) rejects every other kind.
  // Needs the complete organisation list.
  if (visibilityUnknown) {
    entities.push(unavailable("products", VISIBILITY_UNKNOWN));
  } else if (products && organisations && !organisations.partial) {
    const records: MediaRecord[] = [];
    for (const row of products.rows) {
      const id = String(row.id);
      const organisationId = String(row.organisation_id);
      const organisation = publicOrgs.get(organisationId);
      if (!organisation || organisation.kind !== "product_brand") continue;
      const slug = text(row.slug);
      records.push({
        id,
        name: `${text(row.name) ?? slug ?? "Unnamed product"} · ${organisation.name}`,
        primary: text(row.photo_url),
        demo: organisation.demo || isDemoRecordId(id),
        seeded: organisation.seeded,
        createdAt: text(row.created_at),
        recordedAt: text(row.created_at),
        adminHref: `/admin/organisations/${organisationId}#products`,
        adminLabel: "Edit in brand",
        publicHref: slug ? `/product-brands/${organisation.slug}/products/${encodeURIComponent(slug)}` : null,
      });
    }
    entities.push(buildEntity("products", { records, ...publicTotal(products, records.length), partial: products.partial, page: pageFor("products") }));
    candidates.push(...candidatesFor("Products", { primary: "Photo", secondary: null }, records));
  } else {
    entities.push(unavailable("products"));
  }

  // Site journals: the owner must be a listed (not hidden, seed-visible) passport.
  entities.push(
    visibilityUnknown
      ? unavailable("journals", VISIBILITY_UNKNOWN)
      : await journalEntity(journals, admin, { isDemo, inManifest, demoIsPublic, keep, candidates, page: pageFor("journals") }),
  );

  const check = options.runCheck ? await runCheck(candidates) : null;
  return { entities, seedEnabled, manifestAvailable, visibilityUnknown, storedMediaCount: candidates.filter((item) => hasMedia(item.path)).length, check };
}

type AdminClient = Extract<Awaited<ReturnType<typeof requirePlatformAdminResult>>, { ok: true }>["auth"]["admin"];

async function journalEntity(
  journals: Loaded,
  admin: AdminClient,
  ctx: {
    isDemo: (kind: string, id: string) => boolean;
    inManifest: (kind: string, id: string) => boolean;
    demoIsPublic: boolean;
    keep: (record: MediaRecord) => boolean;
    candidates: MediaCandidate[];
    page: number;
  },
): Promise<MediaEntityReport> {
  if (!journals) return unavailable("journals");
  const ownerIds = [...new Set(journals.rows.map((row) => String(row.owner_id)))];
  const listedOwners = new Set<string>();
  let ownerPages: { data: unknown; error: unknown }[];
  try {
    ownerPages = await Promise.all(chunk(ownerIds, 100).map((ids) => admin.from("profiles").select("id, admin_hidden").in("id", ids)));
  } catch {
    return unavailable("journals");
  }
  for (const owners of ownerPages) {
    if (owners.error || !Array.isArray(owners.data)) return unavailable("journals");
    for (const owner of owners.data as Row[]) {
      const id = String(owner.id);
      if (owner.admin_hidden === true) continue;
      if (!ctx.demoIsPublic && ctx.inManifest("profile", id)) continue;
      listedOwners.add(id);
    }
  }
  const records = journals.rows
    .filter((row) => listedOwners.has(String(row.owner_id)))
    .map((row): MediaRecord => {
      const id = String(row.id);
      const slug = text(row.slug);
      const title = text(row.title) ?? slug ?? "Untitled journal";
      return {
        id,
        name: title,
        primary: text(row.cover_media),
        demo: ctx.isDemo("journal", id),
        seeded: ctx.inManifest("journal", id),
        createdAt: text(row.created_at),
        recordedAt: text(row.updated_at) ?? text(row.created_at),
        adminHref: journalAdminHref(title),
        adminLabel: "Open in journals",
        publicHref: slug ? `/journals/${slug}` : null,
      };
    })
    .filter(ctx.keep);
  ctx.candidates.push(...candidatesFor("Site journals", { primary: "Cover", secondary: null }, records));
  return buildEntity("journals", { records, ...publicTotal(journals, records.length), partial: journals.partial, page: ctx.page });
}
