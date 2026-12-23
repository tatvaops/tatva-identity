import type { ReactNode } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/states/empty-state";
import { listPageHref } from "@/components/layout/page-count";
import { PageNav } from "@/components/layout/page-nav";
import { DirectoryHead, DirectoryToolbar, ResultLine } from "@/features/identiti/directory-kit";
import { DIRECTORY_TEXT_LINK, countLabel, liveCountLead, meaningfulSummary } from "@/features/identiti/directory-shared";
import { leadFeature } from "@/features/identiti/org-card";
import { PROJECT_GRID, ProjectCard, photoFirst, type ProjectCardOrganisation } from "@/features/projects/project-card";
import { isDemoRecordId, withoutDemoNote } from "@/lib/domain/demo";
import { PROJECT_STATUSES, projectStatusLabel, type ProjectDirectoryStatus } from "@/lib/domain/project-directory";
import { hasMorePages } from "@/lib/data/query";
import type { NetworkProject } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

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
  liveCount = null,
  organisations = {},
  notice = null,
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
  /** Live (non-demonstration) projects on the network, for the unscoped masthead. Null when unknown or not read. */
  liveCount?: number | null;
  /** Public name and logo of the organisations named on these projects, keyed by organisation id. */
  organisations?: Record<string, { name: string; logoPath?: string | null }>;
  /** Shown in place of the list when it could not be read; the heading and filters stay. */
  notice?: ReactNode;
  unavailable?: boolean;
}>) {
  const title = brandName ? `${brandName} projects` : "Projects";
  const filtered = Boolean(query || city || projectType || status);
  const pastEnd = paging.page > 1 && projects.length === 0 && !brandMissing && !unavailable;
  const all = typeof paging.total === "number" ? paging.total : projects.length;
  const filters = { q: query, city, type: projectType, status, brand: brandSlug };
  // Clearing the filters keeps the brand: it is the scope of the page, not a filter.
  const base = listPageHref("/projects", { brand: brandSlug });
  // The brand is a scope set by the link that led here; the toolbar lists the filters themselves.
  const chips: Array<[string, string]> = brandName ? [["Brand", brandName]] : [];
  const count = all > 0 && !filtered && !brandMissing ? countLabel(all, "project", "projects") : null;
  // The unscoped masthead states the network's size from live rows only: paging.total counts demonstration projects too.
  // The projects the result line counts, less the live ones: the Demo ones listed beside them, named so the numbers agree.
  const demoListed = typeof liveCount === "number" && typeof paging.total === "number" ? paging.total - liveCount : null;
  const liveLead =
    brandName || filtered || brandMissing || unavailable
      ? null
      : liveCountLead(liveCount, "project", projects.some((project) => isDemoRecordId(project.id)), demoListed);
  // Cards show a Verified chip only on projects the Tatva team checked, so the lead does not promise a status on each.
  const body = brandName
    ? `${count ? `${count} naming` : "Work naming"} this brand as client or main contractor. Weekly site diaries are kept separately under Site journals.`
    : "Delivered work published by organisations, each with its city, type and stage. Projects the Tatva team has checked carry a Verified label. Weekly site diaries are kept separately under Site journals.";
  const first = (paging.page - 1) * paging.pageSize + 1;
  const last = (paging.page - 1) * paging.pageSize + projects.length;
  const summary = brandMissing
    ? "No brand match"
    : projects.length === 0
      ? "No projects match"
      : all > projects.length
        ? `Showing ${first}–${last} of ${countLabel(all, "project", "projects")}`
        : `Showing ${countLabel(all, "project", "projects")}`;

  // Photo cards lead one shared grid; the first widens when they would leave a gap in the row.
  const groups = photoFirst(projects);
  const lead = leadFeature(groups.withPhoto.length);

  function organisationFor(project: NetworkProject): ProjectCardOrganisation | null {
    const contractor = project.mainContractorId ? organisations[project.mainContractorId] : undefined;
    if (contractor) return { ...contractor, role: "Delivered by" };
    const client = project.clientOrganisationId ? organisations[project.clientOrganisationId] : undefined;
    return client ? { ...client, role: "Client" } : null;
  }

  return (
    <div className="min-w-0">
      <DirectoryHead
        eyebrow="Proof of work"
        title={title}
        count={liveLead}
        body={<span className="tabular-nums">{body}</span>}
        action={
          <Link
            href="/journals"
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-white px-4 text-sm font-medium text-foreground transition-colors duration-150 ease-out hover:border-border-strong hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:h-10"
          >
            Site journals
          </Link>
        }
      />

      {brandMissing ? null : (
        <DirectoryToolbar
          path="/projects"
          label="Filter projects"
          className="mb-4"
          hidden={{ brand: brandSlug }}
          // Short enough for the phone field beside the Filters button (360px up); the label says "Search projects".
          search={{ name: "q", label: "Search projects", value: query, placeholder: "Name, city or summary" }}
          selects={[
            {
              name: "status",
              label: "Status",
              value: status,
              anyLabel: "Any status",
              options: PROJECT_STATUSES.map((value) => [value, projectStatusLabel(value)] as const),
            },
          ]}
          texts={[
            { name: "city", label: "City", value: city, placeholder: "City" },
            { name: "type", label: "Project type", short: "Type", value: projectType, placeholder: "Type, e.g. villa" },
          ]}
        />
      )}

      {notice}
      {/* Past the last page projects may well match, so "No projects match" would be wrong there. */}
      {!unavailable && !pastEnd && (projects.length > 0 || chips.length > 0 || filtered) ? (
        <ResultLine summary={summary} chips={chips}>
          {brandSlug ? (
            <Link href="/projects" className={DIRECTORY_TEXT_LINK}>
              All projects
            </Link>
          ) : null}
        </ResultLine>
      ) : null}

      {unavailable ? null : brandMissing ? (
        <EmptyState
          title="That brand is not on IDENTITI"
          body="The brand in this link was not found. Browse the full project directory instead."
          action={
            <Link href="/projects" className={DIRECTORY_TEXT_LINK}>
              All projects
            </Link>
          }
        />
      ) : pastEnd ? (
        <EmptyState
          title="No more projects on this page"
          body="This is past the end of the list. Go back to the first page or change the filters."
          action={
            <Link href={listPageHref("/projects", filters)} className={DIRECTORY_TEXT_LINK}>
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
            filtered ? (
              <Link href={base} className={DIRECTORY_TEXT_LINK}>
                Clear filters
              </Link>
            ) : (
              <Link href="/journals" className={DIRECTORY_TEXT_LINK}>
                Browse site journals
              </Link>
            )
          }
        />
      ) : (
        <ul aria-label="Projects" className={PROJECT_GRID}>
          {groups.ordered.map((project, index) => (
            <li key={project.id} className={cn("min-w-0", index === 0 ? lead.span : "")}>
              <ProjectCard
                project={{ ...project, summary: withoutDemoNote(project.id, meaningfulSummary(project.summary)) }}
                organisation={organisationFor(project)}
                feature={index === 0 ? lead.mode : "none"}
              />
            </li>
          ))}
        </ul>
      )}
      {brandMissing || unavailable ? null : (
        <PageNav
          path="/projects"
          page={paging.page}
          total={paging.total}
          pageSize={paging.pageSize}
          hasMore={hasMorePages({
            page: paging.page,
            pageSize: paging.pageSize,
            total: paging.total,
            received: projects.length,
          })}
          params={filters}
        />
      )}
    </div>
  );
}
