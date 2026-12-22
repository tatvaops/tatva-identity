import { Feature } from "@/components/feature-gate";
import { CompanyCompletenessCard } from "@/features/company/company-completeness";
import { loadFailed } from "@/features/profile/section-load";
import { crewInvitesAvailable } from "@/lib/data/crew";
import { listOrgCredentials, listOrgPeople, listOrgProjects, listOrgServices } from "@/lib/data/network";
import { userCanManageOrganisation } from "@/lib/data/workspace";
import { asOrgRole, canEditOrganisation } from "@/lib/domain/org-permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import type { Organisation } from "@/lib/types/identity";

/**
 * True for an owner or admin of the organisation, the same rule the edit page enforces.
 * Staff alone is not enough: recruiters are staff and cannot edit organisation details.
 */
export async function canEditBrandPage(userId: string | null, organisationId: string): Promise<boolean> {
  if (!(await userCanManageOrganisation(userId, organisationId))) return false;
  const supabase = await createServerSupabase();
  if (!supabase) return false;
  return canEditOrganisation(asOrgRole((await supabase.rpc("trust_org_role", { org_id: organisationId })).data));
}

/** The owner checklist of a company page, for a brand page. Render it only for owners and admins. */
export async function BrandOwnerChecklist({ brand }: { brand: Organisation }) {
  const [services, credentials, projects, people, crewInvites] = await Promise.all([
    listOrgServices(brand.id),
    listOrgCredentials(brand.id),
    listOrgProjects(brand.id),
    listOrgPeople(brand.id),
    crewInvitesAvailable(),
  ]);
  // A failed read would tick an item as missing when it may be on file.
  if ([services, credentials, projects, people].some((result) => loadFailed(result.meta))) return null;
  // The checklist only renders for owners and admins, who run the team: while crew invites are
  // available, its people row becomes "Invite your crew" and opens the Team page, as on a company page.
  const teamHref = crewInvites ? `/companies/${brand.slug}/team` : null;
  return (
    <Feature flag="company-completeness-checklist">
      <CompanyCompletenessCard
        org={brand}
        servicesCount={services.data.length}
        credentialsCount={credentials.data.length}
        projectsCount={projects.data.length}
        peopleCount={people.data.length}
        teamHref={teamHref}
      />
    </Feature>
  );
}
