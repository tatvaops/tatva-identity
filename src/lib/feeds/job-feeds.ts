import { inferPassportKind } from "@/lib/data/mappers";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { openingIsIndexable } from "@/lib/seo/indexing";
import { SITE_SHORT_NAME, absoluteUrl } from "@/lib/seo/site";
import type { GigPost, JobPost } from "@/lib/types/identity";
import { listingIsOpen } from "@/lib/poster/poster-text";
import { cdataElement, escapeHtml, escapeXml, rfc822, singleLine, textElement, tidyText } from "@/lib/feeds/xml";

/**
 * Job distribution feeds: pure builders for /feeds/jobs.xml (RSS 2.0),
 * /feeds/jobs.json (JSON Feed 1.1) and /feeds/indeed.xml (Indeed XML).
 *
 * Only what the public /jobs and /gigs pages show goes out, and nothing is
 * derived: a field is present only when the listing carries that data.
 * Hiring itself (shortlists, offers, payroll) belongs to Tatva Vertex; a feed
 * item only points back at the public listing page.
 */

/** Most items a feed carries. Newest first, so the cut drops the oldest. */
export const FEED_ITEM_LIMIT = 500;

export const FEED_PATHS = {
  rss: "/feeds/jobs.xml",
  json: "/feeds/jobs.json",
  indeed: "/feeds/indeed.xml",
} as const;

export const FEED_TITLE = `${SITE_SHORT_NAME} open jobs and gigs`;
export const FEED_DESCRIPTION =
  "Open jobs and gigs from construction, interiors and manufacturing organisations on IDENTITI. Each item links to the public listing.";

/** The organisation columns a feed needs; all are readable signed-out. */
export type FeedOrganisation = {
  id: string;
  slug: string | null;
  name: string | null;
  organisationType?: string | null;
  /** Stored organisations.passport_kind; wins over the kind inferred from the type, as on the site. */
  passportKind?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
};

export type FeedFact = { label: string; value: string };
export type FeedList = { heading: string; items: string[] };

export type FeedOpening = {
  kind: "job" | "gig";
  id: string;
  title: string;
  /** Canonical public listing URL. */
  url: string;
  publishedAt: Date;
  company: string;
  companyUrl: string | null;
  /** City as typed on the job. Gigs carry a site name instead, which is not a city. */
  city: string | null;
  /** Only when the job is in the organisation's own city, so its state and country are known. */
  state: string | null;
  country: string | null;
  /** The employer's own pay wording, never parsed or converted. */
  pay: string | null;
  employmentType: JobPost["employmentType"] | null;
  description: string | null;
  facts: FeedFact[];
  lists: FeedList[];
  tags: string[];
};

const EMPLOYMENT_LABEL: Record<string, string> = {
  permanent: "Permanent",
  contract: "Contract",
  part_time: "Part time",
  temporary: "Temporary",
  internship: "Internship",
};

/**
 * Indeed's XML feed reference documents <jobtype> only as "fulltime" or
 * "parttime". Part time is the one stored type that maps onto that exactly.
 * "Permanent" says nothing about hours, so it is not relabelled as full time,
 * and the other types have no documented value: for those the element is left
 * out. The employment type is still stated in every job's description.
 */
const INDEED_JOB_TYPE: Record<string, string> = {
  part_time: "parttime",
};

/**
 * Demonstration (seed) records never leave the site. isDemoRecordId covers the
 * first seed's id shape; later seeds (for example a2100000-0000-4000-8000-…)
 * only share the "-0000-4000-8000-" group that DEMO_RECORD_ID_LIKE in
 * src/lib/domain/demo.ts documents as common to every labelled seed id, so
 * both are checked. Live ids are random v4 UUIDs and practically never match.
 */
export function isSyndicationDemoId(id: string | null | undefined): boolean {
  if (!id) return false;
  return isDemoRecordId(id) || id.toLowerCase().includes("-0000-4000-8000-");
}

