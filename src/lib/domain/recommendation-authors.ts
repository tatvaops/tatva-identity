import type { PublicProfile, RecommendationRow } from "@/lib/types/identity";

/** The name a profile carries until its owner types their own. */
const UNNAMED = "New professional";

/**
 * Puts a writer on each endorsement. `profiles` holds only people the public read
 * returned, so a hidden or removed writer is simply absent. A writer the viewer
 * blocked, or one who has not given a name yet, is left off as well.
 */
export function withRecommendationAuthors(
  rows: readonly RecommendationRow[],
  profiles: readonly PublicProfile[],
  blockedIds: Iterable<string> = [],
): RecommendationRow[] {
  const blocked = new Set(blockedIds);
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  return rows.map((row) => {
    const profile = byId.get(row.fromProfileId);
    const name = profile?.fullName.trim();
    if (!profile || !profile.handle || !name || name === UNNAMED || blocked.has(profile.id)) return { ...row, author: null };
    return {
      ...row,
      author: {
        id: profile.id,
        handle: profile.handle,
        fullName: name,
        headline: profile.headline?.trim() || null,
        avatarPath: profile.avatarPath,
        occupationMode: profile.occupationMode,
      },
    };
  });
}
