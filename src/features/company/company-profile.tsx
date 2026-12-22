import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { ReadableText } from "@/features/identiti/identiti-chrome";
import { BusinessPassport, OrganisationMetricStrip } from "@/features/company/business-passport";
import { CompanyTabs } from "@/features/company/company-tabs";
import {
  CompanyHeader,
  ORGANISATION_POSTS_SHOWN,
  OrganisationContact,
  OrganisationCredentials,
  OrganisationJobs,
  OrganisationPeople,
  OrganisationPosts,
  OrganisationProjectGrid,
  OrganisationReviews,
  ServiceCatalogue,
} from "@/features/company/company-sections";
import { CompanyCompletenessCard } from "@/features/company/company-completeness";
import { CompanyOpeningsTab, CompanyOpenRolesSpotlight } from "@/features/company/company-open-roles";
import { anySectionFailed, businessPassportAnchor, type OrgSectionFailures } from "@/features/company/company-record";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import { Feature } from "@/components/feature-gate";
import { enquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryOwnerStrip } from "@/features/enquiries/enquiry-owner-strip";
import { getEnquiryPageContext } from "@/lib/data/enquiries";
import { organisationMetrics } from "@/lib/domain/org-metrics";
import { listingIsOpen } from "@/lib/poster/poster-text";
import { getAuthContext } from "@/lib/data/query";
import { crewInvitesAvailable } from "@/lib/data/crew";
import { isFollowing } from "@/lib/data/network";
import { loadPostCardContexts } from "@/lib/data/post-cards";
import { isSaved, userCanManageOrganisation } from "@/lib/data/workspace";
import { asOrgRole, canEditOrganisation } from "@/lib/domain/org-permissions";
import { createServerSupabase } from "@/lib/supabase/server";
import type {
  GigPost,
  JobPost,
  NetworkProject,
  OrgCredential,
  OrgService,
  Organisation,
  Post,
  PublicProfile,
  ReviewRow,
} from "@/lib/types/identity";

