import { createServerSupabase } from "@/lib/supabase/server";
import {
  parseContributorFacts,
  parseOrganisationLinks,
  type ContributorFact,
  type OrganisationLinkFact,
} from "@/features/projects/project-detail-model";

export type ProjectCreditFacts = {
  /** Role and scope of each linked organisation. Null when the read failed. */
  links: OrganisationLinkFact[] | null;
  /** Role of each opted-in person. Null when the read failed. */
  contributors: ContributorFact[] | null;
};

/**
 * Who held which role on a project, for the single-scroll page. Read as the
 * viewer, so the row rules decide what is visible (pending links only to the
 * people who can act on them, contributors only once they opted in and only
 * when their project list is visible). These rows only describe the people and
 * organisations the page already lists; they never add anyone, so a failed read
 * drops the roles and nothing else.
 */
export async function readProjectCreditFacts(projectId: string): Promise<ProjectCreditFacts> {
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return { links: null, contributors: null };
    const [links, contributors] = await Promise.all([
      supabase.from("project_organisations").select("organisation_id, role, scope, status").eq("project_id", projectId),
      supabase
        .from("project_contributors")
        .select("profile_id, organisation_id, role_title, contribution")
        .eq("project_id", projectId)
        .eq("opted_in", true),
    ]);
    return {
      links: links.error ? null : parseOrganisationLinks(links.data),
      contributors: contributors.error ? null : parseContributorFacts(contributors.data),
    };
  } catch {
    return { links: null, contributors: null };
  }
}
