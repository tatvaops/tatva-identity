import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { createServerSupabase } from "@/lib/supabase/server";
import { getAuthContext, itemFail, itemMissing,
  itemOk, listFail, listOk, unconfiguredItem, unconfiguredList, type ItemResult, type ListResult } from "@/lib/data/query";
import { recoverFailedRead, throwOnFailedRead } from "@/lib/data/list-guards";
import { mapOrganisation, mapPublicProfile, ORGANISATION_GRANTED_COLUMNS, ORGANISATION_SAFE_COLUMNS } from "@/lib/data/mappers";
import { trackEvent } from "@/lib/actions/notify";
import { listPublicProfiles } from "@/lib/data/network";
import type { Organisation, PublicProfile } from "@/lib/types/identity";
import { aiReviewSourceLabel, type AiReviewSource } from "@/lib/domain/ai-review";
import {
  NO_REVIEW_STATS,
  presentBrandPerformance,
  presentBrandReviewPulse,
  presentBrandStrength,
  summariseBrandReviews,
  type AiReviewRow,
  type AiReviewSettingsRow,
  type BrandPerformance,
  type BrandReviewPulse,
  type BrandReviewStats,
  type BrandStrength,
  type PerformanceRow,
  type ReviewRatingRow,
} from "@/lib/data/brand-evidence";
import { completedCheck, isDemoRecordId } from "@/lib/domain/demo";
import type { ForumEntityType } from "@/lib/domain/forum";

export type IdentitiBrand = Organisation & {
  passportKind: "service_brand" | "product_brand" | "other";
  legalEntityName: string | null;
  gstin: string | null;
  gstVerified: boolean;
  kycVerified: boolean;
  typicalValueMinInr: number | null;
  typicalValueMaxInr: number | null;
  deliverySlots: number | null;
  designLeadWeeks: number | null;
  activeCities: number | null;
  designCapability: boolean;
  executionCapability: boolean;
  capabilityChips: string[];
  categoryLabel: string | null;
  servingRegions: string | null;
  averageRating: number | null;
  verifiedReviewCount: number;
};

export type IdentitiProject = {
  id: string;
  slug: string;
  name: string;
  type: string | null;
  city: string | null;
  sizeLabel: string | null;
  valueLabel: string | null;
  durationLabel: string | null;
  youtubeUrl: string | null;
  youtubeDuration: string | null;
  coverImageUrl: string | null;
  summary: string | null;
  qcNotes: string | null;
  testimonial: string | null;
  customerVerified: boolean;
  verified: boolean;
};

/**
 * Rating and verified-review count per organisation, derived from the reviews
 * table (rls-organisations-16). The typed organisations.average_rating and
 * verified_review_count columns are no longer read. Ids are chunked so the
 * PostgREST URL stays short.
 */
async function loadReviewStats(
  supabase: SupabaseClient,
  organisationIds: string[],
): Promise<Map<string, BrandReviewStats>> {
  const ids = [...new Set(organisationIds.filter(Boolean))];
  if (ids.length === 0) return new Map();
  const rows: ReviewRatingRow[] = [];
  for (let index = 0; index < ids.length; index += 150) {
    const { data, error } = await supabase
      .from("reviews")
      .select("organisation_id, rating")
      .in("organisation_id", ids.slice(index, index + 150));
    // A failed read shows no rating rather than a typed one.
    if (!error) rows.push(...((data ?? []) as ReviewRatingRow[]));
  }
  return summariseBrandReviews(rows);
}

/** Rating fields for a brand. A demonstration brand has no customers, so it never shows a rating. */
function brandReviewFields(brandId: string, stats: BrandReviewStats | undefined) {
  const real = isDemoRecordId(brandId) ? NO_REVIEW_STATS : (stats ?? NO_REVIEW_STATS);
  return { averageRating: real.averageRating, verifiedReviewCount: real.reviewCount };
}

