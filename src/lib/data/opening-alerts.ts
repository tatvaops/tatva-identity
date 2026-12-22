import { cache } from "react";
import { getOrganisationsByIds, OPEN_GIG_SEATS_FILTER, viewerBlockedIds } from "@/lib/data/network";
import { loadViewerOpening } from "@/lib/data/opening-context";
import { mapGig, mapJob } from "@/lib/data/mappers";
import { getAuthContext } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import {
  alertDraftFromMember,
  alertMatchesListing,
  checkAlertKeyword,
  checkAlertPlace,
  MAX_OPENING_ALERTS,
  OPENING_ALERT_KINDS,
  OPENING_ALERTS_FEATURE,
  OPENING_ALERTS_TABLE,
  type OpeningAlert,
  type OpeningAlertDraft,
  type OpeningAlertKind,
} from "@/lib/domain/opening-alerts";
import { isFeatureEnabled } from "@/lib/features/flags";
import { tableReady } from "@/lib/features/table-ready";
import { createServerSupabase } from "@/lib/supabase/server";
import type { EmploymentType, GigPost, JobPost, Organisation } from "@/lib/types/identity";

/**
 * Job and gig alerts: reads for /jobs/alerts, the boards and closed listings.
 * Everything goes through the member's own Supabase client, so row level
 * security keeps each member to their own alerts and deliveries, and hidden
 * listings never come back.
 *
 * Nothing shows until the operator switch is on AND the table exists
 * (supabase/migrations/20261223090000_opening_alerts.sql). Until then every
 * loader returns null and the pages look exactly as before.
 */

/** Switch on and table there. Memoised per request; fails closed. */
export const openingAlertsReady = cache(async function openingAlertsReady(): Promise<boolean> {
  try {
    if (!(await isFeatureEnabled(OPENING_ALERTS_FEATURE))) return false;
    return await tableReady(OPENING_ALERTS_TABLE);
  } catch {
    return false;
  }
});

const ALERT_COLUMNS = "id, kind, keyword, keyword_stems, place, place_norm, employment_type, paused, created_at";

type AlertRow = {
  id: string;
  kind: string;
  keyword: string | null;
  keyword_stems: string[] | null;
  place: string | null;
  place_norm: string | null;
  employment_type: string | null;
  paused: boolean | null;
  created_at: string;
};

function mapAlert(row: AlertRow): OpeningAlert {
  const kind = (OPENING_ALERT_KINDS as readonly string[]).includes(row.kind) ? (row.kind as OpeningAlertKind) : "any";
  return {
    id: row.id,
    kind,
    keyword: row.keyword,
    keywordStems: row.keyword_stems ?? [],
    place: row.place,
    placeNorm: row.place_norm,
    employmentType: (row.employment_type as EmploymentType | null) ?? null,
    paused: Boolean(row.paused),
    createdAt: row.created_at,
  };
}

/** A member's alerts. `error` is true when they could not be read: never shown as "no alerts". */
export type MyOpeningAlerts = { alerts: OpeningAlert[]; error: boolean };

