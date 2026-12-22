import type { GigPost, JobPost, NetworkProject, Organisation, PublicProfile } from "@/lib/types/identity";
import { isDemoRecordId } from "@/lib/domain/demo";
import { isGigOccupation } from "@/lib/domain/identiti-routes";
import { employmentTypeLabel } from "@/lib/domain/posting-ui-readiness";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { applyProfilePrivacy, publicViewer } from "@/lib/domain/visibility";
import { openingFactValue } from "@/lib/domain/opening-facts";
import {
  humanise,
  joinParts,
  monogram,
  ogNameText,
  ogSafeText,
  organisationMonogram,
  pickAccent,
  selectChips,
  type OgAccent,
} from "@/lib/og/og-text";

/**
 * What a link-preview card shows. Built only from fields an anonymous visitor
 * may see, and only from what the record actually says: a chip appears when
 * its verification flag is true, never as a default or an estimate.
 */

export type OgMediaShape = "circle" | "tile" | "cover";

export type OgEntityCard = {
  kind: "entity";
  /** Record type, e.g. "Professional" or "Job opening". */
  eyebrow: string;
  title: string;
  subtitle: string | null;
  /** Place and other short facts, already joined. */
  detail: string | null;
  chips: string[];
  /** Seed record: the card carries a "Demonstration" label. */
  demo: boolean;
  media: { shape: OgMediaShape; path: string | null };
  monogram: string;
  accent: OgAccent;
};

export type OgGenericCard = { kind: "generic" };

export type OgCard = OgEntityCard | OgGenericCard;

export const DEMONSTRATION_LABEL = "Demonstration";

/** The card for anything missing, hidden, unlisted or unreadable: brand only, no record data. */
export function genericCard(): OgGenericCard {
  return { kind: "generic" };
}

export type OgPersonVariant = "profile" | "passport";

export function personCard(profile: PublicProfile | null | undefined, variant: OgPersonVariant = "profile"): OgCard {
  if (!profile) return genericCard();
  const visible = applyProfilePrivacy(profile, publicViewer());
  const title = ogNameText(visible.fullName) || ogNameText(visible.handle);
  if (!title) return genericCard();
  const role = isGigOccupation(visible.occupationMode) ? "Gig worker" : "Professional";
  return {
    kind: "entity",
    eyebrow: variant === "passport" ? "Passport" : role,
    title,
    subtitle: ogSafeText(visible.headline) || professionalTitleLabel(visible.professionalTitle) || null,
    detail: joinParts([visible.city, visible.state]),
    chips: selectChips([
      { label: "Identity verified", active: visible.identityVerified },
      { label: "Employment verified", active: visible.employmentVerified },
      { label: "Trade verified", active: visible.tradeVerified },
    ]),
    demo: isDemoRecordId(visible.id),
    media: { shape: "circle", path: visible.avatarPath },
    monogram: monogram(title),
    accent: pickAccent(visible.id),
  };
}

export type OgOrganisation = Pick<
  Organisation,
  "id" | "slug" | "name" | "tagline" | "type" | "industry" | "city" | "state" | "logoPath" | "passportKind"
> & { gstVerified?: boolean | null; kycVerified?: boolean | null };

const ORGANISATION_EYEBROW: Record<Organisation["passportKind"], string> = {
  service_brand: "Service brand",
  product_brand: "Product brand",
  other: "Company",
};

export function organisationCard(org: OgOrganisation | null | undefined): OgCard {
  if (!org) return genericCard();
  const title = ogNameText(org.name) || ogNameText(org.slug);
  if (!title) return genericCard();
  return {
    kind: "entity",
    eyebrow: ORGANISATION_EYEBROW[org.passportKind] ?? "Company",
    title,
    subtitle: ogSafeText(org.tagline) || joinParts([humanise(org.type), org.industry], " - "),
    detail: joinParts([org.city, org.state]),
    chips: selectChips([
      { label: "GST verified", active: org.gstVerified },
      { label: "KYC verified", active: org.kycVerified },
    ]),
    demo: isDemoRecordId(org.id),
    media: { shape: "tile", path: org.logoPath },
    monogram: organisationMonogram(title),
    accent: pickAccent(org.id),
  };
}

const PROJECT_STATUS: Record<NetworkProject["status"], string> = {
  completed: "Completed",
  in_progress: "In progress",
  handover: "Handover",
};