function mapBrand(row: Record<string, unknown>, viewerId?: string | null, reviews: BrandReviewStats = NO_REVIEW_STATS): IdentitiBrand {
  const base = mapOrganisation(row as Parameters<typeof mapOrganisation>[0], viewerId);
  return {
    ...base,
    passportKind: base.passportKind,
    legalEntityName: (row.legal_entity_name as string | null) ?? null,
    gstin: null,
    gstVerified: completedCheck(base.id, row.gst_verified),
    kycVerified: completedCheck(base.id, row.kyc_verified),
    typicalValueMinInr: (row.typical_value_min_inr as number | null) ?? null,
    typicalValueMaxInr: (row.typical_value_max_inr as number | null) ?? null,
    deliverySlots: (row.delivery_slots as number | null) ?? null,
    designLeadWeeks: (row.design_lead_weeks as number | null) ?? null,
    activeCities: (row.active_cities as number | null) ?? null,
    designCapability: Boolean(row.design_capability),
    executionCapability: Boolean(row.execution_capability),
    capabilityChips: (row.capability_chips as string[]) ?? [],
    categoryLabel: (row.category_label as string | null) ?? null,
    servingRegions: (row.serving_regions as string | null) ?? null,
    ...brandReviewFields(base.id, reviews),
  };
}

/** ISR for public brand directories (service / product). */
export const PUBLIC_BRAND_CACHE_REVALIDATE = 60;

const SERVICE_ORG_TYPES = ["service_provider", "subcontractor", "general_contractor", "developer", "consultancy"];
const PRODUCT_ORG_TYPES = ["manufacturer", "brand", "vendor"];

function brandDirectoryOrFilter(kind: "service_brand" | "product_brand") {
  const types = (kind === "service_brand" ? SERVICE_ORG_TYPES : PRODUCT_ORG_TYPES).join(",");
  return `passport_kind.eq.${kind},and(passport_kind.is.null,organisation_type.in.(${types}))`;
}

export type IdentitiBrandListOptions = { limit?: number };

async function fetchIdentitiBrands(
  kind: "service_brand" | "product_brand",
  options: IdentitiBrandListOptions = {},
  viewerId?: string | null,
  supabaseClient?: SupabaseClient | null,
): Promise<ListResult<IdentitiBrand>> {
  const supabase = supabaseClient ?? (await createServerSupabase());
  if (!supabase) return unconfiguredList<IdentitiBrand>();
  const sessionUserId =
    viewerId !== undefined ? viewerId : ((await getAuthContext()).userId ?? null);
  const run = async (columns: string) => {
    let q = supabase.from("organisations").select(columns).or(brandDirectoryOrFilter(kind)).order("name");
    if (options.limit) q = q.limit(options.limit);
    return q;
  };
  const full = await run(ORGANISATION_GRANTED_COLUMNS);
  const fallback = full.error ? await run(ORGANISATION_SAFE_COLUMNS) : null;
  if (full.error && fallback?.error) return listFail(full.error.message);
  const rows = ((full.error ? fallback?.data : full.data) ?? []) as unknown as Record<string, unknown>[];
  const brands = rows
    .map((row) => mapBrand(row, sessionUserId))
    .filter((brand) => brand.passportKind === kind);
  const stats = await loadReviewStats(supabase, brands.map((brand) => brand.id));
  return listOk(brands.map((brand) => withReviewStats(brand, stats.get(brand.id))));
}

export async function listIdentitiBrands(
  kind: "service_brand" | "product_brand",
  options: IdentitiBrandListOptions = {},
): Promise<ListResult<IdentitiBrand>> {
  return fetchIdentitiBrands(kind, options);
}

/**
 * Cached full directory for anonymous visitors (revalidated on admin publish).
 * A failed read is thrown through the cache and turned back into a failed list
 * outside it, so one transient database error is never stored and replayed for
 * the whole revalidate window. fetchIdentitiBrands returns either rows or an
 * error, never both, so nothing usable is discarded.
 */
export function getCachedIdentitiBrands(kind: "service_brand" | "product_brand"): Promise<ListResult<IdentitiBrand>> {
  return recoverFailedRead(
    unstable_cache(
      throwOnFailedRead(async (): Promise<ListResult<IdentitiBrand>> => {
        const supabase = createAnonSupabase();
        if (!supabase) return unconfiguredList<IdentitiBrand>();
        return fetchIdentitiBrands(kind, {}, null, supabase);
      }),
      ["identiti-brands", kind],
      {
        revalidate: PUBLIC_BRAND_CACHE_REVALIDATE,
        tags: [`identiti-brands-${kind}`],
      },
    )(),
    () => listFail<IdentitiBrand>(),
  );
}

function withReviewStats(brand: IdentitiBrand, stats: BrandReviewStats | undefined): IdentitiBrand {
  return { ...brand, ...brandReviewFields(brand.id, stats) };
}

