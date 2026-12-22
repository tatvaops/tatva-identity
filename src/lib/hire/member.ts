import { getAuthContext } from "@/lib/data/query";
import type { HireData } from "@/lib/hire/data";
import { hireMemberListing, type HireMemberListing } from "@/lib/hire/present";

/**
 * The signed-in member's own place on the /hire pages; null for a visitor.
 * The session only says who is asking: the answer comes from the same public
 * scan the page shows, so privacy settings apply exactly as a visitor sees
 * them, and "not listed" is said only after a complete read.
 */
export async function readHireMemberListing(data: HireData): Promise<HireMemberListing | null> {
  const session = await getAuthContext();
  if (!session.userId) return null;
  if (!session.profile) return { state: "no-passport" };
  return hireMemberListing({
    profileId: session.profile.id,
    people: data.people,
    index: data.index,
    catalogueSkills: data.catalogueSkills,
    complete: !data.error && !data.truncated,
  });
}
