import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ORGANISATION_GRANTED_COLUMNS,
  ORGANISATION_SAFE_COLUMNS,
  mapGig,
  mapJob,
  mapOrganisation,
  mapProject,
  mapPublicProfile,
} from "@/lib/data/mappers";
import { isUuidSyntax } from "@/lib/data/query";
import { completedCheck } from "@/lib/domain/demo";
import { createAnonSupabase } from "@/lib/supabase/anon";
import {
  genericCard,
  gigCard,
  jobCard,
  journalCard,
  organisationCard,
  personCard,
  projectCard,
  type OgCard,
  type OgOrganisation,
  type OgPersonVariant,
} from "@/lib/og/og-model";

/**
 * Card models for the link-preview images, read with the cookie-less anon
 * client: a preview is fetched by crawlers and cached by messaging apps, so it
 * may only ever contain what a signed-out visitor can read. Row level security
 * therefore decides what exists here; a record it hides, and any read that
 * fails, becomes the generic IDENTITI card.
 */

/**
 * Shared-cache lifetime, in seconds, of a finished image (see CACHE_CONTROL in
 * og-card.tsx). It is the only cache in front of a card and so the whole bound
 * on how long a hidden, unpublished or closed record can keep its old preview:
 * the model itself is read from the database on every image request.
 */
export const OG_REVALIDATE_SECONDS = 60;

class OgReadError extends Error {}

type Row = Record<string, unknown>;
type Read = { data: unknown; error: { message: string } | null };

/** The row, or null when there is none. A failed read throws so it is never mistaken for "missing". */
function rowOf(result: Read): Row | null {
  if (result.error) throw new OgReadError(result.error.message);
  return (result.data as Row | null) ?? null;
}

/**
 * The model of one record, read afresh for every image request and never kept
 * on the server. A server-side data cache (unstable_cache) was removed here on
 * purpose: on a dynamic route it answers the first request after expiry with
 * the stale entry, however old, and only refreshes in the background, and it
 * survives deployments, so a record hidden a week ago, or a model built by
 * older code, would still be drawn. The reads are one or two indexed lookups.
 * A failed read falls back to the generic card for this request only.
 */
async function freshCard(build: (supabase: SupabaseClient) => Promise<OgCard>): Promise<OgCard> {
  try {
    const supabase = createAnonSupabase();
    if (!supabase) throw new OgReadError("not configured");
    return await build(supabase);
  } catch {
    return genericCard();
  }
}

/** Route params are used as the page uses them; empty or oversized values are simply not found. */
function cleanKey(value: string, max: number): string | null {
  const key = typeof value === "string" ? value.trim() : "";
  return key && key.length <= max ? key : null;
}

export function personOgCard(handle: string, variant: OgPersonVariant = "profile"): Promise<OgCard> {
  const key = cleanKey(handle, 64);
  if (!key) return Promise.resolve(genericCard());
  return freshCard(async (supabase) => {
    const row = rowOf(await supabase.from("public_profiles").select("*").eq("handle", key).maybeSingle());
    return personCard(row ? mapPublicProfile(row as Parameters<typeof mapPublicProfile>[0]) : null, variant);
  });
}

type OrganisationRow = Parameters<typeof mapOrganisation>[0] & { gst_verified?: unknown; kyc_verified?: unknown };

/**
 * Organisation rows by one column, with the verification columns when the
 * deployment grants them to anon and the always-present columns otherwise
 * (in which case no verification chip is drawn).
 */
async function readOrganisation(supabase: SupabaseClient, column: "slug" | "id", value: string): Promise<OgOrganisation | null> {
  let last: Read = { data: null, error: { message: "unavailable" } };
  for (const columns of [ORGANISATION_GRANTED_COLUMNS, ORGANISATION_SAFE_COLUMNS]) {
    last = await supabase.from("organisations").select(columns as string as "*").eq(column, value).limit(1).maybeSingle();
    if (!last.error) break;
  }
  const row = rowOf(last) as OrganisationRow | null;
  if (!row) return null;
  return {
    ...mapOrganisation(row, null),
    gstVerified: completedCheck(row.id, row.gst_verified),
    kycVerified: completedCheck(row.id, row.kyc_verified),
  };
}

export function organisationOgCard(slug: string): Promise<OgCard> {
  const key = cleanKey(slug, 160);
  if (!key) return Promise.resolve(genericCard());
  return freshCard(async (supabase) => organisationCard(await readOrganisation(supabase, "slug", key)));
}

const PROJECT_COLUMNS =
  "id, slug, name, summary, project_type, status, city, locality, verified, client_organisation_id, main_contractor_id, cover_image_url";

export function projectOgCard(slugOrId: string): Promise<OgCard> {
  const key = cleanKey(slugOrId, 200);
  if (!key) return Promise.resolve(genericCard());
  return freshCard(async (supabase) => {
    type ProjectRow = Parameters<typeof mapProject>[0];
    let row = rowOf(await supabase.from("network_projects").select(PROJECT_COLUMNS).eq("slug", key).maybeSingle());
    // Older links carry the id; a non-UUID value is never sent to the uuid column.
    if (!row && isUuidSyntax(key)) {
      row = rowOf(await supabase.from("network_projects").select(PROJECT_COLUMNS).eq("id", key).maybeSingle());
    }
    return projectCard(row ? mapProject(row as ProjectRow) : null);
  });
}

/** The employer is decoration: when it cannot be read the opening still gets its card. */
async function employerOf(supabase: SupabaseClient, organisationId: string) {
  if (!isUuidSyntax(organisationId)) return null;
  try {
    return await readOrganisation(supabase, "id", organisationId);
  } catch {
    return null;
  }
}

export function jobOgCard(id: string): Promise<OgCard> {
  if (!isUuidSyntax(id)) return Promise.resolve(genericCard());
  return freshCard(async (supabase) => {
    const row = rowOf(await supabase.from("job_posts").select("*").eq("id", id).maybeSingle());
    if (!row) return genericCard();
    const job = mapJob(row as Parameters<typeof mapJob>[0]);
    return jobCard(job, await employerOf(supabase, job.organisationId));
  });
}

export function gigOgCard(id: string): Promise<OgCard> {
  if (!isUuidSyntax(id)) return Promise.resolve(genericCard());
  return freshCard(async (supabase) => {
    const row = rowOf(await supabase.from("gig_posts").select("*").eq("id", id).maybeSingle());
    if (!row) return genericCard();
    const gig = mapGig(row as Parameters<typeof mapGig>[0]);
    return gigCard(gig, await employerOf(supabase, gig.organisationId));
  });
}

const JOURNAL_COLUMNS = "id, slug, title, cover_media, project_type, city, region, status, visibility, moderation_status";

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

export function journalOgCard(slug: string): Promise<OgCard> {
  const key = cleanKey(slug, 200);
  if (!key) return Promise.resolve(genericCard());
  return freshCard(async (supabase) => {
    // A plain table read as anon: row level security returns published public
    // journals only, and journalCard re-checks the status before using a field.
    // The link-only lookup (journal_get_by_slug) is deliberately not used, so an
    // unlisted journal never gets a card with its details.
    const row = rowOf(await supabase.from("site_journals").select(JOURNAL_COLUMNS).eq("slug", key).maybeSingle());
    if (!row) return genericCard();
    return journalCard({
      id: String(row.id ?? ""),
      title: text(row.title) ?? "",
      coverMedia: text(row.cover_media),
      projectType: text(row.project_type),
      city: text(row.city),
      region: text(row.region),
      status: text(row.status),
      visibility: text(row.visibility),
      moderationStatus: text(row.moderation_status),
    });
  });
}
