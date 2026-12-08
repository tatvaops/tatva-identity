import { compareOpening, type OpeningComparison } from "@/lib/domain/opening-fit";
import { listProfileSkills } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";

export type ViewerOpening = {
  signedIn: boolean;
  hasProfile: boolean;
  skillsKnown: boolean;
  skills: string[];
  city: string | null;
};

/** Skills and city from the signed-in passport, for comparing open roles. */
export async function loadViewerOpening(): Promise<ViewerOpening> {
  const session = await getAuthContext();
  if (!session.userId) {
    return { signedIn: false, hasProfile: false, skillsKnown: true, skills: [], city: null };
  }
  if (!session.profile) {
    return { signedIn: true, hasProfile: false, skillsKnown: true, skills: [], city: null };
  }
  const skills = await listProfileSkills(session.profile.id);
  const known = !skills.meta.error;
  return {
    signedIn: true,
    hasProfile: true,
    skillsKnown: known,
    skills: known ? skills.data.map((row) => row.skillName).filter(Boolean) : [],
    city: session.profile.city,
  };
}

export function comparisonForListing(
  viewer: ViewerOpening,
  listing: { labels: string[]; place: string | null },
): OpeningComparison {
  return compareOpening({
    signedIn: viewer.signedIn,
    hasProfile: viewer.hasProfile,
    skillsKnown: viewer.skillsKnown,
    viewerSkills: viewer.skills,
    viewerCity: viewer.city,
    listingLabels: listing.labels,
    listingPlace: listing.place,
  });
}
