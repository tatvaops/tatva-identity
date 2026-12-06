import type { Metadata } from "next";
import type { GigPost, JobPost, NetworkProject, Organisation, PublicProfile } from "@/lib/types/identity";
import { entityMetadata } from "@/lib/domain/seo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { siteJournalPath } from "@/lib/domain/site-journal-routes";
import { applyProfilePrivacy, publicViewer } from "@/lib/domain/visibility";
import { journalIsIndexable, openingIsIndexable, recordIsIndexable } from "@/lib/seo/indexing";

/**
 * Detail-page metadata built only from fields an anonymous visitor may see.
 * Search snippets and link previews travel further than the page itself, so
 * audience-limited fields (about, location) are dropped unless public.
 */

export function personMetadata(
  profile: PublicProfile,
  options: { path?: string; title?: string } = {},
): Metadata {
  const visible = applyProfilePrivacy(profile, publicViewer());
  return entityMetadata({
    title: options.title ?? visible.fullName,
    description: visible.headline || visible.about,
    path: options.path ?? personPublicHref(visible.handle, visible.occupationMode),
    image: visible.avatarPath,
    index: recordIsIndexable(visible.id),
    type: "profile",
  });
}

type PublicOrganisation = Pick<
  Organisation,
  "id" | "slug" | "name" | "tagline" | "about" | "passportKind" | "logoPath" | "coverPath"
>;

export function organisationMetadata(
  org: PublicOrganisation,
  options: { path?: string; title?: string; preferCover?: boolean } = {},
): Metadata {
  return entityMetadata({
    title: options.title ?? org.name,
    description: org.tagline || org.about,
    path: options.path ?? brandPublicHref(org.passportKind, org.slug),
    image: options.preferCover ? (org.coverPath ?? org.logoPath) : org.logoPath,
    index: recordIsIndexable(org.id),
    type: "website",
  });
}

export function productMetadata(
  brand: Pick<Organisation, "id" | "slug" | "name" | "tagline">,
  item: { id: string; slug: string; name: string; description: string | null; photo_url: string | null },
): Metadata {
  return entityMetadata({
    title: `${item.name} · ${brand.name}`,
    description: item.description || brand.tagline,
    path: `/product-brands/${brand.slug}/products/${encodeURIComponent(item.slug)}`,
    image: item.photo_url,
    index: recordIsIndexable(brand.id) && recordIsIndexable(item.id),
    type: "website",
  });
}

export function projectMetadata(project: Pick<NetworkProject, "id" | "slug" | "name" | "summary" | "coverImageUrl">): Metadata {
  return entityMetadata({
    title: project.name,
    description: project.summary,
    path: `/projects/${project.slug}`,
    image: project.coverImageUrl,
    index: recordIsIndexable(project.id),
    type: "website",
  });
}

export type JournalSeo = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverMedia: string | null;
  status: string;
  visibility: string;
  moderationStatus: string | null;
};

/** Uses the owner's own description, never the AI summary, which must carry its label. */
export function journalMetadata(journal: JournalSeo): Metadata {
  return entityMetadata({
    title: journal.title,
    description: journal.description,
    path: siteJournalPath(journal.slug),
    image: journal.coverMedia,
    index: journalIsIndexable(journal),
    type: "article",
  });
}

export function openingMetadata(
  kind: "job" | "gig",
  opening: Pick<JobPost | GigPost, "id" | "title" | "description" | "closedAt">,
): Metadata {
  return entityMetadata({
    title: opening.title,
    description: opening.description,
    path: `/${kind === "job" ? "jobs" : "gigs"}/${encodeURIComponent(opening.id)}`,
    index: openingIsIndexable(opening),
    type: "website",
  });
}
