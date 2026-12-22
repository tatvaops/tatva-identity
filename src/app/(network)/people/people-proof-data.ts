import { unstable_cache } from "next/cache";
import { countLive } from "@/lib/data/count-live";
import { DirectoryReadError, recoverFailedRead } from "@/lib/data/list-guards";
import { GIG_OCCUPATIONS, PROFESSIONAL_OCCUPATIONS, PUBLIC_DIRECTORY_CACHE_REVALIDATE } from "@/lib/data/network";
import { isUuidSyntax } from "@/lib/data/query";
import { UNNAMED_PROFILE_FILTER } from "@/lib/domain/unnamed-profile";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { summarisePeopleProof, type PeopleProof } from "./people-proof";

/**
 * Server reads behind the people directory cards. Both run with the cookie-less
 * anon client inside the data cache, so they show exactly what any visitor may
 * see: Row Level Security leaves out hidden profiles, private projects
 * (projects_visible_to) and credentials that are not public. Never the service
 * role.
 *
 * A failed read is thrown inside the cache (so it is not stored) and comes
 * back as null: the card then says nothing about evidence and the masthead
 * prints no number. Never a zero.
 */

type PeopleDirectoryKey = "professionals" | "gig_workers";

const CACHE_TAGS = ["people-directory-proof", "people-directory-professionals", "people-directory-gig_workers"];

/**
 * One page of people has a few hundred evidence rows at most. A read that fills
 * this cap may have been cut short by the API's row limit, and a short count
 * would understate someone's record, so it is treated as a failed read.
 */
const PROOF_ROW_CAP = 1000;

async function readPeopleProof(ids: string[]): Promise<PeopleProof> {
  const supabase = createAnonSupabase();
  if (!supabase) throw new DirectoryReadError();
  try {
    const [skills, credentials, projects] = await Promise.all([
      supabase
        .from("profile_skills")
        .select("profile_id, verification_level, skills(name)")
        .in("profile_id", ids)
        .limit(PROOF_ROW_CAP),
      supabase
        .from("profile_certifications")
        .select("profile_id, verification_state")
        .in("profile_id", ids)
        .eq("public_visible", true)
        .limit(PROOF_ROW_CAP),
      // Inner join: a project the visitor cannot see drops the row, so it is never counted.
      supabase
        .from("project_contributors")
        .select("profile_id, project_id, network_projects!inner(id, verified)")
        .in("profile_id", ids)
        .eq("opted_in", true)
        .limit(PROOF_ROW_CAP),
    ]);
    for (const read of [skills, credentials, projects]) {
      if (read.error || (read.data?.length ?? 0) >= PROOF_ROW_CAP) throw new DirectoryReadError();
    }
    return summarisePeopleProof(ids, { skills: skills.data, credentials: credentials.data, projects: projects.data });
  } catch {
    throw new DirectoryReadError();
  }
}

const cachedPeopleProof = unstable_cache(readPeopleProof, ["people-directory-proof", "v1"], {
  revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE,
  tags: CACHE_TAGS,
});

/**
 * Skills, opted-in projects and public credentials for one page of people,
 * keyed by profile id. Null when the evidence could not be read.
 */
export async function loadPeopleProof(ids: readonly string[]): Promise<PeopleProof | null> {
  const unique = [...new Set(ids.filter(isUuidSyntax))].sort();
  if (unique.length === 0) return {};
  return recoverFailedRead<PeopleProof | null>(cachedPeopleProof(unique), () => null);
}

const cachedLiveCount = unstable_cache(
  async (directory: PeopleDirectoryKey): Promise<number> => {
    // The same rows the directory lists (its occupations, named profiles only), demonstration ones left out.
    const count = await countLive(
      "public_profiles",
      {
        in: { occupation_mode: directory === "gig_workers" ? GIG_OCCUPATIONS : PROFESSIONAL_OCCUPATIONS },
        or: [`full_name.not.in.${UNNAMED_PROFILE_FILTER}`],
      },
      { anon: true },
    );
    if (count === null) throw new DirectoryReadError();
    return count;
  },
  ["people-directory-live-count", "v1"],
  { revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE, tags: CACHE_TAGS },
);

/** Live passports in a people directory, for the masthead. Null when the count is unknown. */
export function livePeopleCount(directory: PeopleDirectoryKey): Promise<number | null> {
  return recoverFailedRead<number | null>(cachedLiveCount(directory), () => null);
}
