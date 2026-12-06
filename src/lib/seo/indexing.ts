import { isDemoRecordId } from "@/lib/domain/demo";

/**
 * Which public records search engines may index. Demonstration records are
 * never indexed; the rest follow what an anonymous visitor may see.
 */

export function recordIsIndexable(id: string | null | undefined): boolean {
  return Boolean(id) && !isDemoRecordId(id);
}

/** Only published, public, unrestricted journals. Unlisted ones are link-only. */
export function journalIsIndexable(journal: {
  id: string;
  status: string | null | undefined;
  visibility: string | null | undefined;
  moderationStatus?: string | null;
}): boolean {
  return (
    recordIsIndexable(journal.id) &&
    journal.status === "published" &&
    journal.visibility === "public" &&
    journal.moderationStatus !== "restricted"
  );
}

/** Jobs and gigs are indexed while open. */
export function openingIsIndexable(opening: { id: string; closedAt: string | null | undefined }): boolean {
  return recordIsIndexable(opening.id) && !opening.closedAt;
}
