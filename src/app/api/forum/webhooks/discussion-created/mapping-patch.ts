export type ForumMappingFields = {
  forum_hub_id?: string | null;
  forum_thread_id?: string | null;
  thread_slug?: string | null;
  canonical_url?: string | null;
};

type ExistingLink = { thread_slug: string | null; canonical_url: string | null } | null;

const FIELDS = ["forum_hub_id", "forum_thread_id", "thread_slug", "canonical_url"] as const;

/**
 * Build the forum_entity_links write for a webhook payload.
 *
 * Only fields present in the payload are written (an explicit null clears a
 * field; an omitted field keeps its stored value), so a partial delivery cannot
 * erase an existing mapping. Status is derived from the merged result.
 */
export function forumMappingPatch(body: ForumMappingFields, existing: ExistingLink, now: Date = new Date()) {
  const patch: ForumMappingFields & { status: "active" | "pending"; updated_at: string } = {
    status: "pending",
    updated_at: now.toISOString(),
  };
  for (const field of FIELDS) {
    const value = body[field];
    if (value !== undefined) patch[field] = value === "" ? null : value;
  }
  const threadSlug = patch.thread_slug !== undefined ? patch.thread_slug : (existing?.thread_slug ?? null);
  const canonicalUrl = patch.canonical_url !== undefined ? patch.canonical_url : (existing?.canonical_url ?? null);
  patch.status = threadSlug || canonicalUrl ? "active" : "pending";
  return patch;
}
