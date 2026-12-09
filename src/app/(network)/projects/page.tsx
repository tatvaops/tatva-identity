import { ProjectCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { getIdentitiBrand, listIdentitiProjects } from "@/lib/data/identiti";
import { listProjects } from "@/lib/data/network";
import type { NetworkProject } from "@/lib/types/identity";

export const revalidate = 60;

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string }>;
}) {
  const { brand: brandSlug } = await searchParams;
  const brand = brandSlug ? await getIdentitiBrand(brandSlug) : null;
  const all = await listProjects();
  const brandProjects = brand?.data ? await listIdentitiProjects(brand.data.id) : [];
  const projects: NetworkProject[] = brand?.data
    ? all.data.filter((project) => brandProjects.some((row) => row.id === project.id))
    : all.data;
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title={brand?.data ? `${brand.data.name} projects` : "Projects"}
        body={
          brand?.data
            ? "Work this brand is named on as client or main contractor."
            : "Verified project identity. Weekly field diaries live under Site journals."
        }
      />
      <QueryNotice configured={all.meta.configured} error={all.meta.error ?? brand?.meta.error ?? null} />
      {projects.length === 0 ? (
        <EmptyState title="No projects yet" body="Public projects appear when organisations publish delivered work." />
      ) : (
        <DirectoryList>
          {projects.map((p) => (
            <DirectoryListItem key={p.id}>
              <ProjectCard project={p} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </div>
  );
}
