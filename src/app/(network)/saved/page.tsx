import { redirect } from "next/navigation";
import { CompanyCard, GigCard, JobCard, PersonCard, ProjectCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/section";
import { getAuthContext } from "@/lib/data/query";
import { hydrateSavedGigs, hydrateSavedJobs, hydrateSavedOrgs, hydrateSavedPeople, hydrateSavedProjects, listSavedItems } from "@/lib/data/workspace";

export default async function SavedPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/saved");
  const saved = await listSavedItems(session.userId);
  const [jobs, gigs, orgs, people, projects] = await Promise.all([
    hydrateSavedJobs(saved.data),
    hydrateSavedGigs(saved.data),
    hydrateSavedOrgs(saved.data),
    hydrateSavedPeople(saved.data),
    hydrateSavedProjects(saved.data),
  ]);
  const empty = jobs.length === 0 && gigs.length === 0 && orgs.length === 0 && people.length === 0 && projects.length === 0;
  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Saved"
        body="People, organisations, projects, jobs and gigs you bookmark stay on this account."
      />
      {empty ? (
        <EmptyState
          title="Nothing saved yet"
          body="People, brands, jobs, gigs and projects you save are stored on your account and listed here."
        />
      ) : (
        <Tabs defaultValue={people.length ? "people" : orgs.length ? "organisations" : projects.length ? "projects" : jobs.length ? "jobs" : "gigs"}>
          <TabsList>
            <TabsTrigger value="people">People ({people.length})</TabsTrigger>
            <TabsTrigger value="organisations">Organisations ({orgs.length})</TabsTrigger>
            <TabsTrigger value="projects">Projects ({projects.length})</TabsTrigger>
            <TabsTrigger value="jobs">Jobs ({jobs.length})</TabsTrigger>
            <TabsTrigger value="gigs">Gigs ({gigs.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="people">
            {people.length === 0 ? (
              <EmptyState title="No saved people" body="Save a professional passport to keep it here." />
            ) : (
              <DirectoryList>
                {people.map((person) => (
                  <DirectoryListItem key={person.id}>
                    <PersonCard profile={person} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </TabsContent>
          <TabsContent value="organisations">
            {orgs.length === 0 ? (
              <EmptyState title="No saved organisations" body="Save a company or brand passport to keep it here." />
            ) : (
              <DirectoryList>
                {orgs.map((org) => (
                  <DirectoryListItem key={org.id}>
                    <CompanyCard org={org} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </TabsContent>
          <TabsContent value="projects">
            {projects.length === 0 ? (
              <EmptyState title="No saved projects" body="Save a project to keep the evidence trail here." />
            ) : (
              <DirectoryList>
                {projects.map((project) => (
                  <DirectoryListItem key={project.id}>
                    <ProjectCard project={project} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </TabsContent>
          <TabsContent value="jobs">
            {jobs.length === 0 ? (
              <EmptyState title="No saved jobs" body="Save a role while you compare opportunities." />
            ) : (
              <DirectoryList>
                {jobs.map((job) => (
                  <DirectoryListItem key={job.id}>
                    <JobCard job={job} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </TabsContent>
          <TabsContent value="gigs">
            {gigs.length === 0 ? (
              <EmptyState title="No saved gigs" body="Save a shift or site gig to return to it later." />
            ) : (
              <DirectoryList>
                {gigs.map((gig) => (
                  <DirectoryListItem key={gig.id}>
                    <GigCard gig={gig} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
