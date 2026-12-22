import Link from "next/link";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { DIRECTORY_STRETCH } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { FilterDrawer } from "@/components/layout/filter-drawer";
import { PageNav } from "@/components/layout/page-nav";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PassportDirectoryHero } from "@/features/identiti/people-directory";
import { PROJECT_STATUSES, projectStatusLabel, type ProjectDirectoryStatus } from "@/lib/domain/project-directory";
import { hueFromId } from "@/lib/domain/passport-strength";
import { hasMorePages } from "@/lib/data/query";
import { cn } from "@/lib/utils";
import type { NetworkProject } from "@/lib/types/identity";

const fieldLabel = "text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground";

function ProjectFilters({
  query,
  city,
  projectType,
  status,
  brand,
}: Readonly<{
  query?: string;
  city?: string;
  projectType?: string;
  status?: ProjectDirectoryStatus;
  brand?: string;
}>) {
  return (
    <form className="space-y-4" method="get">
      {brand ? <input type="hidden" name="brand" value={brand} /> : null}
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>Project</span>
        <Input name="q" defaultValue={query} placeholder="Name, city or summary" className="h-11 lg:h-10" />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>City</span>
        <Input name="city" defaultValue={city} placeholder="City" className="h-11 lg:h-10" />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>Type</span>
        <Input name="type" defaultValue={projectType} placeholder="Fit-out, plant, interiors" className="h-11 lg:h-10" />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>Status</span>
        <select
          name="status"
          defaultValue={status ?? ""}
          className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10"
        >
          <option value="">Any status</option>
          {PROJECT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {projectStatusLabel(value)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="pressable h-11 w-full rounded-full bg-brand text-sm font-medium text-primary-foreground shadow-[var(--shadow-cta)] hover:bg-brand-hover lg:h-10"
      >
        Apply filters
      </button>
    </form>
  );
}

export function ProjectDirectory({
  projects,
  query,
  city,
  projectType,
  status,
  brandSlug,
  brandName,
  brandMissing = false,
  paging,
  unavailable = false,
}: Readonly<{
  projects: NetworkProject[];
  query?: string;
  city?: string;
  projectType?: string;
  status?: ProjectDirectoryStatus;
  brandSlug?: string;
  brandName?: string;
  brandMissing?: boolean;
  paging: { page: number; pageSize: number; total?: number };
  unavailable?: boolean;
}>) {
  const title = brandName ? `${brandName} projects` : "Projects";
  const body = brandName
    ? "Work this brand is named on as client or main contractor. Weekly diaries stay under Site journals."
    : "Delivered work with city, type and a verification label. Weekly field diaries live under Site journals.";
  const filtered = Boolean(query || city || projectType || status);
  const pastEnd = paging.page > 1 && projects.length === 0 && !brandMissing;
  const all = typeof paging.total === "number" ? paging.total : projects.length;
  const chips: Array<[string, string]> = [
    ["Search", query],
    ["City", city],
    ["Type", projectType],
    ["Status", status ? projectStatusLabel(status) : undefined],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

  return (
    <div className="min-w-0">
      <PassportDirectoryHero micro="Projects" title={title} body={body} />
      <div className="grid min-w-0 gap-x-6 gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-y-5">
        <header className="min-w-0 lg:col-span-2">
          {projects.length > 0 || chips.length > 0 || brandName ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              <p className="type-meta">
                {paging.page > 1 ? `Page ${paging.page} · ` : ""}
                {brandMissing
                  ? "No brand match"
                  : `${all > projects.length ? `Showing ${projects.length} of ${all} ` : `Showing ${projects.length} `}${all === 1 ? "project" : "projects"}`}
                {chips.length > 0 ? " for" : ""}
              </p>
              {brandName ? (
                <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-sm border border-border bg-white px-2 py-0.5 text-xs text-text-secondary">
                  <span className="text-muted-foreground">Brand:</span>
                  <span className="truncate font-medium text-foreground">{brandName}</span>
                </span>
              ) : null}
              {chips.map(([label, value]) => (
                <span
                  key={label}
                  className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-sm border border-border bg-white px-2 py-0.5 text-xs text-text-secondary"
                >
                  <span className="text-muted-foreground">{label}:</span>
                  <span className="truncate font-medium text-foreground">{value}</span>
                </span>
              ))}
              {chips.length > 0 ? (
                <Link
                  href={brandSlug ? `/projects?brand=${encodeURIComponent(brandSlug)}` : "/projects"}
                  className="inline-flex min-h-11 items-center text-xs font-medium text-brand hover:underline sm:min-h-0"
                >
                  Clear filters
                </Link>
              ) : null}
              {brandSlug ? (
                <Link
                  href="/projects"
                  className="inline-flex min-h-11 items-center text-xs font-medium text-brand hover:underline sm:min-h-0"
                >
                  All projects
                </Link>
              ) : null}
            </div>
          ) : null}
        </header>
        <FilterDrawer title="Filters">
          <div className="h-fit rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:p-4">
            <ProjectFilters query={query} city={city} projectType={projectType} status={status} brand={brandSlug} />
          </div>
        </FilterDrawer>
        <div className="min-w-0">
          {unavailable ? (
            <EmptyState
              title="Projects could not be loaded"
              body="The directory is unavailable right now. Try again in a moment."
              action={
                <Link href="/projects" className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
                  Reload projects
                </Link>
              }
            />
          ) : brandMissing ? (
            <EmptyState
              title="That brand is not on IDENTITI"
              body="The brand in this link was not found. Browse the full project directory instead."
              action={
                <Link href="/projects" className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
                  All projects
                </Link>
              }
            />
          ) : pastEnd ? (
            <EmptyState
              title="No more projects on this page"
              body="Past the end of the list — go to the first page or change filters."
              action={
                <Link
                  href={brandSlug ? `/projects?brand=${encodeURIComponent(brandSlug)}` : "/projects"}
                  className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                >
                  First page
                </Link>
              }
            />
          ) : projects.length === 0 ? (
            <EmptyState
              title={filtered || brandName ? "No matching projects" : "No projects yet"}
              body={
                filtered || brandName
                  ? "Nothing published matches these filters. Try another city, type or status."
                  : "Public projects appear when organisations publish delivered work. Site journals are a separate diary."
              }
              action={
                <Link href="/journals" className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
                  Browse site journals
                </Link>
              }
            />
          ) : (
            <ul aria-label="Projects" className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5 xl:grid-cols-3 2xl:grid-cols-4">
              {projects.map((project) => (
                <li key={project.id} className="min-w-0">
                  <ProjectTile project={project} />
                </li>
              ))}
            </ul>
          )}
          {brandMissing ? null : (
            <PageNav
              path="/projects"
              page={paging.page}
              total={paging.total}
              hasMore={hasMorePages({
                page: paging.page,
                pageSize: paging.pageSize,
                total: paging.total,
                received: projects.length,
              })}
              params={{ q: query, city, type: projectType, status, brand: brandSlug }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ProjectTile({ project }: Readonly<{ project: NetworkProject }>) {
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  const hue = hueFromId(project.id);
  const facts = [place, project.valueLabel, project.durationLabel].filter((item): item is string => Boolean(item));
  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-card)] transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-[var(--shadow-md)]">
      <PhotoFrame
        src={project.coverImageUrl}
        alt=""
        className="aspect-[16/9] w-full"
        fallbackLabel={project.city || project.name}
        fallbackHue={hue}
      />
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="mb-2 flex flex-wrap gap-1.5">
          <DemoBadge id={project.id} />
          <Badge variant="muted">{projectStatusLabel(project.status)}</Badge>
          {project.verified ? <Badge variant="verify">Verified</Badge> : null}
          {project.type ? <Badge variant="outline">{project.type}</Badge> : null}
        </div>
        <h2 className="min-w-0">
          <Link
            href={`/projects/${project.slug}`}
            className={cn(DIRECTORY_STRETCH, "line-clamp-2 font-display text-lg font-medium leading-tight text-foreground group-hover:text-brand")}
          >
            {project.name}
          </Link>
        </h2>
        {facts.length > 0 ? <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{facts.join(" · ")}</p> : null}
      </div>
    </article>
  );
}
