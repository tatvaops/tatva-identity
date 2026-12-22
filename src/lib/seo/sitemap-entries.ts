import type { MetadataRoute } from "next";
import { inferPassportKind } from "@/lib/data/mappers";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { siteJournalPath } from "@/lib/domain/site-journal-routes";
import { journalIsIndexable, openingIsIndexable, recordIsIndexable } from "@/lib/seo/indexing";
import { absoluteUrl } from "@/lib/seo/site";

type SitemapEntry = MetadataRoute.Sitemap[number];

/** Rows per record type. PostgREST returns at most 1000 rows per request by default. */
export const SITEMAP_LIMIT_PER_TYPE = 1000;

/** Public directories and landing pages, listed whatever the database holds (see staticEntries). */
export const STATIC_PUBLIC_ROUTES = [
  "/",
  "/professionals",
  "/gig-workers",
  "/service-brands",
  "/product-brands",
  "/companies",
  "/projects",
  "/journals",
  "/jobs",
  "/gigs",
  "/careers",
  "/forums",
  "/services",
  "/skills",
] as const;

export type PersonRow = { id: string; handle: string | null; occupation_mode: string | null; updated_at?: string | null };
export type OrganisationRow = {
  id: string;
  slug: string | null;
  organisation_type: string | null;
  passport_kind?: string | null;
  updated_at?: string | null;
};
export type ProjectRow = { id: string; slug: string | null; verified: boolean | null; updated_at?: string | null };
export type JournalRow = {
  id: string;
  slug: string | null;
  status: string | null;
  visibility: string | null;
  moderation_status?: string | null;
  updated_at?: string | null;
};
export type OpeningRow = { id: string; closed_at: string | null; created_at?: string | null };

function lastModified(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function entry(origin: string, path: string, modified?: string | null): SitemapEntry {
  const date = lastModified(modified);
  return date ? { url: absoluteUrl(path, origin), lastModified: date } : { url: absoluteUrl(path, origin) };
}

function capped<T>(rows: readonly T[] | null | undefined): T[] {
  return (rows ?? []).slice(0, SITEMAP_LIMIT_PER_TYPE);
}

/** The static routes, less `skip`: routes that only redirect for now, since a sitemap must not list a redirect. */
export function staticEntries(origin: string, skip: readonly string[] = []): MetadataRoute.Sitemap {
  return STATIC_PUBLIC_ROUTES.filter((path) => !skip.includes(path)).map((path) => ({ url: absoluteUrl(path, origin) }));
}

export function personEntries(origin: string, rows: readonly PersonRow[] | null | undefined): MetadataRoute.Sitemap {
  return capped(rows)
    .filter((row) => recordIsIndexable(row.id) && row.handle)
    .map((row) => entry(origin, personPublicHref(encodeURIComponent(row.handle!), row.occupation_mode), row.updated_at));
}

export function organisationEntries(origin: string, rows: readonly OrganisationRow[] | null | undefined): MetadataRoute.Sitemap {
  return capped(rows)
    .filter((row) => recordIsIndexable(row.id) && row.slug)
    .map((row) =>
      entry(
        origin,
        brandPublicHref(inferPassportKind(row.organisation_type ?? "", row.passport_kind), encodeURIComponent(row.slug!)),
        row.updated_at,
      ),
    );
}

/** Verified projects only. Site journals are never listed as projects. */
export function projectEntries(origin: string, rows: readonly ProjectRow[] | null | undefined): MetadataRoute.Sitemap {
  return capped(rows)
    .filter((row) => row.verified === true && recordIsIndexable(row.id) && row.slug)
    .map((row) => entry(origin, `/projects/${encodeURIComponent(row.slug!)}`, row.updated_at));
}

export function journalEntries(origin: string, rows: readonly JournalRow[] | null | undefined): MetadataRoute.Sitemap {
  return capped(rows)
    .filter(
      (row) =>
        row.slug &&
        journalIsIndexable({ id: row.id, status: row.status, visibility: row.visibility, moderationStatus: row.moderation_status }),
    )
    .map((row) => entry(origin, siteJournalPath(row.slug!), row.updated_at));
}

export function openingEntries(
  origin: string,
  kind: "job" | "gig",
  rows: readonly OpeningRow[] | null | undefined,
): MetadataRoute.Sitemap {
  const base = kind === "job" ? "/jobs" : "/gigs";
  return capped(rows)
    .filter((row) => openingIsIndexable({ id: row.id, closedAt: row.closed_at }))
    .map((row) => entry(origin, `${base}/${encodeURIComponent(row.id)}`, row.created_at));
}

/** Drop repeated URLs, keeping the first occurrence. */
export function uniqueEntries(entries: MetadataRoute.Sitemap): MetadataRoute.Sitemap {
  const seen = new Set<string>();
  return entries.filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}
