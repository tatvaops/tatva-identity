import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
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
import { crewInvitesAvailable } from "@/lib/data/crew";
import { getAuthContext } from "@/lib/data/query";
import { userCanManageOrganisation } from "@/lib/data/workspace";
import { asOrgRole, canEditOrganisation, canManageMembers, orgRoleLabel } from "@/lib/domain/org-permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import { QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { Feature } from "@/components/feature-gate";
import { isFeatureEnabled } from "@/lib/features/flags";
import { CompanyLivePreview } from "@/features/company/company-live-preview";
import { COMPANY_EDIT_ANCHORS } from "@/lib/domain/company-ui-profile";
import { publicHandle, publicHandleLabel } from "@/lib/domain/public-handle";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";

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
  const [members, links, services, credentials, brand] = await Promise.all([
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
    // The brand page's eyebrow, for the live preview. Unreadable means the preview names the page style.
    supabase.from("organisations").select("category_label").eq("id", organisationId).maybeSingle(),
  ]);
  const categoryLabel: unknown = brand.data?.category_label;

  const memberViews: OrganisationMemberView[] = ((members.data ?? []) as unknown as MemberRow[]).flatMap((row) => {
    const role = asOrgRole(row.org_role);
    if (!role) return [];
    // A generated signup handle ("u-...") is an internal id and is never printed; nor is the
    // placeholder name of an account whose owner has not entered one (as on the Team page).
    const fullName = row.public_profiles?.full_name?.trim() ?? "";
    const named = isNamedProfile(fullName);
    const handleLabel = publicHandleLabel(row.public_profiles?.handle);
    return [
      {
        id: row.id,
        profileId: row.profile_id,
        name: named ? fullName : (handleLabel ?? "Member"),
        // Printed under the name, so not again when the handle already stands in for it.
        handle: named ? publicHandle(row.public_profiles?.handle) : null,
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

  return {
    memberViews,
    linkViews,
    serviceItems,
    credentialItems,
    categoryLabel: typeof categoryLabel === "string" && categoryLabel.trim() ? categoryLabel.trim() : null,
  };
}

export default async function EditCompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const session = await getAuthContext();
  const { slug } = await params;
  if (!session.userId) redirect(`/auth/sign-in?next=/companies/${slug}/edit`);
  const org = await getOrganisationBySlug(slug);
  if (org.meta.error) return <QueryNotice configured={org.meta.configured} error={org.meta.error} variant="page" />;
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

  const organisation = org.data;
  // The section nav and "View public page" action exist for the checklist deep links, so
  // they share its switch: off restores the plain header with no sticky nav.
  const sectionNav = await isFeatureEnabled("company-completeness-checklist");
  // Owners and admins invite the crew from the Team page once crew invites are on.
  const crewInvites = canManageMembers(role) && (await crewInvitesAvailable());
  // Short labels, so all four tabs fit one row on a phone.
  const sections = [
    { id: COMPANY_EDIT_ANCHORS.details, label: "Details" },
    ...(canManageMembers(role) ? [{ id: COMPANY_EDIT_ANCHORS.members, label: crewInvites ? "Team" : "Members" }] : []),
    { id: COMPANY_EDIT_ANCHORS.projects, label: "Projects" },
    { id: COMPANY_EDIT_ANCHORS.catalogue, label: "Catalogue" },
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title={`Edit ${organisation.name}`}
        body="Business passport, members, and catalogue."
        action={
          sectionNav ? (
            <Button variant="outline" asChild className="h-11 sm:h-9">
              <Link href={`/companies/${organisation.slug}`}>View public page</Link>
            </Button>
          ) : undefined
        }
      />
      {sectionNav ? (
        <nav
          aria-label="Edit sections"
          className="sticky top-14 z-20 -mx-3 flex gap-1 overflow-x-auto border-b border-border bg-background/95 px-3 py-1.5 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:mx-0 md:rounded-full md:border md:px-1.5"
        >
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3.5 text-sm font-medium text-text-secondary transition-colors hover:bg-white hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
            >
              {section.label}
            </a>
          ))}
        </nav>
      ) : null}
      <div id={COMPANY_EDIT_ANCHORS.details} className="scroll-mt-32">
        <Feature flag="company-live-preview" fallback={<OrganisationForm org={organisation} />}>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
            <div id="company-edit-form" className="order-2 min-w-0 lg:order-1 [&>div]:max-w-none">
              <OrganisationForm org={organisation} />
            </div>
            <div className="order-1 lg:sticky lg:top-32 lg:order-2">
              <CompanyLivePreview
                formContainerId="company-edit-form"
                seedId={organisation.id}
                logoPath={organisation.logoPath}
                coverPath={organisation.coverPath}
                categoryLabel={data.categoryLabel}
                initial={{
                  name: organisation.name,
                  tagline: organisation.tagline ?? "",
                  type: organisation.type,
                  passportKind: organisation.passportKind,
                  industry: organisation.industry ?? "",
                  city: organisation.city ?? "",
                  foundedYear: organisation.foundedYear ? String(organisation.foundedYear) : "",
                  teamSizeLabel: organisation.teamSizeLabel ?? "",
                }}
              />
            </div>
          </div>
        </Feature>
      </div>
      {canManageMembers(role) ? (
        <div id={COMPANY_EDIT_ANCHORS.members} className="scroll-mt-32 space-y-4 sm:space-y-5">
          {/* With crew invites on, the Team page holds the members list, invitations and roles: only a link here. */}
          {crewInvites ? (
            <section
              aria-labelledby="company-edit-team"
              className="flex flex-col gap-3 rounded-xl border border-brand/15 bg-secondary/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <div className="flex min-w-0 gap-3">
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-brand shadow-[var(--shadow-xs)] [&_svg]:size-5"
                >
                  <UserPlus />
                </span>
                <div className="min-w-0">
                  <h2 id="company-edit-team" className="type-card text-foreground">
                    Invite your crew by WhatsApp or QR
                  </h2>
                  <p className="mt-0.5 text-sm leading-6 text-text-secondary">
                    Make a join link, see who joined, confirm their roles and change their access on the Team page.
                  </p>
                </div>
              </div>
              <Button asChild size="touch" className="w-full shrink-0 sm:w-auto">
                <Link href={`/companies/${organisation.slug}/team`}>Open Team</Link>
              </Button>
            </section>
          ) : (
            <>
              <OrganisationMembersManager viewerId={session.userId} viewerRole={role} members={data.memberViews} />
              <OrganisationInviteForm organisationId={organisation.id} viewerRole={role} />
            </>
          )}
        </div>
      ) : null}
      <div id={COMPANY_EDIT_ANCHORS.projects} className="scroll-mt-32 space-y-4 sm:space-y-5">
        <OrganisationProjectLinks organisationId={organisation.id} links={data.linkViews} />
        <OrganisationNameOnProjectForm organisationId={organisation.id} projects={nameableProjects} />
      </div>
      <div id={COMPANY_EDIT_ANCHORS.catalogue} className="scroll-mt-32 space-y-4 sm:space-y-5">
        <OrganisationCatalogueList services={data.serviceItems} credentials={data.credentialItems} />
        <OrganisationCatalogueForms organisationId={organisation.id} />
      </div>
      <OrganisationLeaveButton organisationId={organisation.id} organisationName={organisation.name} />
    </div>
  );
}
