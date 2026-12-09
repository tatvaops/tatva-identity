import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { ReadableText } from "@/features/identiti/identiti-chrome";
import { BusinessPassport, OrganisationMetricStrip } from "@/features/company/business-passport";
import {
  CompanyHeader,
  OrganisationContact,
  OrganisationCredentials,
  OrganisationJobs,
  OrganisationPeople,
  OrganisationPosts,
  OrganisationProjectGrid,
  OrganisationReviews,
  ServiceCatalogue,
} from "@/features/company/company-sections";
import { organisationMetrics } from "@/lib/domain/org-metrics";
import { getAuthContext } from "@/lib/data/query";
import { isFollowing } from "@/lib/data/network";
import { isSaved, userCanManageOrganisation } from "@/lib/data/workspace";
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
}) {
  const session = await getAuthContext();
  const following = session.userId ? await isFollowing(session.userId, { organisationId: org.id }) : false;
  const saved = session.userId ? await isSaved(session.userId, "organisation", org.id) : false;
  const canEdit = await userCanManageOrganisation(session.userId, org.id);
  const verifiedCredential = credentials.some((c) => c.verificationState === "verified");
  const metrics = organisationMetrics({
    peopleCount: people.length,
    projects,
    services,
    reviewCount: reviews.length,
    foundedYear: org.foundedYear,
  });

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
    <div className="content-wrap space-y-4 pb-10 sm:space-y-5 sm:pb-12">
      <CompanyHeader
        org={org}
        following={following}
        signedIn={Boolean(session.userId)}
        canEdit={canEdit}
        verifiedCredential={verifiedCredential}
        saved={saved}
      />
      <OrganisationMetricStrip metrics={metrics} />

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <Tabs defaultValue={tab}>
            <TabsList className="sticky top-14 z-20 -mx-3 bg-background px-3 md:mx-0 md:px-0">
              {tabs.map((item) => (
                <TabsTrigger key={item.value} value={item.value} className="min-h-11 px-3.5">
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="overview" className="space-y-4 pb-4 sm:space-y-5 sm:pb-5">
              {aboutBlock}
              <BusinessPassport org={org} credentials={credentials} />
              {projects.slice(0, 2).length > 0 ? (
                <section className="space-y-3" aria-labelledby={`org-recent-projects-${org.id}`}>
                  <h2 id={`org-recent-projects-${org.id}`} className="type-micro">
                    Recent projects
                  </h2>
                  <OrganisationProjectGrid projects={projects.slice(0, 2)} />
                </section>
              ) : (
                <EmptyState
                  title="No projects yet"
                  body="Verified project work will appear on this business passport when a project page names this organisation."
                />
              )}
            </TabsContent>
            <TabsContent value="posts" className="pb-5">
              <OrganisationPosts posts={posts} orgName={org.name} />
            </TabsContent>
            <TabsContent value="about" className="pb-5">
              {aboutBlock}
            </TabsContent>
            <TabsContent value="services" className="pb-5">
              <ServiceCatalogue
                services={services}
                canEdit={canEdit}
                organisationId={org.id}
                organisationName={org.name}
                signedIn={Boolean(session.userId)}
                slug={org.slug}
              />
            </TabsContent>
            <TabsContent value="projects" className="pb-5">
              <OrganisationProjectGrid projects={projects} />
            </TabsContent>
            <TabsContent value="people" className="pb-5">
              <OrganisationPeople people={people} />
            </TabsContent>
            <TabsContent value="jobs" className="pb-5">
              <OrganisationJobs jobs={jobs} gigs={gigs} orgName={org.name} />
            </TabsContent>
            <TabsContent value="credentials" className="pb-5">
              <OrganisationCredentials credentials={credentials} />
            </TabsContent>
            <TabsContent value="reviews" className="pb-5">
              <OrganisationReviews reviews={reviews} organisationId={org.id} canReview={Boolean(session.userId && !canEdit)} />
            </TabsContent>
          </Tabs>
        </div>
        <OrganisationContact org={org} similar={similar} signedIn={Boolean(session.userId)} />
      </div>
    </div>
  );
}
