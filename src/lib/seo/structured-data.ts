import type { EmploymentType, JobPost, Organisation, PublicProfile } from "@/lib/types/identity";
import { publicWebsiteHref } from "@/features/company/public-website";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { publicMediaUrl } from "@/lib/media/public-url";
import { openingIsIndexable, recordIsIndexable } from "@/lib/seo/indexing";
import { absoluteUrl, siteOrigin } from "@/lib/seo/site";

/**
 * schema.org builders. Each one emits only fields that exist on the record and
 * that any visitor may already see; nothing is inferred, estimated or filled in.
 * Demo records and closed openings produce null, so nothing is rendered.
 */

export type JsonLdValue = string | number | boolean | null | JsonLdValue[] | { [key: string]: JsonLdValue };
export type JsonLdObject = { [key: string]: JsonLdValue };

const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

/** JSON for a <script type="application/ld+json"> body that cannot close the tag or break out of it. */
export function serializeJsonLd(data: JsonLdObject): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .split(LINE_SEPARATOR)
    .join("\\u2028")
    .split(PARAGRAPH_SEPARATOR)
    .join("\\u2029");
}

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Copy only keys whose value is present. */
function compact(input: Record<string, JsonLdValue | undefined>): JsonLdObject {
  const out: JsonLdObject = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value) && value.length === 0) continue;
    out[key] = value;
  }
  return out;
}

const EMPLOYMENT_TYPES: Record<EmploymentType, string> = {
  permanent: "FULL_TIME",
  contract: "CONTRACTOR",
  part_time: "PART_TIME",
  temporary: "TEMPORARY",
  internship: "INTERN",
};

export type JsonLdOrganisation = Pick<
  Organisation,
  "id" | "slug" | "name" | "tagline" | "about" | "passportKind" | "logoPath" | "website"
>;

export function organizationJsonLd(org: JsonLdOrganisation, origin: string = siteOrigin()): JsonLdObject | null {
  if (!recordIsIndexable(org.id)) return null;
  // Same rule as the visible contact link: http(s) only, never a reserved placeholder host.
  const website = publicWebsiteHref(org.website);
  return compact({
    "@context": "https://schema.org",
    "@type": "Organization",
    name: org.name,
    url: absoluteUrl(brandPublicHref(org.passportKind, org.slug), origin),
    description: text(org.tagline) ?? text(org.about),
    logo: publicMediaUrl(org.logoPath),
    sameAs: website ? [website] : undefined,
  });
}

export function personJsonLd(
  profile: Pick<PublicProfile, "id" | "handle" | "fullName" | "headline" | "occupationMode">,
  origin: string = siteOrigin(),
): JsonLdObject | null {
  if (!recordIsIndexable(profile.id)) return null;
  return compact({
    "@context": "https://schema.org",
    "@type": "Person",
    name: profile.fullName,
    jobTitle: text(profile.headline),
    url: absoluteUrl(personPublicHref(profile.handle, profile.occupationMode), origin),
  });
}

/** Only for open, non-demo jobs with a known, non-demo employer. */
export function jobPostingJsonLd(
  job: Pick<JobPost, "id" | "title" | "description" | "city" | "employmentType" | "experienceLabel" | "skills" | "closedAt" | "createdAt">,
  organisation: JsonLdOrganisation | null,
  origin: string = siteOrigin(),
): JsonLdObject | null {
  if (!openingIsIndexable(job) || !organisation || !recordIsIndexable(organisation.id)) return null;
  const city = text(job.city);
  const posted = job.createdAt ? new Date(job.createdAt) : null;
  return compact({
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: text(job.description),
    datePosted: posted && !Number.isNaN(posted.getTime()) ? posted.toISOString().slice(0, 10) : null,
    employmentType: EMPLOYMENT_TYPES[job.employmentType] ?? null,
    url: absoluteUrl(`/jobs/${encodeURIComponent(job.id)}`, origin),
    hiringOrganization: compact({
      "@type": "Organization",
      name: organisation.name,
      sameAs: absoluteUrl(brandPublicHref(organisation.passportKind, organisation.slug), origin),
      logo: publicMediaUrl(organisation.logoPath),
    }),
    jobLocation: city
      ? { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: city } }
      : undefined,
    experienceRequirements: text(job.experienceLabel),
    skills: job.skills.filter((skill) => text(skill)).join(", ") || null,
  });
}