export async function getIdentitiBrand(slug: string): Promise<ItemResult<IdentitiBrand>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  const session = await getAuthContext();
  const full = await supabase.from("organisations").select(ORGANISATION_GRANTED_COLUMNS).eq("slug", slug).maybeSingle();
  const fallback = full.error ? await supabase.from("organisations").select(ORGANISATION_SAFE_COLUMNS).eq("slug", slug).maybeSingle() : null;
  if (full.error && fallback?.error) return itemFail();
  const row = full.error ? fallback?.data : full.data;
  if (!row) return itemMissing();
  const stats = await loadReviewStats(supabase, [String(row.id)]);
  return itemOk(mapBrand(row, session.userId, stats.get(String(row.id))));
}

function mapProject(row: {
  id: string;
  slug: string;
  name: string;
  project_type: string | null;
  city: string | null;
  size_label: string | null;
  value_label: string | null;
  duration_label: string | null;
  youtube_url: string | null;
  youtube_duration: string | null;
  cover_image_url: string | null;
  summary: string | null;
  qc_notes: string | null;
  testimonial: string | null;
  customer_verified: boolean | null;
  verified: boolean | null;
}): IdentitiProject {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    type: row.project_type,
    city: row.city,
    sizeLabel: row.size_label,
    valueLabel: row.value_label,
    durationLabel: row.duration_label,
    youtubeUrl: row.youtube_url,
    youtubeDuration: row.youtube_duration,
    coverImageUrl: row.cover_image_url,
    summary: row.summary,
    qcNotes: row.qc_notes,
    testimonial: row.testimonial,
    customerVerified: completedCheck(row.id, row.customer_verified),
    verified: completedCheck(row.id, row.verified),
  };
}

const PROJECT_COLUMNS =
  "id, slug, name, project_type, city, size_label, value_label, duration_label, youtube_url, youtube_duration, cover_image_url, summary, qc_notes, testimonial, customer_verified, verified";

export async function listFeaturedProjects(limit = 8): Promise<IdentitiProject[]> {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase
    .from("network_projects")
    .select(PROJECT_COLUMNS)
    .not("cover_image_url", "is", null)
    .order("verified", { ascending: false })
    .order("created_at", { ascending: false })
    .order("name")
    .limit(limit);
  return (data ?? []).map(mapProject);
}

/**
 * Projects that name the organisation as client or main contractor. A failed read is
 * reported in `meta`, so a brand page never shows "no projects" for a read that did not complete.
 */
export async function listIdentitiProjects(organisationId: string): Promise<ListResult<IdentitiProject>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("network_projects")
    .select(PROJECT_COLUMNS)
    .or(`client_organisation_id.eq.${organisationId},main_contractor_id.eq.${organisationId}`);
  if (error) return listFail(error.message);
  return listOk((data ?? []).map(mapProject));
}

/**
 * Projects a person opted in to. Either read failing is reported as a failed list, so a
 * person page never shows "no projects" for a read that did not complete.
 */
export async function listIdentitiProjectsForProfile(profileId: string): Promise<ListResult<IdentitiProject>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const links = await supabase.from("project_contributors").select("project_id").eq("profile_id", profileId).eq("opted_in", true);
  if (links.error) return listFail(links.error.message);
  const ids = (links.data ?? []).map((row) => row.project_id).filter(Boolean);
  if (ids.length === 0) return listOk([]);
  const projects = await supabase.from("network_projects").select(PROJECT_COLUMNS).in("id", ids);
  if (projects.error) return listFail(projects.error.message);
  return listOk((projects.data ?? []).map(mapProject));
}

/**
 * Delivery figures with who stands behind them (self-declared, operator-entered or verified).
 * `data` is null when no figures are recorded; a failed read is reported in `meta` instead.
 * A demonstration brand never delivered anything, so its seeded figures are not shown.
 */
export async function getBrandPerformance(organisationId: string): Promise<ItemResult<BrandPerformance>> {
  if (isDemoRecordId(organisationId)) return itemMissing();
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  const { data, error } = await supabase
    .from("organisation_performance")
    .select("on_time_pct, quality_rating, completed_projects, ongoing_projects, verification_state")
    .eq("organisation_id", organisationId)
    .maybeSingle();
  if (error) return itemFail(error.message);
  return itemOk(presentBrandPerformance(data as PerformanceRow | null));
}

export async function listBrandStrengths(organisationId: string): Promise<ListResult<BrandStrength>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  // "*" keeps this working before and after operator_entered exists.
  const { data, error } = await supabase.from("organisation_strengths").select("*").eq("organisation_id", organisationId);
  if (error) return listFail(error.message);
  return listOk(
    (data ?? []).map((row) =>
      presentBrandStrength(row as { id: string; title: string; metric_label?: string | null; body?: string | null; operator_entered?: boolean | null }),
    ),
  );
}