export function projectCard(
  project: Pick<NetworkProject, "id" | "name" | "type" | "status" | "city" | "locality" | "verified" | "coverImageUrl"> | null | undefined,
): OgCard {
  if (!project) return genericCard();
  const title = ogSafeText(project.name);
  if (!title) return genericCard();
  return {
    kind: "entity",
    eyebrow: "Project",
    title,
    subtitle: joinParts([humanise(project.type), PROJECT_STATUS[project.status] ?? null], " - "),
    detail: joinParts([project.locality, project.city]),
    chips: selectChips([{ label: "Verified project", active: project.verified }]),
    demo: isDemoRecordId(project.id),
    media: { shape: "cover", path: project.coverImageUrl },
    monogram: monogram(title),
    accent: pickAccent(project.id),
  };
}

/** The organisation behind an opening, as far as an anonymous visitor may see it. */
export type OgEmployer = Pick<OgOrganisation, "id" | "name" | "logoPath" | "gstVerified" | "kycVerified">;

function employerChips(employer: OgEmployer | null | undefined) {
  return selectChips([
    { label: "GST verified employer", active: employer?.gstVerified },
    { label: "KYC verified employer", active: employer?.kycVerified },
  ]);
}

export function jobCard(
  job: Pick<JobPost, "id" | "title" | "city" | "employmentType" | "closedAt"> | null | undefined,
  employer: OgEmployer | null | undefined,
): OgCard {
  if (!job) return genericCard();
  const title = ogSafeText(job.title);
  if (!title) return genericCard();
  const employerName = ogNameText(employer?.name);
  return {
    kind: "entity",
    eyebrow: job.closedAt ? "Job opening - closed" : "Job opening",
    title,
    subtitle: employerName || null,
    detail: joinParts([job.city, employmentTypeLabel(job.employmentType)], " - "),
    chips: employerChips(employer),
    demo: isDemoRecordId(job.id),
    media: { shape: "tile", path: employer?.logoPath ?? null },
    monogram: employerName ? organisationMonogram(employerName) : monogram(title),
    accent: pickAccent(employer?.id ?? job.id),
  };
}

export function gigCard(
  gig: Pick<GigPost, "id" | "title" | "siteName" | "trade" | "closedAt"> | null | undefined,
  employer: OgEmployer | null | undefined,
): OgCard {
  if (!gig) return genericCard();
  const title = ogSafeText(gig.title);
  if (!title) return genericCard();
  const employerName = ogNameText(employer?.name);
  return {
    kind: "entity",
    eyebrow: gig.closedAt ? "Gig - closed" : "Gig",
    title,
    subtitle: employerName || null,
    // Seed filler ("Demonstration site label") is not a place: it is left out, as on the gig page.
    detail: joinParts([openingFactValue(gig.siteName), openingFactValue(gig.trade)], " - "),
    chips: employerChips(employer),
    demo: isDemoRecordId(gig.id),
    media: { shape: "tile", path: employer?.logoPath ?? null },
    monogram: employerName ? organisationMonogram(employerName) : monogram(title),
    accent: pickAccent(employer?.id ?? gig.id),
  };
}

export type OgJournal = {
  id: string;
  title: string;
  coverMedia: string | null;
  projectType: string | null;
  city: string | null;
  region: string | null;
  status: string | null;
  visibility: string | null;
  moderationStatus: string | null;
};

/** Whether a journal's details may appear on a card: published, public and unrestricted only. */
export function journalIsShareable(journal: Pick<OgJournal, "id" | "status" | "visibility" | "moderationStatus">): boolean {
  // The search-indexing rule without its demo exclusion: a public demonstration
  // journal still gets its (labelled) card.
  return journal.status === "published" && journal.visibility === "public" && journal.moderationStatus !== "restricted";
}

export function journalCard(journal: OgJournal | null | undefined): OgCard {
  if (!journal || !journalIsShareable(journal)) return genericCard();
  const title = ogSafeText(journal.title);
  if (!title) return genericCard();
  return {
    kind: "entity",
    eyebrow: "Site journal",
    title,
    subtitle: humanise(journal.projectType),
    detail: joinParts([journal.city, journal.region]),
    chips: [],
    demo: isDemoRecordId(journal.id),
    media: { shape: "cover", path: journal.coverMedia },
    monogram: monogram(title),
    accent: pickAccent(journal.id),
  };
}
