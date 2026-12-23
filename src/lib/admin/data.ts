import { requirePlatformAdminResult } from "@/lib/admin/access";
import { adminSearchTerm } from "@/lib/admin/search";
import { OPEN_GIG_SEATS_FILTER } from "@/lib/data/network";
import { seedIdExclusionFilters, seedIdOnlyFilter } from "@/lib/domain/sample-records";
import {
  ADMIN_AUDIT_PAGE_SIZE,
  ADMIN_PAGE_SIZE,
  adminPageRange,
  verificationQueueAscending,
} from "@/features/admin/admin-list";
import {
  JOURNAL_STATUSES,
  sanitizeJournalSearchTerm,
  type JournalStatus,
  type SiteJournalRow,
} from "@/lib/domain/site-journal";
import { isDemoRecordId } from "@/lib/domain/demo";
import { reportTarget, type ReportTargetRow } from "@/lib/domain/reports";
import { ENQUIRY_MESSAGE_PREFIXES, isEnquiryStatus, maskPhones, type EnquiryStatus } from "@/lib/domain/enquiry";
import { itemLabel, parseSnapshot, WORK_CONFIRMATIONS_KEY, type ConfirmationStatus } from "@/lib/domain/work-confirmation";
import { isFeatureEnabled } from "@/lib/features/flags";

export type AdminStats = {
  people: number;
  professionals: number;
  gigWorkers: number;
  organisations: number;
  projects: number;
  openJobs: number;
  openGigs: number;
  posts: number;
  conversations: number;
  pendingVerifications: number;
  openReports: number;
  operators: number;
  seedEnabled: boolean;
  hiddenPeople: number;
  hiddenOrganisations: number;
  vendorContacts: number;
  jobApplications: number;
  gigApplications: number;
  pendingSiteJournals: number;
  forumMappings: number;
  /**
   * Visible people without a photo + visible organisations without a logo + projects without a cover: the main
   * image of each, as the Media coverage report counts it, so the overview and that report agree.
   */
  missingMedia: number;
  /** Counts whose query failed on this load. They read 0 above, so pages must not present them as real zeros. */
  unavailable?: string[];
};

async function adminClient() {
  const gate = await requirePlatformAdminResult();
  if (!gate.ok) return null;
  return gate.auth.admin;
}

export async function loadAdminStats(): Promise<AdminStats | null> {
  const admin = await adminClient();
  if (!admin) return null;
  // Open as on the public board: not closed, not taken down, and for a gig with seats left.
  const countOpen = async (table: "job_posts" | "gig_posts") => {
    const run = (withHidden: boolean) => {
      let open = admin.from(table).select("id", { count: "exact", head: true }).is("closed_at", null);
      if (table === "gig_posts") open = open.or(OPEN_GIG_SEATS_FILTER);
      return withHidden ? open.eq("admin_hidden", false) : open;
    };
    const first = await run(true);
    // admin_hidden arrives with the listing takedown migration; until then nothing is taken down.
    return first.error ? run(false) : first;
  };
  const [
    people,
    professionals,
    gigWorkers,
    organisations,
    projects,
    jobs,
    gigs,
    posts,
    conversations,
    verifications,
    reports,
    operators,
    settings,
    hiddenPeople,
    hiddenOrgs,
    vendorContacts,
    jobApplications,
    gigApplications,
    pendingJournals,
    forumMappings,
    peopleMissingAvatar,
    orgsMissingMedia,
    projectsMissingCover,
  ] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }).in("occupation_mode", ["white_collar", "freelancer"]),
    admin.from("profiles").select("id", { count: "exact", head: true }).in("occupation_mode", ["blue_collar", "contractor"]),
    admin.from("organisations").select("id", { count: "exact", head: true }),
    admin.from("network_projects").select("id", { count: "exact", head: true }),
    countOpen("job_posts"),
    countOpen("gig_posts"),
    admin.from("posts").select("id", { count: "exact", head: true }).is("hidden_at", null),
    admin.from("conversations").select("id", { count: "exact", head: true }),
    admin.from("verification_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin.from("content_reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    admin.from("platform_admins").select("profile_id", { count: "exact", head: true }),
    admin.from("platform_settings").select("seed_data_enabled").eq("id", 1).maybeSingle(),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("admin_hidden", true),
    admin.from("organisations").select("id", { count: "exact", head: true }).eq("admin_hidden", true),
    admin.from("conversations").select("id", { count: "exact", head: true }).in("kind", ["enquiry", "organisation"]),
    admin.from("job_applications").select("id", { count: "exact", head: true }),
    admin.from("gig_applications").select("id", { count: "exact", head: true }),
    admin
      .from("site_journals")
      .select("id", { count: "exact", head: true })
      .in("status", ["draft", "pending_review"]),
    admin.from("forum_entity_links").select("id", { count: "exact", head: true }),
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("admin_hidden", false)
      .is("avatar_path", null),
    // A missing logo is a gap even when a cover is set: Media coverage counts organisations by their logo.
    admin
      .from("organisations")
      .select("id", { count: "exact", head: true })
      .eq("admin_hidden", false)
      .is("logo_path", null),
    admin.from("network_projects").select("id", { count: "exact", head: true }).is("cover_image_url", null),
  ]);
  // Keyed like AdminStats, so a page can tell a failed count from a real zero.
  const results: Record<string, { error: unknown }> = {
    people,
    professionals,
    gigWorkers,
    organisations,
    projects,
    openJobs: jobs,
    openGigs: gigs,
    posts,
    conversations,
    pendingVerifications: verifications,
    openReports: reports,
    operators,
    hiddenPeople,
    hiddenOrganisations: hiddenOrgs,
    vendorContacts,
    jobApplications,
    gigApplications,
    pendingSiteJournals: pendingJournals,
    forumMappings,
    missingMedia: { error: peopleMissingAvatar.error ?? orgsMissingMedia.error ?? projectsMissingCover.error },
  };
  const unavailable = Object.entries(results)
    .filter(([, result]) => Boolean(result.error))
    .map(([key]) => key);
  return {
    unavailable,
    people: people.count ?? 0,
    professionals: professionals.count ?? 0,
    gigWorkers: gigWorkers.count ?? 0,
    organisations: organisations.count ?? 0,
    projects: projects.count ?? 0,
    openJobs: jobs.count ?? 0,
    openGigs: gigs.count ?? 0,
    posts: posts.count ?? 0,
    conversations: conversations.count ?? 0,
    pendingVerifications: verifications.count ?? 0,
    openReports: reports.count ?? 0,
    operators: operators.count ?? 0,
    seedEnabled: Boolean(settings.data?.seed_data_enabled),
    hiddenPeople: hiddenPeople.count ?? 0,
    hiddenOrganisations: hiddenOrgs.count ?? 0,
    vendorContacts: vendorContacts.count ?? 0,
    jobApplications: jobApplications.count ?? 0,
    gigApplications: gigApplications.count ?? 0,
    pendingSiteJournals: pendingJournals.count ?? 0,
    forumMappings: forumMappings.count ?? 0,
    missingMedia: (peopleMissingAvatar.count ?? 0) + (orgsMissingMedia.count ?? 0) + (projectsMissingCover.count ?? 0),
  };
}

