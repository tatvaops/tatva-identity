import { cache } from "react";
import { compareOpening, normalizeLabel, type OpeningComparison } from "@/lib/domain/opening-fit";
import { splitStatedLabels } from "@/lib/domain/opening-match";
import { GIG_OCCUPATIONS, listPersonSkillFacts, listProfileSkills } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { cleanHireLabel } from "@/lib/hire/taxonomy";
import type { AvailabilityStatus, OccupationMode } from "@/lib/types/identity";

export type ViewerOpening = {
  signedIn: boolean;
  hasProfile: boolean;
  skillsKnown: boolean;
  /** Catalogue skills and Skill Passport skills, without repeats. */
  skills: string[];
  city: string | null;
  /** Roles they want and their specialisation, split ("Carpenter / Joiner") and cleaned. */
  trades: string[];
  /** City, locality, preferred work locations and preferred cities, without repeats. */
  places: string[];
  availability: AvailabilityStatus | null;
  occupationMode: OccupationMode | null;
  profileId: string | null;
};

const SIGNED_OUT: ViewerOpening = {
  signedIn: false,
  hasProfile: false,
  skillsKnown: true,
  skills: [],
  city: null,
  trades: [],
  places: [],
  availability: null,
  occupationMode: null,
  profileId: null,
};

/** Gigs before jobs for this member: open to gigs, or a gig occupation (site trades and contractors). */
export function prefersGigWork(viewer: Pick<ViewerOpening, "availability" | "occupationMode">): boolean {
  return viewer.availability === "open_to_gigs" || (viewer.occupationMode !== null && GIG_OCCUPATIONS.includes(viewer.occupationMode));
}

/** Labels in order, each once (by its normalised form), skipping blanks. */
function distinctLabels(values: readonly (string | null | undefined)[], clean?: (value: string) => string | null): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    if (!text) continue;
    const label = clean ? clean(text) : text;
    if (!label) continue;
    const key = normalizeLabel(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

/**
 * What the signed-in passport says about the work a member wants, for
 * comparing openings: skills (catalogue and Skill Passport), trades, places,
 * availability. Memoised per request: boards, For you, the feed and alerts
 * all read it on one page load.
 */
export const loadViewerOpening = cache(async function loadViewerOpening(): Promise<ViewerOpening> {
  const session = await getAuthContext();
  if (!session.userId) return SIGNED_OUT;
  const profile = session.profile;
  if (!profile) return { ...SIGNED_OUT, signedIn: true };

  const [skills, facts] = await Promise.all([listProfileSkills(profile.id), listPersonSkillFacts(profile.id)]);
  // Skills that failed to load are never read as "no skills".
  const known = !skills.meta.error && !facts.meta.error;
  return {
    signedIn: true,
    hasProfile: true,
    skillsKnown: known,
    skills: known
      ? distinctLabels([...skills.data.map((row) => row.skillName), ...facts.data.map((fact) => fact.skill_name)])
      : [],
    city: profile.city,
    trades: distinctLabels(splitStatedLabels([...(profile.preferredRoles ?? []), profile.specialisation]), (value) =>
      cleanHireLabel(value, 60),
    ),
    places: distinctLabels([
      profile.city,
      profile.locality,
      ...(profile.preferredWorkLocations ?? []),
      ...(profile.preferredCities ?? []),
    ]),
    availability: profile.availabilityStatus ?? null,
    occupationMode: profile.occupationMode ?? null,
    profileId: profile.id,
  };
});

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