export async function CompanyProfileView({
  org,
  tab = "overview",
  people,
  services,
  projects,
  jobs,
  gigs,
  reviews,
  credentials,
  posts,
  similar,
  unavailable = {},
}: {
  org: Organisation;
  tab?: string;
  people: PublicProfile[];
  services: OrgService[];
  projects: NetworkProject[];
  jobs: JobPost[];
  gigs: GigPost[];
  reviews: ReviewRow[];
  credentials: OrgCredential[];
  posts: Post[];
  similar: Organisation[];
  /**
   * Sections whose read failed. Their lists arrive empty, so each one renders a notice
   * with retry instead of its empty state, and no figure is derived from them.
   */
  unavailable?: OrgSectionFailures;
}) {
  const session = await getAuthContext();
  const [following, saved, canEdit, postContexts, enquiryContext] = await Promise.all([
    session.userId ? isFollowing(session.userId, { organisationId: org.id }) : false,
    session.userId ? isSaved(session.userId, "organisation", org.id) : false,
    userCanManageOrganisation(session.userId, org.id),
    loadPostCardContexts(posts.slice(0, ORGANISATION_POSTS_SHOWN), session.userId),
    // Requests (switch "company-enquiries"): who receives them, the viewer's open one, the reply time.
    getEnquiryPageContext({
      target: { kind: "organisation", id: org.id },
      viewerId: session.userId,
      viewerCity: session.profile?.city ?? null,
    }),
  ]);
  // Staff includes recruiters, who post jobs but cannot edit organisation details. The
  // checklist and "add contact" links lead to the edit form, so they need owner/admin.
  let canEditDetails = false;
  if (canEdit) {
    const supabase = await createServerSupabase();
    const role = supabase ? asOrgRole((await supabase.rpc("trust_org_role", { org_id: org.id })).data) : null;
    canEditDetails = canEditOrganisation(role);
  }
  // Owners and admins get the Team page (crew invites) once the switch is on and the migration is applied.
  const teamHref = canEditDetails && (await crewInvitesAvailable()) ? `/companies/${org.slug}/team` : null;
  // The organisation's own staff never get a "Request this vendor" button for their own services.
  const isStaff = canEdit || org.isOwner;
  const enquiry = enquiryButtonData(enquiryContext, { viewerId: session.userId, path: `/companies/${org.slug}`, staff: isStaff });
  const verifiedCredential = credentials.some((c) => c.verificationState === "verified");
  const metricsPartial = anySectionFailed(unavailable, ["people", "projects", "services", "reviews"]);
  const checklistPartial = anySectionFailed(unavailable, ["people", "projects", "services", "credentials"]);
  const rolesFailed = anySectionFailed(unavailable, ["jobs", "gigs"]);
  // With one of the two reads down, the roles that did load are still shown below the notice,
  // flagged partial so no "no open roles" claim or exact open count is made from half the data.
  const rolesLoaded = jobs.length + gigs.length > 0;
  const rolesNotice = rolesFailed ? (
    <SectionUnavailable
      what={unavailable.jobs && unavailable.gigs ? "jobs and gigs" : unavailable.jobs ? "job posts" : "gig posts"}
    />
  ) : null;
  const ledgerAnchor = businessPassportAnchor(org.id);
  const metrics = organisationMetrics({
    peopleCount: people.length,
    projects,
    services,
    reviewCount: reviews.length,
    foundedYear: org.foundedYear,
  }).map((metric) =>
    // The figure counts people who made their membership public, not headcount: the header
    // carries the organisation's own size band ("50-200"), and the two must not read as one fact.
    metric.id === "team" ? { ...metric, label: "Public team members" } : metric,
  );

  const tabs = [
    { value: "overview", label: "Overview" },
    { value: "services", label: "Services" },
    { value: "projects", label: "Projects" },
    { value: "people", label: "People" },
    { value: "credentials", label: "Credentials" },
    { value: "reviews", label: "Reviews" },
    { value: "jobs", label: "Jobs" },
    { value: "posts", label: "Posts" },
    { value: "about", label: "About" },
  ];
  const aboutBlock = org.about ? (
    <section
      className="rounded-lg border border-border bg-white p-3.5 sm:p-4"
      aria-labelledby={`org-about-${org.id}`}
    >
      <p className="type-micro text-brand">About</p>
      <h2 id={`org-about-${org.id}`} className="type-section mt-1 sm:text-xl">
        About {org.name}
      </h2>
      <ReadableText className="mt-2.5">{org.about}</ReadableText>
    </section>
  ) : (
    <EmptyState
      title="No overview yet"
      body={
        canEdit
          ? "Add a short overview of what this organisation does and where it works. It is the first thing visitors read."
          : "This organisation has not written an overview yet. Its services, projects and credentials below are shown as recorded."
      }
    />
  );

  return (
    <div className="content-wrap space-y-4 pb-8 sm:space-y-5 sm:pb-10">
      <CompanyHeader
        org={org}
        following={following}
        signedIn={Boolean(session.userId)}
        canEdit={canEdit}
        verifiedCredential={verifiedCredential}
        credentials={credentials}
        saved={saved}
        openRoles={jobs.filter((job) => listingIsOpen(job)).length + gigs.filter((gig) => listingIsOpen(gig)).length}
        credentialsUnavailable={Boolean(unavailable.credentials)}
        teamHref={teamHref}
        enquiry={enquiry}
        // The ledger sits on the overview tab of this page. A page opened on another tab
        // links to its Credentials tab instead, and says so.
        ledger={
          tab === "overview"
            ? { href: `#${ledgerAnchor}` }
            : { href: `/org/${org.slug}/credentials`, label: "Credentials" }
        }
      />
      {canEditDetails && !checklistPartial ? (
        <Feature flag="company-completeness-checklist">
          <CompanyCompletenessCard
            org={org}
            servicesCount={services.length}
            credentialsCount={credentials.length}
            projectsCount={projects.length}
            peopleCount={people.length}
            teamHref={teamHref}
          />
        </Feature>
      ) : null}
      {enquiryContext.owner !== undefined ? <EnquiryOwnerStrip stats={enquiryContext.owner} /> : null}
      <OrganisationMetricStrip metrics={metrics} partial={metricsPartial} />

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <CompanyTabs defaultValue={tab} anchorId={ledgerAnchor} anchorTab="overview">
            <TabsList className="sticky top-14 z-20 -mx-3 bg-background px-3 md:mx-0 md:px-0">
              {tabs.map((item) => (
                <TabsTrigger key={item.value} value={item.value} className="min-h-11 px-3.5">
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="overview" className="space-y-4 pb-4 sm:space-y-5 sm:pb-5">
              {aboutBlock}
              {rolesNotice}
              {!rolesFailed || rolesLoaded ? (
                <Feature flag="company-open-roles">
                  <CompanyOpenRolesSpotlight org={org} jobs={jobs} gigs={gigs} canEdit={canEdit} partial={rolesFailed} />
                </Feature>
              ) : null}
              {unavailable.projects ? (
                <SectionUnavailable what="projects" />
              ) : projects.length > 0 ? (
                <section className="space-y-2.5" aria-labelledby={`org-recent-projects-${org.id}`}>
                  <div>
                    <p className="type-micro text-brand">Projects</p>
                    <h2 id={`org-recent-projects-${org.id}`} className="type-section mt-1 sm:text-xl">
                      Recent projects
                    </h2>
                  </div>
                  <OrganisationProjectGrid projects={projects.slice(0, 2)} />
                </section>
              ) : canEdit ? (
                <EmptyState
                  title="No projects yet"
                  body="Verified project work will appear on this business passport when a project page names this organisation."
                />
              ) : null}
              <BusinessPassport org={org} credentials={credentials} unavailable={Boolean(unavailable.credentials)} />
            </TabsContent>
            <TabsContent value="posts" className="pb-5">
              {unavailable.posts ? (
                <SectionUnavailable what="posts" />
              ) : (
                <OrganisationPosts posts={posts} org={org} contexts={postContexts} />
              )}
            </TabsContent>
            <TabsContent value="about" className="pb-5">
              {aboutBlock}
            </TabsContent>
            <TabsContent value="services" className="pb-5">
              {unavailable.services ? (
                <SectionUnavailable what="services" />
              ) : (
                <ServiceCatalogue
                  services={services}
                  canEdit={isStaff}
                  organisationId={org.id}
                  organisationName={org.name}
                  signedIn={Boolean(session.userId)}
                  slug={org.slug}
                  enquiry={enquiry}
                />
              )}
            </TabsContent>
            <TabsContent value="projects" className="pb-5">
              {unavailable.projects ? <SectionUnavailable what="projects" /> : <OrganisationProjectGrid projects={projects} />}
            </TabsContent>
            <TabsContent value="people" className="pb-5">
              {unavailable.people ? (
                <SectionUnavailable what="people" />
              ) : (
                <OrganisationPeople people={people} inviteHref={teamHref} />
              )}
            </TabsContent>
            <TabsContent value="jobs" className="pb-5">
              <div className="space-y-4">
                {rolesNotice}
                {!rolesFailed || rolesLoaded ? (
                  <Feature
                    flag="company-open-roles"
                    fallback={<OrganisationJobs jobs={jobs} gigs={gigs} orgName={org.name} partial={rolesFailed} />}
                  >
                    <CompanyOpeningsTab org={org} jobs={jobs} gigs={gigs} canEdit={canEdit} partial={rolesFailed} />
                  </Feature>
                ) : null}
              </div>
            </TabsContent>
            <TabsContent value="credentials" className="pb-5">
              {unavailable.credentials ? (
                <SectionUnavailable what="credentials" />
              ) : (
                <OrganisationCredentials credentials={credentials} />
              )}
            </TabsContent>
            <TabsContent value="reviews" className="pb-5">
              {unavailable.reviews ? (
                <SectionUnavailable what="reviews" />
              ) : (
                <OrganisationReviews reviews={reviews} organisationId={org.id} canReview={Boolean(session.userId && !canEdit)} />
              )}
            </TabsContent>
          </CompanyTabs>
        </div>
        <OrganisationContact
          org={org}
          similar={similar}
          signedIn={Boolean(session.userId)}
          canEdit={canEdit}
          canEditDetails={canEditDetails}
          similarUnavailable={Boolean(unavailable.similar)}
          enquiry={enquiry}
        />
      </div>
    </div>
  );
}
