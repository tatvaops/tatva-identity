import { completedCheck, isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { openingFactValue } from "@/lib/domain/opening-facts";
import { employmentTypeLabel, gigDurationLabel } from "@/lib/domain/posting-ui-readiness";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { applyProfilePrivacy, publicViewer } from "@/lib/domain/visibility";
import type { GigPost, JobPost, Organisation, PublicProfile } from "@/lib/types/identity";
import {
  isSeedRecordId,
  joinPosterParts,
  listingIsOpen,
  listingPath,
  pickPosterAccent,
  posterDate,
  posterExactText,
  posterMonogram,
  posterSafeText,
  selectPersonChips,
  selectPosterRoles,
  type PosterAccent,
  type PosterRole,
} from "@/lib/poster/poster-text";

/**
 * What each share poster says. Built only from fields an anonymous visitor can
 * already read on the public page, and only from what the record holds: a fact
 * row exists when the listing has that value, a chip when its flag is true.
 * A builder returns null when no honest poster can be made (closed listing,
 * no open roles, nameless record, or a title written wholly in a script the
 * renderer cannot shape, see posterSafeText); the route then answers 404.
 */

export const DEMONSTRATION_LABEL = "Demonstration";

export type PosterFact = { label: string; value: string };

type PosterBase = {
  /** Seed record: the poster carries the "Demonstration" label. */
  demo: boolean;
  /** Site-relative canonical public page the QR code opens. */
  path: string;
  monogram: string;
  accent: PosterAccent;
};

export type ListingPoster = PosterBase & {
  type: "listing";
  kind: "job" | "gig";
  id: string;
  title: string;
  organisationName: string;
  logoPath: string | null;
  /** Place, pay, type and posted date, each only when the listing has it. */
  facts: PosterFact[];
};

export type CompanyPoster = PosterBase & {
  type: "company";
  slug: string;
  name: string;
  city: string | null;
  logoPath: string | null;
  coverPath: string | null;
  /**
   * Up to five open roles, newest first. Empty only when the organisation has
   * open roles but none of their titles can be drawn; `more` then counts them.
   */
  roles: PosterRole[];
  /** Further open roles not listed. `roles.length + more` is never zero. */
  more: number;
};

export type PersonPoster = PosterBase & {
  type: "person";
  handle: string;
  name: string;
  role: string | null;
  city: string | null;
  avatarPath: string | null;
  /** Only verifications that are true on the record; may be empty. */
  chips: string[];
};

export type PosterModel = ListingPoster | CompanyPoster | PersonPoster;

type Employer = Pick<Organisation, "id" | "name" | "logoPath">;

/** Seed record by either rule: the strict id shape the rest of the app uses, or the seed id infix. */
function isDemo(...ids: Array<string | null | undefined>): boolean {
  return ids.some((id) => isDemoRecordId(id) || isSeedRecordId(id));
}

/**
 * Seed records carry filler values such as "Demonstration band". The listing
 * page drops them (openingFactValue) and so does the poster: a row is printed
 * only for a value that says something.
 */
function fact(label: string, value: string | null | undefined): PosterFact | null {
  const text = posterSafeText(openingFactValue(value));
  return text ? { label, value: text } : null;
}

/**
 * A fact that is printed whole or not at all. Used for pay: if any part of the
 * stated pay cannot be drawn, the row is left out rather than printed altered.
 */
function exactFact(label: string, value: string | null | undefined): PosterFact | null {
  const text = posterExactText(openingFactValue(value));
  return text ? { label, value: text } : null;
}

function present(facts: Array<PosterFact | null>): PosterFact[] {
  return facts.filter((item): item is PosterFact => item !== null);
}

export function jobPoster(job: JobPost | null | undefined, employer: Employer | null | undefined): ListingPoster | null {
  if (!job || !employer || !listingIsOpen(job)) return null;
  const title = posterSafeText(job.title);
  const organisationName = posterSafeText(employer.name);
  if (!title || !organisationName) return null;
  return {
    type: "listing",
    kind: "job",
    id: job.id,
    title,
    organisationName,
    logoPath: employer.logoPath,
    facts: present([
      fact("Location", job.city),
      // Pay is printed only when the listing states it, and only exactly as stated; nothing is estimated.
      exactFact("Pay", job.salaryLabel),
      fact("Job type", employmentTypeLabel(job.employmentType)),
      fact("Posted", posterDate(job.createdAt)),
    ]),
    demo: isDemo(job.id, employer.id),
    path: listingPath("job", job.id),
    monogram: posterMonogram(organisationName, "organisation"),
    accent: pickPosterAccent(employer.id),
  };
}

export function gigPoster(gig: GigPost | null | undefined, employer: Employer | null | undefined): ListingPoster | null {
  if (!gig || !employer || !listingIsOpen(gig)) return null;
  const title = posterSafeText(gig.title);
  const organisationName = posterSafeText(employer.name);
  if (!title || !organisationName) return null;
  return {
    type: "listing",
    kind: "gig",
    id: gig.id,
    title,
    organisationName,
    logoPath: employer.logoPath,
    facts: present([
      fact("Site", gig.siteName),
      exactFact("Pay", gig.payLabel),
      fact("Work type", joinPosterParts([gig.trade, gig.duration ? gigDurationLabel(gig.duration) : null], " - ")),
      fact("Posted", posterDate(gig.createdAt)),
    ]),
    demo: isDemo(gig.id, employer.id),
    path: listingPath("gig", gig.id),
    monogram: posterMonogram(organisationName, "organisation"),
    accent: pickPosterAccent(employer.id),
  };
}

export function companyPoster(
  org: Pick<Organisation, "id" | "slug" | "name" | "city" | "logoPath" | "coverPath" | "passportKind"> | null | undefined,
  jobs: readonly JobPost[],
  gigs: readonly GigPost[],
): CompanyPoster | null {
  if (!org) return null;
  const name = posterSafeText(org.name);
  if (!name) return null;
  // Listings of this organisation only, and only while open.
  const open: PosterRole[] = [
    ...jobs
      .filter((job) => job.organisationId === org.id && listingIsOpen(job))
      .map((job) => ({ kind: "job" as const, id: job.id, title: job.title, place: job.city, createdAt: job.createdAt })),
    ...gigs
      .filter((gig) => gig.organisationId === org.id && listingIsOpen(gig))
      .map((gig) => ({ kind: "gig" as const, id: gig.id, title: gig.title, place: gig.siteName, createdAt: gig.createdAt })),
  ];
  const { roles, more } = selectPosterRoles(open);
  // Never an empty "hiring" poster: with no open role there is no poster at all.
  if (roles.length + more === 0) return null;
  return {
    type: "company",
    slug: org.slug,
    name,
    city: posterSafeText(org.city) || null,
    logoPath: org.logoPath,
    coverPath: org.coverPath,
    roles,
    more,
    demo: isDemo(org.id),
    path: brandPublicHref(org.passportKind, org.slug),
    monogram: posterMonogram(name, "organisation"),
    accent: pickPosterAccent(org.id),
  };
}

/**
 * How many linked projects count as verified on a person's poster. Demonstration
 * people and demonstration projects never count, the same rule as their pages.
 */
export function verifiedProjectCount(profileId: string, projects: ReadonlyArray<{ id: string; verified: unknown }>): number {
  if (isDemoRecordId(profileId)) return 0;
  return projects.filter((project) => completedCheck(project.id, project.verified)).length;
}

export function personPoster(
  profile: PublicProfile | null | undefined,
  evidence: { verifiedProjects?: number | null } = {},
): PersonPoster | null {
  if (!profile) return null;
  // The anonymous read already applies the audiences; this keeps the rule even
  // if a caller passes a profile loaded with a signed-in session.
  const visible = applyProfilePrivacy(profile, publicViewer());
  const handle = (visible.handle ?? "").trim();
  if (!handle) return null;
  const name = posterSafeText(visible.fullName) || posterSafeText(handle);
  if (!name) return null;
  return {
    type: "person",
    handle,
    name,
    role: posterSafeText(visible.headline) || professionalTitleLabel(visible.professionalTitle) || null,
    city: joinPosterParts([visible.city, visible.state]),
    avatarPath: visible.avatarPath,
    chips: selectPersonChips({
      identityVerified: visible.identityVerified,
      employmentVerified: visible.employmentVerified,
      verifiedProjects: evidence.verifiedProjects,
    }),
    demo: isDemo(visible.id),
    path: personPublicHref(handle, visible.occupationMode),
    monogram: posterMonogram(name, "person"),
    accent: pickPosterAccent(visible.id),
  };
}
