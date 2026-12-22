export {
  getProfileByHandle,
  getProfileById,
  listExperiences,
  listOptedInProjects,
  listProfileSkills,
  listPublicCertifications,
  listPublicProfiles,
  listRecommendations,
} from "@/lib/data/network";

import { getProfilesByIds, viewerBlockedIds } from "@/lib/data/network";
import type { ListResult } from "@/lib/data/query";
import { withRecommendationAuthors } from "@/lib/domain/recommendation-authors";
import type { RecommendationRow } from "@/lib/types/identity";

/**
 * Adds the writers to a profile's endorsements: one public read for all of them.
 * It takes the pending endorsement read, so a page starts this beside its other
 * sections and awaits it last. It never rejects: when the writers cannot be read
 * the rows come back unnamed.
 */
export async function nameRecommendationAuthors(
  pending: Promise<ListResult<RecommendationRow>>,
): Promise<(rows: RecommendationRow[]) => RecommendationRow[]> {
  try {
    const [recommendations, blocked] = await Promise.all([pending, viewerBlockedIds()]);
    const profiles = await getProfilesByIds(recommendations.data.map((row) => row.fromProfileId));
    return (rows) => withRecommendationAuthors(rows, profiles, blocked);
  } catch {
    return (rows) => withRecommendationAuthors(rows, []);
  }
}