export type BrandVideoRow = { id: string; kind: string | null; title: string; youtube_url: string; duration_label: string | null };

export async function listBrandVideos(organisationId: string): Promise<ListResult<BrandVideoRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase
    .from("organisation_videos")
    .select("id, kind, title, youtube_url, duration_label")
    .eq("organisation_id", organisationId);
  if (error) return listFail(error.message);
  return listOk((data ?? []) as BrandVideoRow[]);
}

/**
 * The review block of a brand page, decided on the server (rls-organisations-17).
 * Only a model-generated summary with enough linked source records is returned
 * as AI; operator-typed text comes back as an operator note; anything below the
 * evidence threshold is not returned at all, so it never reaches the browser.
 */
export async function getBrandAi(organisationId: string): Promise<BrandReviewPulse> {
  const supabase = await createServerSupabase();
  if (!supabase) return { state: "low_evidence", sourceLabel: aiReviewSourceLabel("vantage_forum") };
  const [settings, review, organisation] = await Promise.all([
    supabase
      .from("organisation_ai_review_settings")
      .select("ai_review_source, ai_review_enabled, minimum_source_count, manual_review_required")
      .eq("organisation_id", organisationId)
      .maybeSingle(),
    // "*" keeps this working before and after the origin / source_refs columns exist.
    supabase.from("organisation_ai_reviews").select("*").eq("organisation_id", organisationId).maybeSingle(),
    supabase.from("organisations").select("passport_kind").eq("id", organisationId).maybeSingle(),
  ]);
  const fallback: AiReviewSource = organisation.data?.passport_kind === "product_brand" ? "google_reviews" : "vantage_forum";
  // A failed read must not be reported as "not enough sources".
  if (settings.error || review.error) return { state: "unavailable", sourceLabel: aiReviewSourceLabel(fallback) };
  return presentBrandReviewPulse(
    (review.data as AiReviewRow | null) ?? null,
    (settings.data as AiReviewSettingsRow | null) ?? null,
    fallback,
  );
}

/** A brand_products row as the public pages read it. */
export type BrandProductRow = {
  id: string;
  slug: string;
  name: string;
  organisation_id: string;
  application_family: string;
  category: string | null;
  description: string | null;
  indicative_price_label: string | null;
  photo_url: string | null;
  youtube_url: string | null;
  warranty_label: string | null;
  unit_label: string | null;
  availability: string;
};

/** A brand's catalogue. A failed read is reported in `meta`, never returned as "no products". */
export async function listBrandProducts(organisationId: string): Promise<ListResult<BrandProductRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const { data, error } = await supabase.from("brand_products").select("*").eq("organisation_id", organisationId).order("name");
  if (error) return listFail(error.message);
  return listOk((data ?? []) as BrandProductRow[]);
}

/**
 * One product by slug. `data` is null with an empty `meta` when the product does not
 * exist; a failed read sets `meta.error`, so the page can tell a 404 from an outage.
 */
export async function getBrandProduct(organisationId: string, productSlug: string): Promise<ItemResult<BrandProductRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredItem();
  const { data, error } = await supabase
    .from("brand_products")
    .select("*")
    .eq("organisation_id", organisationId)
    .eq("slug", productSlug)
    .maybeSingle();
  if (error) return itemFail(error.message);
  return data ? itemOk(data as BrandProductRow) : itemMissing();
}

export async function listProfessionals(
  filters: { query?: string; city?: string; availability?: string; skill?: string } = {},
  options: { pageSize?: number } = {},
) {
  return listPublicProfiles(
    { ...filters, query: filters.query },
    { pageSize: options.pageSize ?? 60 },
  ).then((result) => ({
    ...result,
    data: result.data.filter((person) => person.occupationMode === "white_collar" || person.occupationMode === "freelancer"),
  }));
}

export async function listGigWorkers(
  filters: { query?: string; city?: string; availability?: string; skill?: string } = {},
  options: { pageSize?: number } = {},
) {
  return listPublicProfiles(
    { ...filters, query: filters.query, trade: filters.skill },
    { pageSize: options.pageSize ?? 60 },
  ).then((result) => ({
    ...result,
    data: result.data.filter((person) => person.occupationMode === "blue_collar" || person.occupationMode === "contractor"),
  }));
}

