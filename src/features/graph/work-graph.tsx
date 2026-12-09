import Link from "next/link";
import { PersonCard, ProjectCard, CompanyCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { WorkGraphCanvas } from "@/features/graph/work-graph-canvas";
import type { NetworkProject, Organisation, PublicProfile } from "@/lib/types/identity";

export function WorkGraphView({
  self,
  workedWith,
  colleagues,
  organisations,
  projects,
}: {
  self?: PublicProfile | null;
  workedWith: PublicProfile[];
  colleagues: PublicProfile[];
  organisations: Organisation[];
  projects: NetworkProject[];
}) {
  const empty = workedWith.length + colleagues.length + organisations.length + projects.length === 0;
  if (empty) {
    return (
      <EmptyState
        title="No work graph yet"
        body="Public links to people, organisations, and projects appear here — nothing is invented."
      />
    );
  }
  const canvasPeople = [...workedWith];
  for (const person of colleagues) {
    if (!canvasPeople.some((row) => row.id === person.id)) canvasPeople.push(person);
  }
  return (
    <div className="space-y-4 sm:space-y-5">
      <p className="text-sm leading-6 text-text-secondary">
        This graph is built from opted-in project contributors and public organisation membership. It is not a popularity
        score.
      </p>
      {self ? (
        <WorkGraphCanvas
          self={self}
          workedWith={canvasPeople}
          organisations={organisations}
          projects={projects}
        />
      ) : null}
      {workedWith.length > 0 && (
        <section>
          <h2 className="type-micro mb-2">Worked with</h2>
          <DirectoryList>
            {workedWith.map((person) => (
              <DirectoryListItem key={person.id}>
                <PersonCard profile={person} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      )}
      {colleagues.length > 0 && (
        <section>
          <h2 className="type-micro mb-2">Shared organisation</h2>
          <DirectoryList>
            {colleagues.map((person) => (
              <DirectoryListItem key={person.id}>
                <PersonCard profile={person} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      )}
      {organisations.length > 0 && (
        <section>
          <h2 className="type-micro mb-2">Organisations</h2>
          <DirectoryList>
            {organisations.map((org) => (
              <DirectoryListItem key={org.id}>
                <CompanyCard org={org} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      )}
      {projects.length > 0 && (
        <section>
          <h2 className="type-micro mb-2">Projects</h2>
          <DirectoryList>
            {projects.map((project) => (
              <DirectoryListItem key={project.id}>
                <ProjectCard project={project} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      )}
      <p className="rounded-lg border border-border bg-white px-3.5 py-3 text-sm text-muted-foreground sm:px-4 sm:py-3.5">
        Relationship map: person ↔ project ↔ organisation. Open any row for the public record.{" "}
        <Link className="font-medium text-brand underline-offset-4 hover:underline" href="/network">
          Back to network
        </Link>
      </p>
    </div>
  );
}