function cleanList(values: readonly string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values ?? []) {
    const value = singleLine(raw);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fact(label: string, value: string | number | null | undefined): FeedFact[] {
  const text = singleLine(value === null || value === undefined ? "" : String(value));
  return text ? [{ label, value: text }] : [];
}

/** ISO 3166 alpha-2 when the stored country is one we can state with certainty. */
export function countryCode(value: string | null | undefined): string | null {
  const text = singleLine(value);
  if (!text) return null;
  if (/^(india|bharat|in|ind)$/i.test(text)) return "IN";
  return /^[A-Za-z]{2}$/.test(text) ? text.toUpperCase() : null;
}

function sameCity(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = singleLine(a).toLowerCase();
  return left !== "" && left === singleLine(b).toLowerCase();
}

type Company = { name: string; url: string | null; organisation: FeedOrganisation };

/** The listed, non-demonstration organisation behind an opening, or null when it must not be syndicated. */
function companyFor(
  organisationId: string,
  organisations: ReadonlyMap<string, FeedOrganisation>,
  origin: string,
): Company | null {
  if (isSyndicationDemoId(organisationId)) return null;
  const organisation = organisations.get(organisationId);
  if (!organisation) return null;
  const name = singleLine(organisation.name);
  if (!name) return null;
  const slug = singleLine(organisation.slug);
  const url = slug
    ? absoluteUrl(
        brandPublicHref(inferPassportKind(organisation.organisationType ?? "", organisation.passportKind), encodeURIComponent(slug)),
        origin,
      )
    : null;
  return { name, url, organisation };
}

/**
 * Turn loader rows into feed items. An opening is dropped when it is closed,
 * a demonstration record, untitled, undated, or its organisation is not in
 * `organisations` (the caller passes only organisations an anonymous visitor
 * can read, so a hidden or unlisted organisation removes its openings).
 */
export function buildFeedOpenings(input: {
  jobs: readonly JobPost[];
  gigs: readonly GigPost[];
  organisations: readonly FeedOrganisation[];
  origin: string;
  limit?: number;
}): FeedOpening[] {
  const { origin } = input;
  const organisations = new Map(input.organisations.map((org) => [org.id, org]));
  const seen = new Set<string>();
  const items: FeedOpening[] = [];

  for (const job of input.jobs) {
    const key = `job:${job.id}`;
    if (seen.has(key) || !openingIsIndexable(job) || isSyndicationDemoId(job.id)) continue;
    const title = singleLine(job.title);
    const publishedAt = parseDate(job.createdAt);
    const company = companyFor(job.organisationId, organisations, origin);
    if (!title || !publishedAt || !company) continue;
    seen.add(key);
    const city = singleLine(job.city) || null;
    const local = sameCity(city, company.organisation.city);
    const skills = cleanList(job.skills);
    const employmentType = job.employmentType in EMPLOYMENT_LABEL ? job.employmentType : null;
    items.push({
      kind: "job",
      id: job.id,
      title,
      url: absoluteUrl(`/jobs/${encodeURIComponent(job.id)}`, origin),
      publishedAt,
      company: company.name,
      companyUrl: company.url,
      city,
      state: local ? singleLine(company.organisation.state) || null : null,
      country: local ? countryCode(company.organisation.country) : null,
      pay: singleLine(job.salaryLabel) || null,
      employmentType,
      description: tidyText(job.description) || null,
      facts: [
        ...fact("Organisation", company.name),
        ...fact("Location", city),
        ...fact("Employment type", employmentType ? EMPLOYMENT_LABEL[employmentType] : null),
        ...fact("Experience", job.experienceLabel),
        ...fact("Pay", job.salaryLabel),
      ],
      lists: [
        { heading: "Responsibilities", items: cleanList(job.responsibilities) },
        { heading: "Requirements", items: cleanList(job.requirements) },
        { heading: "Skills", items: skills },
      ].filter((list) => list.items.length > 0),
      tags: ["Job", ...skills],
    });
  }

  for (const gig of input.gigs) {
    const key = `gig:${gig.id}`;
    if (seen.has(key) || !openingIsIndexable(gig) || isSyndicationDemoId(gig.id)) continue;
    // A gig with no seats left cannot be applied to (applyToGig refuses it), so it is not advertised as open.
    if (!listingIsOpen(gig)) continue;
    const title = singleLine(gig.title);
    const publishedAt = parseDate(gig.createdAt);
    const company = companyFor(gig.organisationId, organisations, origin);
    if (!title || !publishedAt || !company) continue;
    seen.add(key);
    const trade = singleLine(gig.trade);
    const seats = typeof gig.seats === "number" && Number.isFinite(gig.seats) && gig.seats > 0 ? gig.seats : null;
    items.push({
      kind: "gig",
      id: gig.id,
      title,
      url: absoluteUrl(`/gigs/${encodeURIComponent(gig.id)}`, origin),
      publishedAt,
      company: company.name,
      companyUrl: company.url,
      city: null,
      state: null,
      country: null,
      pay: singleLine(gig.payLabel) || null,
      employmentType: null,
      description: tidyText(gig.description) || null,
      facts: [
        ...fact("Organisation", company.name),
        ...fact("Trade", trade),
        ...fact("Site", gig.siteName),
        ...fact("Starts", gig.startLabel),
        ...fact("Shift", gig.shiftLabel),
        ...fact("Duration", gig.duration?.replaceAll("_", " ")),
        ...fact("Seats", seats),
        ...fact("Pay", gig.payLabel),
      ],
      lists: [],
      tags: cleanList(["Gig", trade]),
    });
  }

  items.sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const limit = Math.max(0, Math.min(input.limit ?? FEED_ITEM_LIMIT, FEED_ITEM_LIMIT));
  return items.slice(0, limit);
}

/** Plain-text body: the listing's own description, then its facts and lists. */
export function descriptionText(item: FeedOpening): string {
  const blocks: string[] = [];
  if (item.description) blocks.push(item.description);
  if (item.facts.length > 0) blocks.push(item.facts.map((entry) => `${entry.label}: ${entry.value}`).join("\n"));
  for (const list of item.lists) {
    blocks.push([`${list.heading}:`, ...list.items.map((entry) => `- ${entry}`)].join("\n"));
  }
  return blocks.join("\n\n");
}

/**
 * HTML body for readers that render item content (RSS readers, Indeed). Every
 * piece of listing text is entity-escaped first, so markup typed into a
 * listing shows up as text and never as markup.
 */
export function descriptionHtml(item: FeedOpening): string {
  const parts: string[] = [];
  if (item.description) {
    for (const paragraph of item.description.split(/\n{2,}/)) {
      parts.push(`<p>${escapeHtml(paragraph).replace(/\n/g, "<br/>")}</p>`);
    }
  }
  if (item.facts.length > 0) {
    parts.push(
      `<ul>${item.facts.map((entry) => `<li><strong>${escapeHtml(entry.label)}:</strong> ${escapeHtml(entry.value)}</li>`).join("")}</ul>`,
    );
  }
  for (const list of item.lists) {
    parts.push(
      `<p><strong>${escapeHtml(list.heading)}</strong></p><ul>${list.items.map((entry) => `<li>${escapeHtml(entry)}</li>`).join("")}</ul>`,
    );
  }
  return parts.join("");
}

function newest(items: readonly FeedOpening[]): Date | null {
  let latest: Date | null = null;
  for (const item of items) if (!latest || item.publishedAt > latest) latest = item.publishedAt;
  return latest;
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';

/** RSS 2.0 with an atom:link rel="self". Valid with no items. */
export function buildRssFeed(items: readonly FeedOpening[], origin: string): string {
  const latest = newest(items);
  const lines = [
    XML_DECLARATION,
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    "<channel>",
    textElement("title", FEED_TITLE),
    textElement("link", absoluteUrl("/jobs", origin)),
    textElement("description", FEED_DESCRIPTION),
    textElement("language", "en-in"),
    `<atom:link href="${escapeXml(absoluteUrl(FEED_PATHS.rss, origin))}" rel="self" type="application/rss+xml"/>`,
    ...(latest ? [textElement("lastBuildDate", rfc822(latest))] : []),
    textElement("ttl", "10"),
  ];
  for (const item of items) {
    lines.push(
      "<item>",
      textElement("title", item.title),
      textElement("link", item.url),
      `<guid isPermaLink="true">${escapeXml(item.url)}</guid>`,
      textElement("pubDate", rfc822(item.publishedAt)),
      textElement("dc:creator", item.company),
      ...item.tags.map((tag) => textElement("category", tag)),
      cdataElement("description", descriptionHtml(item)),
      "</item>",
    );
  }
  lines.push("</channel>", "</rss>");
  return `${lines.join("\n")}\n`;
}

/** Indeed XML job feed. Optional elements appear only when the listing has the data. */
export function buildIndeedFeed(items: readonly FeedOpening[], origin: string): string {
  const lines = [
    XML_DECLARATION,
    "<source>",
    textElement("publisher", SITE_SHORT_NAME),
    textElement("publisherurl", absoluteUrl("/", origin)),
  ];
  for (const item of items) {
    const jobType = item.employmentType ? INDEED_JOB_TYPE[item.employmentType] : null;
    lines.push(
      "<job>",
      cdataElement("title", item.title),
      cdataElement("date", rfc822(item.publishedAt)),
      cdataElement("referencenumber", `${item.kind}-${item.id}`),
      cdataElement("url", item.url),
      cdataElement("company", item.company),
      ...(item.city ? [cdataElement("city", item.city)] : []),
      ...(item.state ? [cdataElement("state", item.state)] : []),
      ...(item.country ? [cdataElement("country", item.country)] : []),
      cdataElement("description", descriptionHtml(item)),
      ...(item.pay ? [cdataElement("salary", item.pay)] : []),
      ...(jobType ? [cdataElement("jobtype", jobType)] : []),
      "</job>",
    );
  }
  lines.push("</source>");
  return `${lines.join("\n")}\n`;
}

export type JsonFeedItem = {
  id: string;
  url: string;
  title: string;
  content_text: string;
  date_published: string;
  authors: { name: string; url?: string }[];
  tags: string[];
  _identiti: {
    kind: "job" | "gig";
    organisation: string;
    city?: string;
    state?: string;
    country?: string;
    pay?: string;
    employment_type?: string;
  };
};

export type JsonFeed = {
  version: "https://jsonfeed.org/version/1.1";
  title: string;
  home_page_url: string;
  feed_url: string;
  description: string;
  language: string;
  items: JsonFeedItem[];
};

/** JSON Feed 1.1. Listing fields with no JSON Feed equivalent sit under the `_identiti` extension. */
export function buildJsonFeed(items: readonly FeedOpening[], origin: string): JsonFeed {
  return {
    version: "https://jsonfeed.org/version/1.1",
    title: FEED_TITLE,
    home_page_url: absoluteUrl("/jobs", origin),
    feed_url: absoluteUrl(FEED_PATHS.json, origin),
    description: FEED_DESCRIPTION,
    language: "en-IN",
    items: items.map((item) => ({
      id: item.url,
      url: item.url,
      title: item.title,
      content_text: descriptionText(item),
      date_published: item.publishedAt.toISOString(),
      authors: [item.companyUrl ? { name: item.company, url: item.companyUrl } : { name: item.company }],
      tags: item.tags,
      _identiti: {
        kind: item.kind,
        organisation: item.company,
        ...(item.city ? { city: item.city } : {}),
        ...(item.state ? { state: item.state } : {}),
        ...(item.country ? { country: item.country } : {}),
        ...(item.pay ? { pay: item.pay } : {}),
        ...(item.employmentType ? { employment_type: item.employmentType } : {}),
      },
    })),
  };
}

/**
 * JSON for a response body. "<", ">" and "&" are written as \u escapes so the
 * document stays inert if something ever inlines it into HTML, and U+2028 /
 * U+2029 so it is also valid JavaScript.
 */
export function serializeJsonFeed(feed: JsonFeed): string {
  return JSON.stringify(feed, null, 1)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