/**
 * People who opted in to being shown on projects that name the organisation as client or
 * main contractor. Not filtered by verification and not linked to any product: the pages
 * must describe them as people on those projects, nothing more. Any of the three reads
 * failing is reported as a failed list.
 */
export async function listBrandPeople(organisationId: string): Promise<ListResult<PublicProfile>> {
  const projects = await listIdentitiProjects(organisationId);
  if (projects.meta.error) return listFail(projects.meta.error);
  const ids = projects.data.map((project) => project.id);
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  if (ids.length === 0) return listOk([]);
  const links = await supabase.from("project_contributors").select("profile_id").in("project_id", ids).eq("opted_in", true);
  if (links.error) return listFail(links.error.message);
  const profileIds = [...new Set((links.data ?? []).map((row) => row.profile_id).filter(Boolean))];
  if (profileIds.length === 0) return listOk([]);
  const people = await supabase.from("public_profiles").select("*").in("id", profileIds);
  if (people.error) return listFail(people.error.message);
  return listOk((people.data ?? []).map(mapPublicProfile));
}

export type ProjectProductUse = {
  id: string;
  application: string | null;
  location: string | null;
  endorsement: string | null;
  verified: boolean;
  product: { id: string; slug: string; name: string; organisation_id: string } | null;
  brand: IdentitiBrand | null;
};

/** Products tagged on a project. A failed read is reported, never returned as "no products". */
export async function listProductUsesForProject(projectId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList<ProjectProductUse>();
  const { data, error } = await supabase
    .from("product_project_uses")
    .select("id, application, location, endorsement, verified, product_id, project_id")
    .eq("project_id", projectId);
  if (error) return listFail<ProjectProductUse>(error.message);
  const productIds = [...new Set((data ?? []).map((row) => row.product_id).filter(Boolean))];
  if (productIds.length === 0) return listOk<ProjectProductUse>([]);
  const products = await supabase.from("brand_products").select("*").in("id", productIds);
  if (products.error) return listFail<ProjectProductUse>(products.error.message);
  const orgIds = [...new Set((products.data ?? []).map((row) => row.organisation_id).filter(Boolean))];
  const brands = orgIds.length
    ? await Promise.all(orgIds.map((id) => getIdentitiBrandById(id)))
    : [];
  const brandById = new Map(brands.filter(Boolean).map((brand) => [brand!.id, brand!]));
  const productById = new Map((products.data ?? []).map((product) => [product.id, product as NonNullable<ProjectProductUse["product"]>]));
  return listOk<ProjectProductUse>(
    (data ?? []).map((row) => {
      const product = productById.get(row.product_id) ?? null;
      const brand = product ? brandById.get(product.organisation_id) ?? null : null;
      return {
        id: row.id,
        application: row.application as string | null,
        location: row.location as string | null,
        endorsement: row.endorsement as string | null,
        verified: completedCheck(projectId, row.verified),
        product,
        brand,
      };
    }),
  );
}

export async function listAllBrandProducts() {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase.from("brand_products").select("*").order("name");
  return data ?? [];
}

export type BrandProductUse = {
  id: string;
  application: string | null;
  location: string | null;
  endorsement: string | null;
  verified: boolean;
  product: BrandProductRow | null;
  project: IdentitiProject | null;
};

/**
 * Recorded uses of a brand's products on projects (product_project_uses rows). The
 * catalogue, the uses and the projects are three reads; any of them failing is reported
 * as a failed list, never as "not used anywhere".
 */
export async function listProductProjectUses(organisationId: string): Promise<ListResult<BrandProductUse>> {
  const products = await listBrandProducts(organisationId);
  if (products.meta.error) return listFail(products.meta.error);
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  const ids = products.data.map((product) => product.id);
  if (ids.length === 0) return listOk([]);
  const uses = await supabase
    .from("product_project_uses")
    .select("id, application, location, endorsement, verified, product_id, project_id")
    .in("product_id", ids);
  if (uses.error) return listFail(uses.error.message);
  const projectIds = [...new Set((uses.data ?? []).map((row) => row.project_id).filter(Boolean))];
  const projects = projectIds.length
    ? await supabase.from("network_projects").select(PROJECT_COLUMNS).in("id", projectIds)
    : { data: [], error: null };
  if (projects.error) return listFail(projects.error.message);
  const byId = new Map((projects.data ?? []).map((row) => [row.id, mapProject(row)]));
  const productById = new Map(products.data.map((product) => [product.id, product]));
  return listOk(
    (uses.data ?? []).map((row) => ({
      id: row.id as string,
      application: row.application as string | null,
      location: row.location as string | null,
      endorsement: row.endorsement as string | null,
      verified: completedCheck(organisationId, row.verified),
      product: productById.get(row.product_id) ?? null,
      project: row.project_id ? byId.get(row.project_id) ?? null : null,
    })),
  );
}

