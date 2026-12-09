import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  OrganisationCatalogueForms,
  OrganisationCatalogueList,
  OrganisationForm,
  OrganisationInviteForm,
  OrganisationLeaveButton,
  OrganisationMembersManager,
  OrganisationNameOnProjectForm,
  OrganisationProjectLinks,
  type OrganisationCredentialItem,
  type OrganisationMemberView,
  type OrganisationProjectLinkView,
  type OrganisationServiceItem,
} from "@/features/company/org-forms";
import { getOrganisationBySlug } from "@/lib/data/organisation";
import { getAuthContext } from "@/lib/data/query";
import { userCanManageOrganisation } from "@/lib/data/workspace";
import { asOrgRole, canEditOrganisation, canManageMembers, orgRoleLabel } from "@/lib/domain/org-permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import { QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";

type Supabase = NonNullable<Awaited<ReturnType<typeof createServerSupabase>>>;

type MemberRow = {
  id: string;
  profile_id: string;
  org_role: string;
  invite_status: string;
  role_title: string | null;
  visibility: string;
  public_profiles: { full_name: string | null; handle: string | null } | null;
};

type LinkRow = {
  id: string;
  role: string;
  status: string;
  initiated_by: string | null;
  network_projects: { id: string; name: string; slug: string; verified: boolean } | null;
};

/** Everything owners and admins manage. RLS returns these rows only to them. */
async function loadAdminData(supabase: Supabase, organisationId: string) {
  const [members, links, services, credentials] = await Promise.all([
    supabase
      .from("organisation_members")
      .select("id, profile_id, org_role, invite_status, role_title, visibility, public_profiles(full_name, handle)")
      .eq("organisation_id", organisationId)
      .order("created_at", { ascending: true }),
    supabase
      .from("project_organisations")
      .select("id, role, status, initiated_by, network_projects(id, name, slug, verified)")
      .eq("organisation_id", organisationId),
    supabase.from("organisation_services").select("id, name").eq("organisation_id", organisationId).order("name"),
    supabase.from("organisation_credentials").select("id, name, category, verification_state").eq("organisation_id", organisationId).order("name"),
  ]);

  const memberViews: OrganisationMemberView[] = ((members.data ?? []) as unknown as MemberRow[]).flatMap((row) => {
    const role = asOrgRole(row.org_role);
    if (!role) return [];
    return [
      {
        id: row.id,
        profileId: row.profile_id,
        name: row.public_profiles?.full_name || (row.public_profiles?.handle ? `@${row.public_profiles.handle}` : "Member"),
        handle: row.public_profiles?.handle ?? null,
        role,
        status: row.invite_status,
        roleTitle: row.role_title,
        visibility: row.visibility,
      },
    ];
  });

  const linkViews: OrganisationProjectLinkView[] = ((links.data ?? []) as unknown as LinkRow[]).flatMap((row) => {
    if (!row.network_projects) return [];
    const status = row.status === "pending" ? "pending" : "confirmed";
    const initiatedBy = row.initiated_by === "organisation" || row.initiated_by === "project" ? row.initiated_by : null;
    return [{ id: row.id, role: row.role, status, initiatedBy, project: row.network_projects }];
  });

  const serviceItems: OrganisationServiceItem[] = ((services.data ?? []) as { id: string; name: string }[]).map((row) => ({
    id: row.id,
    name: row.name,
  }));
  const credentialItems: OrganisationCredentialItem[] = (
    (credentials.data ?? []) as { id: string; name: string; category: string | null; verification_state: string | null }[]
  ).map((row) => ({ id: row.id, name: row.name, category: row.category, verificationState: row.verification_state }));

  return { memberViews, linkViews, serviceItems, credentialItems };
}

export default async function EditCompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const session = await getAuthContext();
  const { slug } = await params;
  if (!session.userId) redirect(`/auth/sign-in?next=/companies/${slug}/edit`);
  const org = await getOrganisationBySlug(slug);
  if (org.meta.error) return <QueryNotice configured={org.meta.configured} error={org.meta.error} />;
  if (!org.data) notFound();
  if (!(await userCanManageOrganisation(session.userId, org.data.id))) redirect(`/companies/${slug}`);
  const supabase = await createServerSupabase();
  if (!supabase) redirect(`/companies/${slug}`);
  const role = asOrgRole((await supabase.rpc("trust_org_role", { org_id: org.data.id })).data);
  if (!role) redirect(`/companies/${slug}`);

  if (!canEditOrganisation(role)) {
    return (
      <div className="space-y-4 sm:space-y-5">
        <PageHeader eyebrow="IDENTITI" title={org.data.name} body="Recruiter access on this organisation." />
        <div className="space-y-3 rounded-lg border border-border bg-white p-3.5 text-sm sm:p-5">
          <p className="leading-6 text-text-secondary">
            You are a <strong className="text-foreground">{orgRoleLabel(role).toLowerCase()}</strong> here.
            Recruiters post and manage jobs and gigs and their applications. Organisation details, credentials,
            projects and members are managed by its owners and admins.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link className="font-medium text-brand underline-offset-4 hover:underline" href="/jobs/create">
              Post a job
            </Link>
            <Link className="font-medium text-brand underline-offset-4 hover:underline" href="/gigs/create">
              Post a gig
            </Link>
            <Link className="font-medium text-brand underline-offset-4 hover:underline" href={`/companies/${slug}`}>
              View the organisation page
            </Link>
          </div>
        </div>
        <OrganisationLeaveButton organisationId={org.data.id} organisationName={org.data.name} />
      </div>
    );
  }

  const data = await loadAdminData(supabase, org.data.id);
  const nameableProjects = data.linkViews
    .filter((link) => link.status === "confirmed" && !link.project.verified)
    .map((link) => ({ id: link.project.id, name: link.project.name }));

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader eyebrow="IDENTITI" title={`Edit ${org.data.name}`} body="Business passport, members, and catalogue." />
      <OrganisationForm org={org.data} />
      {canManageMembers(role) ? (
        <>
          <OrganisationMembersManager viewerId={session.userId} viewerRole={role} members={data.memberViews} />
          <OrganisationInviteForm organisationId={org.data.id} viewerRole={role} />
        </>
      ) : null}
      <OrganisationProjectLinks organisationId={org.data.id} links={data.linkViews} />
      <OrganisationNameOnProjectForm organisationId={org.data.id} projects={nameableProjects} />
      <OrganisationCatalogueList services={data.serviceItems} credentials={data.credentialItems} />
      <OrganisationCatalogueForms organisationId={org.data.id} />
      <OrganisationLeaveButton organisationId={org.data.id} organisationName={org.data.name} />
    </div>
  );
}
