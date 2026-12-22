import { redirect } from "next/navigation";
import Link from "next/link";
import { CompanyCard, GigCard, JobCard, PersonCard, ProjectCard, publicCardFacts } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/section";
import { getAuthContext } from "@/lib/data/query";
import { hydrateSavedGigs, hydrateSavedJobs, hydrateSavedOrgs, hydrateSavedPeople, hydrateSavedProjects, listSavedItems } from "@/lib/data/workspace";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SavedBoard, type SavedBoardRow } from "@/features/network/saved-board";
import type { SavedKind } from "@/lib/domain/network-ui-list";

function joinText(values: Array<string | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export default async function SavedPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/saved");
  const saved = await listSavedItems(session.userId);
  const [jobs, gigs, orgs, people, projects, boardOn] = await Promise.all([
    hydrateSavedJobs(saved.data),
    hydrateSavedGigs(saved.data),
    hydrateSavedOrgs(saved.data),
    hydrateSavedPeople(saved.data),
    hydrateSavedProjects(saved.data),
    isFeatureEnabled("messaging-saved-board"),
  ]);
  const empty = jobs.length === 0 && gigs.length === 0 && orgs.length === 0 && people.length === 0 && projects.length === 0;

  // messaging-saved-board: one list across types, keyed to when each item was saved.
  const savedAt = new Map(saved.data.map((item) => [`${item.entityKind}:${item.entityId}`, item.createdAt]));
  const row = (kind: SavedKind, id: string, name: string, searchText: string, node: React.ReactNode): SavedBoardRow => ({
    kind,
    id,
    name,
    searchText,
    savedAt: savedAt.get(`${kind}:${id}`) ?? "",
    node,
  });
  const boardRows: SavedBoardRow[] = boardOn
    ? [
        ...people.map((p) => {
          const facts = publicCardFacts(p);
          return row("profile", p.id, p.fullName, joinText([p.headline, facts.city, facts.trade]), <PersonCard profile={p} />);
        }),
        ...orgs.map((o) => row("organisation", o.id, o.name, joinText([o.tagline, o.industry, o.city]), <CompanyCard org={o} />)),
        ...projects.map((p) => row("project", p.id, p.name, joinText([p.summary, p.type, p.city]), <ProjectCard project={p} />)),
        ...jobs.map((j) => row("job", j.id, j.title, joinText([j.city, j.experienceLabel]), <JobCard job={j} />)),
        ...gigs.map((g) => row("gig", g.id, g.title, joinText([g.siteName, g.trade, g.shiftLabel]), <GigCard gig={g} />)),
      ]
    : [];
  return (
    <div>
      <PageHeader
        eyebrow="IDENTITI"
        title="Saved"
        body="People, organisations, projects, jobs and gigs you bookmark stay on this account."
      />
      {empty ? (
        <EmptyState
          title="Nothing saved yet"
          body="Bookmark people, brands, jobs, gigs, or projects — they stay on this account."
          action={
            <div className="flex flex-wrap gap-x-4">
              <Link
                href="/people"
                className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
              >
                Browse professionals
              </Link>
              <Link
                href="/jobs"
                className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
              >
                Find jobs
              </Link>
            </div>
          }
        />
      ) : boardOn ? (
        <SavedBoard rows={boardRows} />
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