/** One member's work photos. A failed read shows as no photos here; the page has no separate notice for it. */
export async function listPortfolio(profileId: string) {
  const grouped = await listPortfoliosForProfiles([profileId]).catch(() => null);
  return grouped?.[profileId] ?? [];
}

/**
 * Work photos grouped by profile. Throws when the read fails, so a caller can
 * tell "photos could not be loaded" from "nobody has photos" (the gig worker
 * directory catches it and says so).
 */
export async function listPortfoliosForProfiles(profileIds: string[]) {
  const supabase = await createServerSupabase();
  if (!supabase || profileIds.length === 0) return {} as Record<string, Array<{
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
  }>>;
  const { data, error } = await supabase
    .from("work_portfolio_items")
    .select("*")
    .in("profile_id", profileIds)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const projectIds = [...new Set((data ?? []).map((row) => row.project_id).filter(Boolean))];
  const projects = projectIds.length
    ? await supabase.from("network_projects").select("id, slug, name").in("id", projectIds)
    : { data: [] };
  const byId = new Map((projects.data ?? []).map((row) => [row.id, row]));
  const grouped: Record<string, Array<{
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
  }>> = {};
  for (const row of data ?? []) {
    const item = {
      ...row,
      supervisor_verified: completedCheck(row.profile_id, row.supervisor_verified),
      brand_verified: completedCheck(row.profile_id, row.brand_verified),
      project: row.project_id ? byId.get(row.project_id) ?? null : null,
    };
    (grouped[row.profile_id] ??= []).push(item);
  }
  return grouped;
}

export async function listSupervisorReviews(profileId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase.from("supervisor_reviews").select("*").eq("profile_id", profileId).order("created_at", { ascending: false });
  return data ?? [];
}

export async function listSkillFacts(profileId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase.from("skill_passport_facts").select("*").eq("profile_id", profileId);
  return data ?? [];
}

export async function recordIdentitiEvent(name: string, kind: string, id: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return;
  await trackEvent(supabase, name, kind, id);
}

export function forumEntityForBrand(kind: IdentitiBrand["passportKind"]): ForumEntityType | null {
  if (kind === "service_brand" || kind === "product_brand") return kind;
  return null;
}

export async function getIdentitiBrandById(id: string): Promise<IdentitiBrand | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const session = await getAuthContext();
  const full = await supabase.from("organisations").select(ORGANISATION_GRANTED_COLUMNS).eq("id", id).maybeSingle();
  const fallback = full.error ? await supabase.from("organisations").select(ORGANISATION_SAFE_COLUMNS).eq("id", id).maybeSingle() : null;
  const row = full.error ? fallback?.data : full.data;
  if (!row) return null;
  const stats = await loadReviewStats(supabase, [String(row.id)]);
  return mapBrand(row, session.userId, stats.get(String(row.id)));
}

export async function getBrandProductById(productId: string) {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data } = await supabase.from("brand_products").select("*").eq("id", productId).maybeSingle();
  return data;
}

export async function listForumLinks() {
  const supabase = await createServerSupabase();
  if (!supabase) return [];
  const { data } = await supabase
    .from("forum_entity_links")
    .select("entity_type, entity_id, brand_id, product_id, forum_hub_id, forum_thread_id, thread_slug, canonical_url, status")
    .order("updated_at", { ascending: false });
  return data ?? [];
}

export async function resolveForumTarget(entityType: ForumEntityType, entityId: string) {
  if (entityType === "product") {
    const product = await getBrandProductById(entityId);
    if (!product) return null;
    const brand = await getIdentitiBrandById(product.organisation_id);
    if (!brand) return null;
    return {
      brand,
      brandId: brand.id,
      productId: product.id as string,
      returnPath: `/product-brands/${brand.slug}/products/${product.slug}`,
    };
  }
  const brand = await getIdentitiBrandById(entityId);
  if (!brand || forumEntityForBrand(brand.passportKind) !== entityType) return null;
  return {
    brand,
    brandId: brand.id,
    productId: undefined as string | undefined,
    returnPath: brand.passportKind === "product_brand" ? `/product-brands/${brand.slug}` : `/service-brands/${brand.slug}`,
  };
}