/** The signed-in member's alerts, oldest first. Null when alerts are off or nobody is signed in. */
export const getMyOpeningAlerts = cache(async function getMyOpeningAlerts(): Promise<MyOpeningAlerts | null> {
  if (!(await openingAlertsReady())) return null;
  const session = await getAuthContext();
  if (!session.userId) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return { alerts: [], error: true };
  const { data, error } = await supabase
    .from("opening_alerts")
    .select(ALERT_COLUMNS)
    .eq("profile_id", session.userId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(MAX_OPENING_ALERTS);
  if (error) return { alerts: [], error: true };
  return { alerts: ((data ?? []) as AlertRow[]).map(mapAlert), error: false };
});

/* --------------------------------------------------------------- matches */

const JOB_COLUMNS =
  "id, organisation_id, recruiter_profile_id, title, city, locality, employment_type, experience_label, salary_label, skills, easy_apply, closed_at, created_at";
const GIG_COLUMNS =
  "id, organisation_id, title, site_name, project_id, trade, shift_label, pay_label, distance_km, start_label, seats, duration, closed_at, created_at";

type JobRowWithLocality = Parameters<typeof mapJob>[0] & { locality: string | null };

/** One opening an alert found, ready for a JobRow or GigRow. */
export type AlertListingItem =
  | { kind: "job"; job: JobPost; locality: string | null; organisation: Organisation | null }
  | { kind: "gig"; gig: GigPost; organisation: Organisation | null };

export type AlertMatch = {
  listing: AlertListingItem;
  alertId: string | null;
  /** True when the opening reached the member's notifications; false when it waited past the daily cap. */
  notified: boolean;
  matchedAt: string;
  /** Closed, or a gig with every seat filled. */
  closed: boolean;
};

export type RecentAlertMatches = { matches: AlertMatch[]; error: boolean };

type DeliveryRow = { listing_kind: string; listing_id: string; alert_id: string | null; notified: boolean; created_at: string };

async function readJobs(ids: string[]): Promise<{ rows: JobRowWithLocality[]; error: boolean }> {
  if (ids.length === 0) return { rows: [], error: false };
  const supabase = await createServerSupabase();
  if (!supabase) return { rows: [], error: true };
  const { data, error } = await supabase.from("job_posts").select(JOB_COLUMNS).in("id", ids);
  return { rows: (data ?? []) as JobRowWithLocality[], error: Boolean(error) };
}

async function readGigs(ids: string[]): Promise<{ rows: Parameters<typeof mapGig>[0][]; error: boolean }> {
  if (ids.length === 0) return { rows: [], error: false };
  const supabase = await createServerSupabase();
  if (!supabase) return { rows: [], error: true };
  const { data, error } = await supabase.from("gig_posts").select(GIG_COLUMNS).in("id", ids);
  return { rows: (data ?? []) as Parameters<typeof mapGig>[0][], error: Boolean(error) };
}

function gigIsFull(gig: GigPost): boolean {
  return gig.seats !== null && gig.seats <= 0;
}

/**
 * The member's newest alert matches (20 at most), newest first, including the
 * ones that waited past the daily cap. Listings the member can no longer read
 * (taken down, deleted) are left out; closed ones are kept and marked.
 */
export const listRecentAlertMatches = cache(async function listRecentAlertMatches(
  limit = 20,
): Promise<RecentAlertMatches | null> {
  if (!(await openingAlertsReady())) return null;
  const session = await getAuthContext();
  if (!session.userId) return null;
  const supabase = await createServerSupabase();
  if (!supabase) return { matches: [], error: true };
  const { data, error } = await supabase
    .from("opening_alert_deliveries")
    .select("listing_kind, listing_id, alert_id, notified, created_at")
    .eq("profile_id", session.userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return { matches: [], error: true };
  const rows = (data ?? []) as DeliveryRow[];
  const jobIds = rows.filter((row) => row.listing_kind === "job").map((row) => row.listing_id);
  const gigIds = rows.filter((row) => row.listing_kind === "gig").map((row) => row.listing_id);
  const [jobs, gigs, blocked] = await Promise.all([readJobs(jobIds), readGigs(gigIds), viewerBlockedIds()]);
  if (jobs.error || gigs.error) return { matches: [], error: true };
  const blockedIds = new Set(blocked);
  const jobById = new Map(jobs.rows.map((row) => [row.id, row]));
  const gigById = new Map(gigs.rows.map((row) => [row.id, row]));
  const organisations = await getOrganisationsByIds([
    ...new Set([...jobs.rows.map((row) => row.organisation_id), ...gigs.rows.map((row) => row.organisation_id)]),
  ]);
  const orgById = new Map(organisations.map((org) => [org.id, org]));

  const matches: AlertMatch[] = [];
  for (const row of rows) {
    if (row.listing_kind === "job") {
      const found = jobById.get(row.listing_id);
      if (!found || (found.recruiter_profile_id && blockedIds.has(found.recruiter_profile_id))) continue;
      const job = mapJob(found);
      matches.push({
        listing: { kind: "job", job, locality: found.locality, organisation: orgById.get(job.organisationId) ?? null },
        alertId: row.alert_id,
        notified: row.notified,
        matchedAt: row.created_at,
        closed: Boolean(job.closedAt),
      });
    } else {
      const found = gigById.get(row.listing_id);
      if (!found) continue;
      const gig = mapGig(found);
      matches.push({
        listing: { kind: "gig", gig, organisation: orgById.get(gig.organisationId) ?? null },
        alertId: row.alert_id,
        notified: row.notified,
        matchedAt: row.created_at,
        closed: Boolean(gig.closedAt) || gigIsFull(gig),
      });
    }
  }
  return { matches, error: false };
});

/** When each alert last matched an opening, by alert id. Missing means "no match yet". */
export async function lastAlertMatches(alertIds: string[]): Promise<{ byAlert: Map<string, string>; error: boolean }> {
  const byAlert = new Map<string, string>();
  if (alertIds.length === 0) return { byAlert, error: false };
  const supabase = await createServerSupabase();
  if (!supabase) return { byAlert, error: true };
  const reads = await Promise.all(
    alertIds.map((id) =>
      supabase
        .from("opening_alert_deliveries")
        .select("created_at")
        .eq("alert_id", id)
        .order("created_at", { ascending: false })
        .limit(1),
    ),
  );
  let error = false;
  reads.forEach((read, index) => {
    if (read.error) error = true;
    const at = (read.data as { created_at: string }[] | null)?.[0]?.created_at;
    if (at) byAlert.set(alertIds[index], at);
  });
  return { byAlert, error };
}

/** Most open listings scanned for "Open now" on /jobs/alerts, per kind. */
const OPEN_NOW_SCAN = 60;
/** Open listings shown under one alert. */
export const OPEN_NOW_LIMIT = 3;

/**
 * Open listings each alert would cover today, from the newest open jobs and
 * gigs (demo listings and blocked posters left out). Null when the read failed.
 */
export async function openNowForAlerts(
  alerts: OpeningAlert[],
): Promise<Map<string, AlertListingItem[]> | null> {
  const result = new Map<string, AlertListingItem[]>();
  if (alerts.length === 0) return result;
  const wantsJobs = alerts.some((alert) => alert.kind !== "gig");
  const wantsGigs = alerts.some((alert) => alert.kind !== "job");
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const [jobs, gigs, blocked] = await Promise.all([
    wantsJobs
      ? supabase
          .from("job_posts")
          .select(JOB_COLUMNS)
          .is("closed_at", null)
          .order("created_at", { ascending: false })
          .limit(OPEN_NOW_SCAN)
      : Promise.resolve({ data: [], error: null }),
    wantsGigs
      ? supabase
          .from("gig_posts")
          .select(GIG_COLUMNS)
          .is("closed_at", null)
          .or(OPEN_GIG_SEATS_FILTER)
          .order("created_at", { ascending: false })
          .limit(OPEN_NOW_SCAN)
      : Promise.resolve({ data: [], error: null }),
    viewerBlockedIds(),
  ]);
  if (jobs.error || gigs.error) return null;
  const blockedIds = new Set(blocked);
  const jobRows = ((jobs.data ?? []) as JobRowWithLocality[]).filter(
    (row) =>
      !isDemoRecordId(row.id) &&
      !isDemoRecordId(row.organisation_id) &&
      !(row.recruiter_profile_id && blockedIds.has(row.recruiter_profile_id)),
  );
  const gigRows = ((gigs.data ?? []) as Parameters<typeof mapGig>[0][]).filter(
    (row) => !isDemoRecordId(row.id) && !isDemoRecordId(row.organisation_id),
  );

  const picked = new Map<string, { jobs: JobRowWithLocality[]; gigs: Parameters<typeof mapGig>[0][] }>();
  for (const alert of alerts) {
    const jobsFor = jobRows.filter((row) =>
      alertMatchesListing(alert, {
        kind: "job",
        title: row.title,
        skills: row.skills ?? [],
        city: row.city,
        locality: row.locality,
        employmentType: row.employment_type,
      }),
    );
    const gigsFor = gigRows.filter((row) =>
      alertMatchesListing(alert, { kind: "gig", title: row.title, trade: row.trade, siteName: row.site_name }),
    );
    picked.set(alert.id, { jobs: jobsFor, gigs: gigsFor });
  }
  const orgIds = new Set<string>();
  for (const { jobs: jobsFor, gigs: gigsFor } of picked.values()) {
    [...jobsFor, ...gigsFor]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, OPEN_NOW_LIMIT)
      .forEach((row) => orgIds.add(row.organisation_id));
  }
  const organisations = await getOrganisationsByIds([...orgIds]);
  const orgById = new Map(organisations.map((org) => [org.id, org]));
  const createdAt = (item: AlertListingItem) => (item.kind === "job" ? item.job.createdAt : item.gig.createdAt);
  for (const [alertId, { jobs: jobsFor, gigs: gigsFor }] of picked) {
    const items: AlertListingItem[] = [
      ...jobsFor.map((row): AlertListingItem => {
        const job = mapJob(row);
        return { kind: "job", job, locality: row.locality, organisation: orgById.get(job.organisationId) ?? null };
      }),
      ...gigsFor.map((row): AlertListingItem => {
        const gig = mapGig(row);
        return { kind: "gig", gig, organisation: orgById.get(gig.organisationId) ?? null };
      }),
    ];
    items.sort((a, b) => createdAt(b).localeCompare(createdAt(a)));
    result.set(alertId, items.slice(0, OPEN_NOW_LIMIT));
  }
  return result;
}

/* ---------------------------------------------------------- suggestions */

/** Words and places from the member's passport, offered as one-tap chips in the alert form. */
export type AlertSuggestions = { work: string[]; places: string[] };

const MAX_WORK_CHIPS = 6;
const MAX_PLACE_CHIPS = 4;

/** Trades first, then skills, each a valid alert keyword; city and the places they want. */
export async function loadAlertSuggestions(): Promise<AlertSuggestions> {
  const viewer = await loadViewerOpening();
  const work = [...viewer.trades, ...viewer.skills]
    .filter((value) => {
      const checked = checkAlertKeyword(value);
      return checked.ok && checked.value.stems.length > 0 && checked.value.stems.length <= 2;
    })
    .slice(0, MAX_WORK_CHIPS);
  const places = viewer.places.filter((value) => checkAlertPlace(value).ok).slice(0, MAX_PLACE_CHIPS);
  return { work, places };
}

/** The alert the member's own passport suggests for this board: their trade in their city. */
export async function memberAlertDraft(kind: OpeningAlertKind): Promise<OpeningAlertDraft | null> {
  const viewer = await loadViewerOpening();
  if (!viewer.hasProfile) return null;
  return alertDraftFromMember({ trades: viewer.trades, skills: viewer.skills, city: viewer.city }, kind);
}