/**
 * Live / Demo tabs. `id` is a uuid column and Postgres has no LIKE for uuid
 * (error 42883), so seeded ids are matched by uuid range instead. Each
 * exclusion group is its own `.or()`, which PostgREST ANDs with the rest,
 * including a search term's `.or()`.
 */
function applyAdminSourceFilter<T extends { or: (filters: string) => T }>(q: T, source: "all" | "live" | "demo"): T {
  if (source === "demo") return q.or(seedIdOnlyFilter());
  if (source === "live") return seedIdExclusionFilters().reduce((query, group) => query.or(group), q);
  return q;
}

export async function listAdminPeople(
  query: string,
  page = 1,
  visibility: "all" | "hidden" | "visible" = "all",
  source: "all" | "live" | "demo" = "all",
) {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  let q = admin
    .from("profiles")
    .select(
      "id, handle, full_name, headline, city, occupation_mode, identity_verified, employment_verified, trade_verified, admin_hidden, created_at, avatar_path",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);
  if (visibility === "hidden") q = q.eq("admin_hidden", true);
  if (visibility === "visible") q = q.eq("admin_hidden", false);
  q = applyAdminSourceFilter(q, source);
  const term = adminSearchTerm(query);
  if (term) q = q.or(`full_name.ilike.%${term}%,handle.ilike.%${term}%,city.ilike.%${term}%`);
  const { data, count } = await q;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getAdminPerson(id: string) {
  const admin = await adminClient();
  if (!admin) return null;
  const profile = await admin.from("profiles").select("id, handle, full_name, headline, about, city, state, occupation_mode, professional_title, identity_verified, employment_verified, trade_verified, admin_hidden, created_at, website, avatar_path, cover_path, availability_status").eq("id", id).maybeSingle();
  if (!profile.data) return null;
  const workConfirmationsRead = loadAdminWorkConfirmations(admin, String(profile.data.id));
  const [requests, certs, projects, jobApps, gigApps, posts] = await Promise.all([
    admin.from("verification_requests").select("id, kind, status, created_at, reviewer_note, profile_id").eq("profile_id", id).order("created_at", { ascending: false }),
    admin.from("profile_certifications").select("id, name, issuer, category, verification_state, public_visible").eq("profile_id", id).order("created_at", { ascending: false }),
    admin.from("network_projects").select("id, name").order("name").limit(80),
    admin.from("job_applications").select("id, status, created_at, job_id").eq("profile_id", id).order("created_at", { ascending: false }).limit(20),
    admin.from("gig_applications").select("id, status, created_at, gig_id").eq("profile_id", id).order("created_at", { ascending: false }).limit(20),
    admin.from("posts").select("id, body, created_at, hidden_at").eq("author_profile_id", id).order("created_at", { ascending: false }).limit(12),
  ]);
  return {
    profile: profile.data,
    requests: requests.data ?? [],
    certifications: certs.data ?? [],
    projects: projects.data ?? [],
    jobApplications: jobApps.data ?? [],
    gigApplications: gigApps.data ?? [],
    posts: posts.data ?? [],
    workConfirmations: await workConfirmationsRead,
  };
}

/** One work confirmation by link, as operators see it on a person's record. */
export type AdminWorkConfirmation = {
  id: string;
  /** received: this person asked; given: this person answered. */
  direction: "received" | "given";
  status: ConfirmationStatus;
  itemKind: "experience" | "photo";
  itemLabel: string;
  /** The other person; null while a link is unanswered. */
  other: { id: string; name: string; handle: string | null } | null;
  sentToLabel: string | null;
  relationship: string | null;
  role: string | null;
  note: string | null;
  shown: boolean;
  createdAt: string;
  answeredAt: string | null;
  expiresAt: string;
};

/**
 * "off" while the passport-work-confirmations switch is off or the table is
 * missing (supabase/migrations/20261222200000_work_confirmations.sql not
 * applied): the console then shows nothing new.
 */
export type AdminWorkConfirmations =
  | { state: "off" }
  | { state: "unavailable" }
  | { state: "ready"; rows: AdminWorkConfirmation[] };

type WorkConfirmationAdminRow = {
  id: string;
  requester_id: string;
  confirmer_id: string | null;
  experience_id: string | null;
  item_snapshot: unknown;
  sent_to_label: string | null;
  status: string;
  relationship: string | null;
  confirmer_role: string | null;
  note: string | null;
  shown: boolean;
  created_at: string;
  answered_at: string | null;
  expires_at: string;
};

const WORK_CONFIRMATION_STATUSES: readonly ConfirmationStatus[] = ["pending", "confirmed", "declined", "lapsed"];

async function loadAdminWorkConfirmations(
  admin: NonNullable<Awaited<ReturnType<typeof adminClient>>>,
  profileId: string,
): Promise<AdminWorkConfirmations> {
  if (!(await isFeatureEnabled(WORK_CONFIRMATIONS_KEY))) return { state: "off" };
  const { data, error } = await admin
    .from("work_confirmations")
    .select("id, requester_id, confirmer_id, experience_id, item_snapshot, sent_to_label, status, relationship, confirmer_role, note, shown, created_at, answered_at, expires_at")
    .or(`requester_id.eq.${profileId},confirmer_id.eq.${profileId}`)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) return error.code === "42P01" || error.code === "PGRST205" ? { state: "off" } : { state: "unavailable" };
  const rows = (data ?? []) as WorkConfirmationAdminRow[];
  const otherIds = [
    ...new Set(
      rows
        .map((row) => (row.requester_id === profileId ? row.confirmer_id : row.requester_id))
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  const people = otherIds.length ? await admin.from("profiles").select("id, full_name, handle").in("id", otherIds) : { data: [] };
  const byId = new Map(
    ((people.data ?? []) as { id: string; full_name: string | null; handle: string | null }[]).map((row) => [row.id, row]),
  );
  return {
    state: "ready",
    rows: rows.map((row) => {
      const direction = row.requester_id === profileId ? ("received" as const) : ("given" as const);
      const otherId = direction === "received" ? row.confirmer_id : row.requester_id;
      const person = otherId ? byId.get(otherId) : undefined;
      const itemKind = row.experience_id ? ("experience" as const) : ("photo" as const);
      const item = parseSnapshot(itemKind, row.item_snapshot);
      const status = WORK_CONFIRMATION_STATUSES.find((value) => value === row.status) ?? "lapsed";
      const fallbackLabel = itemKind === "experience" ? "A role" : "A work photo";
      return {
        id: row.id,
        direction,
        status,
        itemKind,
        itemLabel: item ? itemLabel(item) : fallbackLabel,
        other: otherId ? { id: otherId, name: person?.full_name?.trim() || "Unknown person", handle: person?.handle ?? null } : null,
        sentToLabel: row.sent_to_label,
        relationship: row.relationship,
        role: row.confirmer_role,
        note: row.note,
        shown: row.shown,
        createdAt: row.created_at,
        answeredAt: row.answered_at,
        expiresAt: row.expires_at,
      };
    }),
  };
}

export async function listAdminOrganisations(
  query: string,
  page = 1,
  visibility: "all" | "hidden" | "visible" = "all",
  source: "all" | "live" | "demo" = "all",
) {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  let q = admin
    .from("organisations")
    .select("id, slug, name, organisation_type, passport_kind, city, industry, admin_hidden, created_at, logo_path", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (visibility === "hidden") q = q.eq("admin_hidden", true);
  if (visibility === "visible") q = q.eq("admin_hidden", false);
  q = applyAdminSourceFilter(q, source);
  const term = adminSearchTerm(query);
  if (term) q = q.or(`name.ilike.%${term}%,slug.ilike.%${term}%,city.ilike.%${term}%`);
  const { data, count } = await q;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function getAdminOrganisation(id: string) {
  const admin = await adminClient();
  if (!admin) return null;
  const org = await admin
    .from("organisations")
    .select("id, slug, name, tagline, about, organisation_type, passport_kind, city, industry, admin_hidden, public_phone, public_email, website, gst_verified, kyc_verified, created_at, cover_path, logo_path, category_label, serving_regions")
    .eq("id", id)
    .maybeSingle();
  if (!org.data) return null;
  const [creds, projects, ai, review, products, performance, strengths, videos, people, checks, reviewRows] = await Promise.all([
    admin.from("organisation_credentials").select("id, name, category, verification_state, expiry_label").eq("organisation_id", id),
    admin.from("network_projects").select("id, slug, name, verified, status, city, cover_image_url, youtube_url, qc_notes, testimonial, value_label").or(`client_organisation_id.eq.${id},main_contractor_id.eq.${id}`),
    admin.from("organisation_ai_review_settings").select("ai_review_source, ai_review_enabled, minimum_source_count").eq("organisation_id", id).maybeSingle(),
    // "*" so the page works before and after the origin column exists.
    admin.from("organisation_ai_reviews").select("*").eq("organisation_id", id).maybeSingle(),
    admin.from("brand_products").select("id, slug, name, application_family, category, description, photo_url, youtube_url, indicative_price_label").eq("organisation_id", id).order("name"),
    admin.from("organisation_performance").select("on_time_pct, quality_rating, completed_projects, ongoing_projects, verification_state").eq("organisation_id", id).maybeSingle(),
    admin.from("organisation_strengths").select("*").eq("organisation_id", id),
    admin.from("organisation_videos").select("id, title, youtube_url").eq("organisation_id", id),
    admin.from("profiles").select("id, full_name").order("full_name").limit(80),
    // Operator-only history. The GSTIN is never selected for display: only whether one was recorded.
    admin
      .from("organisation_verification_records")
      .select("id, check_kind, verified, evidence_note, gstin, recorded_by, recorded_at")
      .eq("organisation_id", id)
      .order("recorded_at", { ascending: false })
      .limit(20),
    admin.from("reviews").select("rating").eq("organisation_id", id),
  ]);
  const projectRows = projects.data ?? [];
  const projectIds = projectRows.map((row) => row.id);
  const contributors = projectIds.length
    ? await admin
        .from("project_contributors")
        .select("id, project_id, profile_id, role_title, opted_in")
        .in("project_id", projectIds)
    : { data: [] as { id: string; project_id: string; profile_id: string; role_title: string | null; opted_in: boolean }[] };
  const contributorRows = contributors.data ?? [];
  const recorderIds = (checks.data ?? []).map((row) => row.recorded_by).filter(Boolean) as string[];
  const contributorIds = contributorRows.map((row) => row.profile_id);
  const nameIds = [...new Set([...recorderIds, ...contributorIds])];
  const names = nameIds.length ? await admin.from("profiles").select("id, full_name, handle").in("id", nameIds) : { data: [] };
  const nameById = new Map((names.data ?? []).map((row) => [row.id, row]));
  const projectById = new Map(projectRows.map((row) => [row.id, row]));
  const ratings = (reviewRows.data ?? []).map((row) => Number(row.rating)).filter((value) => Number.isFinite(value));
  const reviewData = review.data as { origin?: string | null; summary?: string | null; generated_at?: string | null; source_refs?: string[] | null } | null;
  return {
    organisation: org.data,
    credentials: creds.data ?? [],
    projects: projectRows,
    ai: ai.data,
    review: reviewData
      ? {
          origin: reviewData.origin === "model" ? ("model" as const) : ("operator" as const),
          summary: reviewData.summary ?? "",
          writtenAt: reviewData.generated_at ?? null,
          linkedSources: (reviewData.source_refs ?? []).length,
        }
      : null,
    products: products.data ?? [],
    performance: performance.data,
    strengths: (strengths.data ?? []) as { id: string; title: string; metric_label: string | null; operator_entered?: boolean | null }[],
    videos: videos.data ?? [],
    people: people.data ?? [],
    checks: {
      available: !checks.error,
      history: (checks.data ?? []).map((row) => ({
        id: row.id as string,
        check: row.check_kind as "gst" | "kyc",
        verified: Boolean(row.verified),
        evidenceNote: row.evidence_note as string,
        gstinRecorded: Boolean(row.gstin),
        recordedAt: row.recorded_at as string,
        recordedBy: row.recorded_by ? nameById.get(row.recorded_by)?.full_name ?? null : null,
      })),
    },
    reviewStats: {
      count: ratings.length,
      average: ratings.length ? Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10 : null,
    },
    contributors: contributorRows.map((row) => ({
      id: row.id,
      roleTitle: row.role_title,
      optedIn: Boolean(row.opted_in),
      project: projectById.get(row.project_id) ?? null,
      person: nameById.get(row.profile_id) ?? null,
      profileId: row.profile_id,
    })),
  };
}

export async function listAdminForumLinks() {
  const admin = await adminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("forum_entity_links")
    .select("id, entity_type, entity_id, brand_id, thread_slug, canonical_url, status, updated_at")
    .order("updated_at", { ascending: false })
    .limit(80);
  const links = data ?? [];
  // Each mapping's brand or product by name, so a card says which one it is instead of showing an id.
  const productIds = [...new Set(links.filter((link) => link.entity_type === "product").map((link) => link.entity_id))];
  const products = productIds.length
    ? await admin.from("brand_products").select("id, name, organisation_id").in("id", productIds)
    : { data: [] as { id: string; name: string; organisation_id: string }[], error: null };
  const orgIds = [
    ...new Set([
      ...links.filter((link) => link.entity_type !== "product").map((link) => link.entity_id),
      ...(products.data ?? []).map((product) => product.organisation_id),
    ]),
  ];
  const orgs = orgIds.length
    ? await admin.from("organisations").select("id, name, logo_path").in("id", orgIds)
    : { data: [] as { id: string; name: string; logo_path: string | null }[], error: null };
  const productById = new Map((products.data ?? []).map((row) => [row.id, row]));
  const orgById = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  return links.map((link) => {
    if (link.entity_type === "product") {
      const product = productById.get(link.entity_id);
      const brand = product ? orgById.get(product.organisation_id) : undefined;
      return {
        ...link,
        entityName: product?.name ?? null,
        brandName: brand?.name ?? null,
        /** The brand a product belongs to. */
        ownerId: product?.organisation_id ?? null,
        logoPath: brand?.logo_path ?? null,
        // Only a read that worked and found nothing says the record is gone.
        entityMissing: !products.error && !product,
      };
    }
    const org = orgById.get(link.entity_id);
    return {
      ...link,
      entityName: org?.name ?? null,
      brandName: null,
      ownerId: null,
      logoPath: org?.logo_path ?? null,
      entityMissing: !orgs.error && !org,
    };
  });
}

export type AdminForumTargetType = "service_brand" | "product_brand" | "product";

/** A brand or product a forum mapping can point at. */
export type AdminForumTarget = {
  id: string;
  name: string;
  /** For a product, the brand it belongs to. */
  brandName: string | null;
  /** Hidden from discovery by an operator (for a product, its brand is). */
  hidden: boolean;
  /** A demonstration record (for a product, it or its brand is). */
  demo: boolean;
};

/** The most brands, and the most products, the mapping form lists. */
const FORUM_TARGET_LIMIT = 1000;

/**
 * The brands or products of one type, A to Z. Null when the list could not be read, and "too_many" when there
 * are more than the form lists. Either way the form asks for the record's ID, so a short list is never offered
 * as the whole catalogue.
 */
export type AdminForumTargetList = AdminForumTarget[] | "too_many" | null;

/**
 * What a forum mapping can point at, grouped the way the public Forums page groups it: brands by their passport
 * kind, and brand products.
 */
export async function listAdminForumTargets(): Promise<Record<AdminForumTargetType, AdminForumTargetList>> {
  const admin = await adminClient();
  if (!admin) return { service_brand: null, product_brand: null, product: null };
  const [brands, products] = await Promise.all([
    admin
      .from("organisations")
      .select("id, name, passport_kind, admin_hidden", { count: "exact" })
      .in("passport_kind", ["service_brand", "product_brand"])
      .order("name")
      .limit(FORUM_TARGET_LIMIT),
    admin
      .from("brand_products")
      .select("id, name, organisation_id", { count: "exact" })
      .order("name")
      .limit(FORUM_TARGET_LIMIT),
  ]);
  // A read is cut short when it holds fewer rows than it counted, or, with no count, when it filled the limit.
  const cutShort = (rows: number, count: number | null) => (count === null ? rows >= FORUM_TARGET_LIMIT : count > rows);
  const brandRows = brands.error ? null : (brands.data ?? []);
  const brandTargets = (kind: "service_brand" | "product_brand"): AdminForumTargetList => {
    if (!brandRows) return null;
    // One read holds both brand kinds, so when it is cut short neither kind's list is whole.
    if (cutShort(brandRows.length, brands.count)) return "too_many";
    return brandRows
      .filter((row) => row.passport_kind === kind)
      .map((row) => ({
        id: row.id,
        name: row.name,
        brandName: null,
        hidden: Boolean(row.admin_hidden),
        demo: isDemoRecordId(row.id),
      }));
  };
  const productsCutShort = !products.error && cutShort(products.data?.length ?? 0, products.count);
  let productTargets: AdminForumTargetList = productsCutShort ? "too_many" : null;
  if (!products.error && !productsCutShort) {
    const rows = products.data ?? [];
    const owners = new Map<string, { name: string; admin_hidden: boolean | null }>(
      (brandRows ?? []).map((row) => [row.id, row]),
    );
    const missing = [...new Set(rows.map((row) => row.organisation_id).filter((id) => id && !owners.has(id)))];
    if (missing.length) {
      const extra = await admin.from("organisations").select("id, name, admin_hidden").in("id", missing);
      for (const row of extra.data ?? []) owners.set(row.id, row);
    }
    productTargets = rows.map((row) => {
      const owner = owners.get(row.organisation_id);
      return {
        id: row.id,
        name: row.name,
        brandName: owner?.name ?? null,
        hidden: Boolean(owner?.admin_hidden),
        demo: isDemoRecordId(row.id) || isDemoRecordId(row.organisation_id),
      };
    });
  }
  return { service_brand: brandTargets("service_brand"), product_brand: brandTargets("product_brand"), product: productTargets };
}

/** Null when the list could not be read, so a failed read is never shown as "none minted". */
export async function listAdminCredentials() {
  const admin = await adminClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("api_credentials")
    .select("id, name, scopes, expires_at, revoked_at, last_used_at, created_at")
    .order("created_at", { ascending: false });
  if (error) return null;
  return data ?? [];
}

export async function listAdminVerifications(status = "pending", page = 1, query = "") {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  const term = adminSearchTerm(query);
  let matchedProfileIds: string[] | null = null;
  let matchedOrgIds: string[] | null = null;
  if (term) {
    const [peopleMatch, orgMatch] = await Promise.all([
      admin.from("profiles").select("id").or(`full_name.ilike.%${term}%,handle.ilike.%${term}%`).limit(80),
      admin.from("organisations").select("id").or(`name.ilike.%${term}%,slug.ilike.%${term}%`).limit(80),
    ]);
    matchedProfileIds = (peopleMatch.data ?? []).map((row) => row.id);
    matchedOrgIds = (orgMatch.data ?? []).map((row) => row.id);
    if (matchedProfileIds.length === 0 && matchedOrgIds.length === 0) {
      return { rows: [], total: 0 };
    }
  }
  // Pending requests are worked oldest-first so the longest-waiting never fall off the page.
  let q = admin
    .from("verification_requests")
    .select("id, kind, status, created_at, profile_id, organisation_id, reviewer_note", { count: "exact" })
    .eq("status", status)
    .order("created_at", { ascending: verificationQueueAscending(status) })
    .range(from, to);
  if (matchedProfileIds || matchedOrgIds) {
    const clauses: string[] = [];
    if (matchedProfileIds && matchedProfileIds.length > 0) {
      clauses.push(`profile_id.in.(${matchedProfileIds.join(",")})`);
    }
    if (matchedOrgIds && matchedOrgIds.length > 0) {
      clauses.push(`organisation_id.in.(${matchedOrgIds.join(",")})`);
    }
    q = q.or(clauses.join(","));
  }
  const { data, count } = await q;
  const rows = data ?? [];
  const profileIds = [...new Set(rows.map((row) => row.profile_id).filter(Boolean))];
  const orgIds = [...new Set(rows.map((row) => row.organisation_id).filter(Boolean))] as string[];
  const [people, orgs] = await Promise.all([
    profileIds.length > 0 ? admin.from("profiles").select("id, handle, full_name").in("id", profileIds) : Promise.resolve({ data: [] as { id: string; handle: string; full_name: string }[] }),
    orgIds.length > 0 ? admin.from("organisations").select("id, name, slug").in("id", orgIds) : Promise.resolve({ data: [] as { id: string; name: string; slug: string }[] }),
  ]);
  const byId = new Map((people.data ?? []).map((row) => [row.id, row]));
  const orgById = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  return {
    rows: rows.map((row) => ({
      ...row,
      person: row.profile_id ? byId.get(row.profile_id) ?? null : null,
      organisation: row.organisation_id ? orgById.get(row.organisation_id) ?? null : null,
    })),
    total: count ?? 0,
  };
}

export type AdminListingState = "all" | "open" | "closed" | "taken_down";

function applyListingStateFilter<T extends { is: (column: string, value: null) => T; not: (column: string, op: string, value: null) => T; eq: (column: string, value: boolean) => T }>(
  q: T,
  state: AdminListingState,
  hasHiddenColumn: boolean,
): T {
  if (state === "open") {
    q = q.is("closed_at", null);
    if (hasHiddenColumn) q = q.eq("admin_hidden", false);
    return q;
  }
  if (state === "closed") {
    q = q.not("closed_at", "is", null);
    if (hasHiddenColumn) q = q.eq("admin_hidden", false);
    return q;
  }
  if (state === "taken_down" && hasHiddenColumn) return q.eq("admin_hidden", true);
  return q;
}

export async function listAdminJobs(query = "", page = 1, state: AdminListingState = "all") {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  const term = adminSearchTerm(query);
  const run = (columns: string, withHidden: boolean) => {
    let q = admin.from("job_posts").select(columns, { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
    q = applyListingStateFilter(q, state, withHidden);
    if (term) q = q.or(`title.ilike.%${term}%,city.ilike.%${term}%`);
    return q;
  };
  const base = "id, title, city, employment_type, closed_at, created_at, organisation_id";
  // admin_hidden arrives with the listing takedown migration; until then every row reads as not taken down.
  const first = await run(`${base}, admin_hidden`, true);
  const result = first.error ? await run(base, false) : first;
  const { data, count } = result;
  const rows = ((data ?? []) as unknown as {
    id: string;
    title: string;
    city: string | null;
    employment_type: string;
    closed_at: string | null;
    created_at: string;
    organisation_id: string | null;
    admin_hidden?: boolean | null;
  }[]).map((row) => ({ ...row, admin_hidden: Boolean(row.admin_hidden) }));
  const orgIds = [...new Set(rows.map((row) => row.organisation_id).filter(Boolean))] as string[];
  const orgs = orgIds.length ? await admin.from("organisations").select("id, name, slug").in("id", orgIds) : { data: [] };
  const byId = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  return {
    rows: rows.map((row) => ({ ...row, organisation: row.organisation_id ? byId.get(row.organisation_id) ?? null : null })),
    total: count ?? 0,
  };
}

export async function listAdminGigs(query = "", page = 1, state: AdminListingState = "all") {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  const term = adminSearchTerm(query);
  const run = (columns: string, withHidden: boolean) => {
    let q = admin.from("gig_posts").select(columns, { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
    q = applyListingStateFilter(q, state, withHidden);
    if (term) q = q.or(`title.ilike.%${term}%,trade.ilike.%${term}%,site_name.ilike.%${term}%`);
    return q;
  };
  const base = "id, title, trade, site_name, closed_at, created_at, seats, organisation_id";
  const first = await run(`${base}, admin_hidden`, true);
  const result = first.error ? await run(base, false) : first;
  const { data, count } = result;
  const rows = ((data ?? []) as unknown as {
    id: string;
    title: string;
    trade: string | null;
    site_name: string | null;
    closed_at: string | null;
    created_at: string;
    seats: number | null;
    organisation_id: string | null;
    admin_hidden?: boolean | null;
  }[]).map((row) => ({ ...row, admin_hidden: Boolean(row.admin_hidden) }));
  const orgIds = [...new Set(rows.map((row) => row.organisation_id).filter(Boolean))] as string[];
  const orgs = orgIds.length ? await admin.from("organisations").select("id, name, slug").in("id", orgIds) : { data: [] };
  const byId = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  return {
    rows: rows.map((row) => ({ ...row, organisation: row.organisation_id ? byId.get(row.organisation_id) ?? null : null })),
    total: count ?? 0,
  };
}

export async function listAdminPosts(query = "", page = 1) {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  let q = admin
    .from("posts")
    .select("id, body, post_type, created_at, hidden_at, author_profile_id, author_organisation_id", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  const term = adminSearchTerm(query);
  if (term) q = q.ilike("body", `%${term}%`);
  const { data, count } = await q;
  const rows = data ?? [];
  const ids = [...new Set(rows.map((row) => row.author_profile_id).filter(Boolean))] as string[];
  const orgIds = [...new Set(rows.map((row) => row.author_organisation_id).filter(Boolean))] as string[];
  const [people, orgs] = await Promise.all([
    ids.length ? admin.from("profiles").select("id, handle, full_name").in("id", ids) : { data: [] },
    orgIds.length ? admin.from("organisations").select("id, name").in("id", orgIds) : { data: [] },
  ]);
  const byId = new Map((people.data ?? []).map((row) => [row.id, row]));
  const orgById = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  return {
    rows: rows.map((row) => ({
      ...row,
      author: row.author_profile_id ? byId.get(row.author_profile_id) ?? null : null,
      organisation: row.author_organisation_id ? orgById.get(row.author_organisation_id) ?? null : null,
    })),
    total: count ?? 0,
  };
}

export async function listAdminReports(page = 1, status: "open" | "all" = "open") {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  let q = admin
    .from("content_reports")
    .select("id, entity_kind, entity_id, reason, status, created_at, reporter_id", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (status === "open") q = q.eq("status", "open");
  const { data, count } = await q;
  const rows = data ?? [];
  const ids = [...new Set(rows.map((row) => row.reporter_id).filter(Boolean))] as string[];
  const people = ids.length ? await admin.from("profiles").select("id, handle, full_name").in("id", ids) : { data: [] };
  const byId = new Map((people.data ?? []).map((row) => [row.id, row]));
  const targets = await loadReportTargets(admin, rows);
  return {
    rows: rows.map((row) => ({
      ...row,
      reporter: row.reporter_id ? byId.get(row.reporter_id) ?? null : null,
      target: targets.get(`${row.entity_kind}:${row.entity_id}`) ?? null,
    })),
    total: count ?? 0,
  };
}

async function loadReportTargets(
  admin: NonNullable<Awaited<ReturnType<typeof adminClient>>>,
  rows: ReadonlyArray<{ entity_kind: string; entity_id: string }>,
) {
  const byKind = new Map<string, string[]>();
  for (const row of rows) {
    const list = byKind.get(row.entity_kind) ?? [];
    list.push(row.entity_id);
    byKind.set(row.entity_kind, list);
  }
  const loaded = new Map<string, ReportTargetRow>();
  const load = async (kind: string, table: string, columns: string) => {
    const ids = [...new Set(byKind.get(kind) ?? [])];
    if (!ids.length) return;
    const { data, error } = await admin.from(table).select(columns).in("id", ids);
    if (error || !data) return;
    for (const row of data as unknown as ReportTargetRow[]) {
      if (row?.id) loaded.set(`${kind}:${row.id}`, row);
    }
  };
  await Promise.all([
    load("post", "posts", "id, body, author_profile_id, hidden_at"),
    load("profile", "profiles", "id, full_name, handle, occupation_mode, admin_hidden"),
    load("organisation", "organisations", "id, name, slug, admin_hidden"),
    load("job", "job_posts", "id, title, admin_hidden"),
    load("gig", "gig_posts", "id, title, admin_hidden"),
    load("project", "network_projects", "id, name, slug"),
  ]);
  const out = new Map<string, ReturnType<typeof reportTarget>>();
  for (const row of rows) {
    const key = `${row.entity_kind}:${row.entity_id}`;
    out.set(key, reportTarget(row.entity_kind, loaded.get(key)));
  }
  return out;
}

export async function listAdminProjects(
  query = "",
  page = 1,
  verified: "all" | "yes" | "no" = "all",
  source: "all" | "live" | "demo" = "all",
) {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_PAGE_SIZE);
  let q = admin
    .from("network_projects")
    .select("id, slug, name, city, status, verified, created_at, cover_image_url, youtube_url, qc_notes, testimonial, value_label", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (verified === "yes") q = q.eq("verified", true);
  if (verified === "no") q = q.eq("verified", false);
  q = applyAdminSourceFilter(q, source);
  const term = adminSearchTerm(query);
  if (term) q = q.or(`name.ilike.%${term}%,slug.ilike.%${term}%,city.ilike.%${term}%`);
  const { data, count } = await q;
  return { rows: data ?? [], total: count ?? 0 };
}

export async function listAdminChoices() {
  const admin = await adminClient();
  if (!admin) return { organisations: [], people: [], projects: [] };
  const [organisations, people, projects] = await Promise.all([
    admin.from("organisations").select("id, name, slug").order("name").limit(400),
    admin.from("profiles").select("id, full_name, handle").order("full_name").limit(400),
    admin.from("network_projects").select("id, name, slug").order("name").limit(400),
  ]);
  return {
    organisations: organisations.data ?? [],
    people: people.data ?? [],
    projects: projects.data ?? [],
  };
}

export async function listAdminVendorContacts() {
  const admin = await adminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("conversations")
    .select("id, kind, title, organisation_id, created_at")
    .in("kind", ["enquiry", "organisation"])
    .order("created_at", { ascending: false })
    .limit(80);
  const rows = data ?? [];
  const ids = rows.map((row) => row.id);
  const orgIds = [...new Set(rows.map((row) => row.organisation_id).filter(Boolean))] as string[];
  const [members, messages, orgs, requests] = await Promise.all([
    ids.length
      ? admin.from("conversation_members").select("conversation_id, profile_id").in("conversation_id", ids)
      : Promise.resolve({ data: [] as { conversation_id: string; profile_id: string }[] }),
    // Only the request notes people send from a company, brand or service page
    // (sendEnquiry and submitVendorContact prefix them; the earlier "Vendor
    // request:" and "Contact:" notes included). The rest of the thread is
    // private between the member and the organisation.
    ids.length
      ? admin
          .from("messages")
          .select("conversation_id, body, created_at, sender_id")
          .in("conversation_id", ids)
          .or(ENQUIRY_MESSAGE_PREFIXES.map((prefix) => `body.like.${prefix}%`).join(","))
          .order("created_at", { ascending: false })
          .limit(400)
      : Promise.resolve({ data: [] as { conversation_id: string; body: string; created_at: string; sender_id: string }[] }),
    orgIds.length ? admin.from("organisations").select("id, name, slug").in("id", orgIds) : Promise.resolve({ data: [] as { id: string; name: string; slug: string }[] }),
    // Where each structured request stands. Fails (and is left out) until the enquiries migration is applied.
    ids.length
      ? admin
          .from("enquiries")
          .select("conversation_id, status, first_reply_at, created_at")
          .in("conversation_id", ids)
          .order("created_at", { ascending: false })
          .limit(400)
      : Promise.resolve({ data: [] as { conversation_id: string; status: string; first_reply_at: string | null; created_at: string }[], error: null }),
  ]);
  const profileIds = [...new Set((members.data ?? []).map((row) => row.profile_id))];
  const people = profileIds.length
    ? await admin.from("profiles").select("id, full_name, handle").in("id", profileIds)
    : { data: [] as { id: string; full_name: string; handle: string }[] };
  const personById = new Map((people.data ?? []).map((row) => [row.id, row]));
  const orgById = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  const latestByConvo = new Map<string, { body: string; created_at: string; sender_id: string }>();
  for (const message of messages.data ?? []) {
    if (!latestByConvo.has(message.conversation_id)) latestByConvo.set(message.conversation_id, message);
  }
  const membersByConvo = new Map<string, string[]>();
  for (const member of members.data ?? []) {
    const list = membersByConvo.get(member.conversation_id) ?? [];
    list.push(member.profile_id);
    membersByConvo.set(member.conversation_id, list);
  }
  // Null when the requests could not be read (or the table is not there yet): the page then leaves the column out.
  const requestsKnown = !requests.error;
  const requestByConvo = new Map<string, { status: EnquiryStatus; firstReplyAt: string | null; createdAt: string }>();
  for (const request of requests.data ?? []) {
    if (requestByConvo.has(request.conversation_id) || !isEnquiryStatus(request.status)) continue;
    requestByConvo.set(request.conversation_id, {
      status: request.status,
      firstReplyAt: request.first_reply_at,
      createdAt: request.created_at,
    });
  }
  return rows.map((row) => {
    const latest = latestByConvo.get(row.id) ?? null;
    const memberIds = membersByConvo.get(row.id) ?? [];
    return {
      ...row,
      organisation: row.organisation_id ? orgById.get(row.organisation_id) ?? null : null,
      // Operators see the request, never the number left for a call or WhatsApp.
      latestBody: latest?.body ? maskPhones(latest.body) : null,
      latestAt: latest?.created_at ?? row.created_at,
      sender: latest?.sender_id ? personById.get(latest.sender_id) ?? null : null,
      people: memberIds.map((id) => personById.get(id)).filter(Boolean),
      request: requestsKnown ? requestByConvo.get(row.id) ?? null : undefined,
    };
  });
}

export async function listAdminJobApplications() {
  const admin = await adminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("job_applications")
    .select("id, status, created_at, job_id, profile_id")
    .order("created_at", { ascending: false })
    .limit(80);
  const rows = data ?? [];
  const jobIds = [...new Set(rows.map((row) => row.job_id).filter(Boolean))] as string[];
  const profileIds = [...new Set(rows.map((row) => row.profile_id).filter(Boolean))] as string[];
  const [jobs, people] = await Promise.all([
    jobIds.length ? admin.from("job_posts").select("id, title, organisation_id").in("id", jobIds) : { data: [] },
    profileIds.length ? admin.from("profiles").select("id, full_name, handle").in("id", profileIds) : { data: [] },
  ]);
  const orgIds = [...new Set((jobs.data ?? []).map((row) => row.organisation_id).filter(Boolean))] as string[];
  const orgs = orgIds.length ? await admin.from("organisations").select("id, name").in("id", orgIds) : { data: [] };
  const jobById = new Map((jobs.data ?? []).map((row) => [row.id, row]));
  const personById = new Map((people.data ?? []).map((row) => [row.id, row]));
  const orgById = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  return rows.map((row) => {
    const job = jobById.get(row.job_id) ?? null;
    return {
      ...row,
      job,
      person: personById.get(row.profile_id) ?? null,
      organisation: job?.organisation_id ? orgById.get(job.organisation_id) ?? null : null,
    };
  });
}

export async function listAdminGigApplications() {
  const admin = await adminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("gig_applications")
    .select("id, status, created_at, gig_id, profile_id")
    .order("created_at", { ascending: false })
    .limit(80);
  const rows = data ?? [];
  const gigIds = [...new Set(rows.map((row) => row.gig_id).filter(Boolean))] as string[];
  const profileIds = [...new Set(rows.map((row) => row.profile_id).filter(Boolean))] as string[];
  const [gigs, people] = await Promise.all([
    gigIds.length ? admin.from("gig_posts").select("id, title, organisation_id").in("id", gigIds) : { data: [] },
    profileIds.length ? admin.from("profiles").select("id, full_name, handle").in("id", profileIds) : { data: [] },
  ]);
  const orgIds = [...new Set((gigs.data ?? []).map((row) => row.organisation_id).filter(Boolean))] as string[];
  const orgs = orgIds.length ? await admin.from("organisations").select("id, name").in("id", orgIds) : { data: [] };
  const gigById = new Map((gigs.data ?? []).map((row) => [row.id, row]));
  const personById = new Map((people.data ?? []).map((row) => [row.id, row]));
  const orgById = new Map((orgs.data ?? []).map((row) => [row.id, row]));
  return rows.map((row) => {
    const gig = gigById.get(row.gig_id) ?? null;
    return {
      ...row,
      gig,
      person: personById.get(row.profile_id) ?? null,
      organisation: gig?.organisation_id ? orgById.get(gig.organisation_id) ?? null : null,
    };
  });
}

export async function listAdminOperators() {
  const admin = await adminClient();
  if (!admin) return [];
  const { data } = await admin.from("platform_admins").select("profile_id, created_at, granted_by").order("created_at", { ascending: false });
  const ids = [...new Set((data ?? []).flatMap((row) => [row.profile_id, row.granted_by].filter(Boolean)))] as string[];
  const people = ids.length ? await admin.from("profiles").select("id, handle, full_name").in("id", ids) : { data: [] };
  const byId = new Map((people.data ?? []).map((row) => [row.id, row]));
  return (data ?? []).map((row) => ({
    ...row,
    person: byId.get(row.profile_id) ?? null,
    grantor: row.granted_by ? byId.get(row.granted_by) ?? null : null,
  }));
}

/**
 * Audit entity kinds whose record has a name, and where it is kept, so the log can show the name instead of an
 * id. The aliases are the older kind names auditEntityHref also accepts.
 */
const AUDIT_ENTITY_NAME_SOURCES: Readonly<Record<string, { table: string; column: string }>> = {
  profile: { table: "profiles", column: "full_name" },
  person: { table: "profiles", column: "full_name" },
  organisation: { table: "organisations", column: "name" },
  org: { table: "organisations", column: "name" },
  project: { table: "network_projects", column: "name" },
  network_project: { table: "network_projects", column: "name" },
  job: { table: "job_posts", column: "title" },
  gig: { table: "gig_posts", column: "title" },
  site_journal: { table: "site_journals", column: "title" },
  journal: { table: "site_journals", column: "title" },
};

/** Names of the audit rows' records, keyed `${entity_kind}:${entity_id}`. A record that is gone, or a failed read, has none. */
async function loadAuditEntityNames(
  admin: NonNullable<Awaited<ReturnType<typeof adminClient>>>,
  rows: ReadonlyArray<{ entity_kind: string | null; entity_id: string | null }>,
): Promise<Map<string, string>> {
  const idsByKind = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.entity_kind || !row.entity_id) continue;
    if (!Object.prototype.hasOwnProperty.call(AUDIT_ENTITY_NAME_SOURCES, row.entity_kind)) continue;
    const ids = idsByKind.get(row.entity_kind) ?? new Set<string>();
    ids.add(row.entity_id);
    idsByKind.set(row.entity_kind, ids);
  }
  const names = new Map<string, string>();
  await Promise.all(
    [...idsByKind].map(async ([kind, ids]) => {
      const { table, column } = AUDIT_ENTITY_NAME_SOURCES[kind];
      const { data, error } = await admin.from(table).select(`id, ${column}`).in("id", [...ids]);
      if (error || !data) return;
      for (const record of data as unknown as Record<string, unknown>[]) {
        const name = record[column];
        if (typeof record.id === "string" && typeof name === "string" && name.trim()) {
          names.set(`${kind}:${record.id}`, name.trim());
        }
      }
    }),
  );
  return names;
}

/**
 * Actions whose stored key does not read well as words. Any other action is humanised ("hide_profile" shows as
 * "Hide profile"). The audit page shows these labels and its search matches them, so what the Action column
 * says can be searched for.
 */
export const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> = {
  bootstrap_operator_by_id: "Became operator via bootstrap profile ID",
  bootstrap_operator_by_handle: "Became operator via bootstrap handle",
  grant_operator: "Grant operator access",
  revoke_operator: "Remove operator access",
  set_identity_verified: "Mark identity verified",
  set_employment_verified: "Mark employment verified",
  set_trade_verified: "Mark trade verified",
  clear_identity_verified: "Remove identity verified mark",
  clear_employment_verified: "Remove employment verified mark",
  clear_trade_verified: "Remove trade verified mark",
  verify_project: "Mark project verified",
  unverify_project: "Remove project verified mark",
  record_gst_verified: "Mark GST verified",
  record_kyc_verified: "Mark KYC verified",
  revoke_gst_verified: "Remove GST verified mark",
  revoke_kyc_verified: "Remove KYC verified mark",
  verification_approved: "Approve verification request",
  verification_declined: "Decline verification request",
  takedown_job: "Take down job",
  takedown_gig: "Take down gig",
  takedown_post: "Take down reported post",
  takedown_profile: "Take down reported profile",
  takedown_organisation: "Take down reported organisation",
  report_actioned: "Close report as actioned",
  report_dismissed: "Dismiss report",
  mint_api_credential: "Create API credential",
  save_forum_link: "Save forum mapping",
  create_person_refused_existing_number: "Add person refused: number already has an account",
  patch_site_journal: "Update site journal",
  patch_site_journal_entry: "Update site journal entry",
  publish_site_journal_with_ai: "Publish site journal with AI summary",
};

/**
 * Record kinds whose stored key reads wrong as words. Any other kind is humanised ("site_journal_entry" →
 * "Site journal entry"). Like the action labels, the audit search matches these.
 */
export const AUDIT_ENTITY_KIND_LABELS: Readonly<Record<string, string>> = {
  org: "Organisation",
  network_project: "Project",
  forum_entity_link: "Forum mapping",
  feature_flag: "Feature switch",
};

/** Lower-case letters and digits only, so a label and a search for it compare word for word. */
function auditSearchWords(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** The stored keys whose label holds the searched words: "take down" finds takedown_job and takedown_gig. */
function auditKeysLabelled(labels: Readonly<Record<string, string>>, search: string): string[] {
  const words = auditSearchWords(search);
  if (!words) return [];
  return Object.keys(labels).filter((key) => auditSearchWords(labels[key]).includes(words));
}

export async function listAdminAudit(page = 1, query = "") {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0 };
  const { from, to } = adminPageRange(page, ADMIN_AUDIT_PAGE_SIZE);
  let q = admin
    .from("audit_logs")
    .select("id, actor_id, action, entity_kind, entity_id, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  const search = adminSearchTerm(query);
  const term = search.replaceAll(" ", "_");
  if (term) {
    // The stored keys, and the keys whose label holds the words, since the page shows "Take down job" for takedown_job.
    const filters = [`action.ilike.%${term}%`, `entity_kind.ilike.%${term}%`];
    const actions = auditKeysLabelled(AUDIT_ACTION_LABELS, search);
    const kinds = auditKeysLabelled(AUDIT_ENTITY_KIND_LABELS, search);
    if (actions.length) filters.push(`action.in.(${actions.join(",")})`);
    if (kinds.length) filters.push(`entity_kind.in.(${kinds.join(",")})`);
    q = q.or(filters.join(","));
  }
  const { data, count } = await q;
  const rows = data ?? [];
  const ids = [...new Set(rows.map((row) => row.actor_id).filter(Boolean))] as string[];
  const [people, entityNames] = await Promise.all([
    ids.length ? admin.from("profiles").select("id, handle, full_name").in("id", ids) : null,
    loadAuditEntityNames(admin, rows),
  ]);
  const byId = new Map((people?.data ?? []).map((row) => [row.id, row]));
  return {
    rows: rows.map((row) => ({
      ...row,
      actor: row.actor_id ? byId.get(row.actor_id) ?? null : null,
      /** The record's name when it still has one; null shows the start of its id instead. */
      entity_name: row.entity_id ? entityNames.get(`${row.entity_kind}:${row.entity_id}`) ?? null : null,
    })),
    total: count ?? 0,
  };
}

/**
 * Named product events from the last 7 days. Counts are tallied from the
 * newest rows the API returns; `counted` and `total` let the page say plainly
 * when the window held more events than were tallied instead of undercounting
 * silently.
 */
export async function listAdminEvents() {
  const admin = await adminClient();
  if (!admin) return { rows: [], counted: 0, total: 0 };
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [{ data }, totalResult] = await Promise.all([
    admin
      .from("product_events")
      .select("name, created_at")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(2000),
    admin.from("product_events").select("name", { count: "exact", head: true }).gte("created_at", since),
  ]);
  const counts = new Map<string, number>();
  const events: { name: string }[] = data ?? [];
  for (const row of events) {
    counts.set(row.name, (counts.get(row.name) ?? 0) + 1);
  }
  return {
    rows: [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    counted: events.length,
    total: Math.max(totalResult.count ?? 0, events.length),
  };
}

function isJournalStatus(value: string | undefined): value is JournalStatus {
  return JOURNAL_STATUSES.some((status) => status === value);
}

/**
 * Site journals for review. Unlike the server action of the same purpose this
 * is a plain gated loader: it reports a failure instead of returning an empty
 * list, so the page can show an error rather than "No site journals".
 */
export async function loadAdminSiteJournals(
  filters: { status?: string; q?: string; page?: number } = {},
): Promise<{ rows: SiteJournalRow[]; total: number; error: boolean }> {
  const admin = await adminClient();
  if (!admin) return { rows: [], total: 0, error: true };
  const { from, to } = adminPageRange(filters.page ?? 1, ADMIN_PAGE_SIZE);
  let query = admin
    .from("site_journals")
    .select("*", { count: "exact" })
    .order("updated_at", { ascending: false })
    .range(from, to);
  // "to_publish" lists the rows stats.pendingSiteJournals counts: drafts and pending reviews.
  if (filters.status === "to_publish") query = query.in("status", ["draft", "pending_review"]);
  else if (isJournalStatus(filters.status)) query = query.eq("status", filters.status);
  const term = sanitizeJournalSearchTerm(filters.q ?? "");
  if (term) query = query.or(`title.ilike.%${term}%,city.ilike.%${term}%`);
  const { data, count, error } = await query;
  if (error) return { rows: [], total: 0, error: true };
  return { rows: (data ?? []) as SiteJournalRow[], total: count ?? 0, error: false };
}

export async function countAdminViews() {
  const admin = await adminClient();
  if (!admin) return { profileViews: 0, orgViews: 0, searchAppearances: 0 };
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [profileViews, orgViews, search] = await Promise.all([
    admin.from("profile_views").select("id", { count: "exact", head: true }).gte("created_at", since),
    admin.from("organisation_views").select("id", { count: "exact", head: true }).gte("created_at", since),
    admin.from("search_appearances").select("id", { count: "exact", head: true }).gte("created_at", since),
  ]);
  return {
    profileViews: profileViews.count ?? 0,
    orgViews: orgViews.count ?? 0,
    searchAppearances: search.count ?? 0,
  };
}
