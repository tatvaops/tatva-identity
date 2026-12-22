import Link from "next/link";
import type { ReactNode } from "react";
import { CareerJobRow, GigCard, JobCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { FilterDrawer } from "@/components/layout/filter-drawer";
import { PageNav } from "@/components/layout/page-nav";
import { Input } from "@/components/ui/input";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { getOrganisationsByIds, listGigs, listJobs } from "@/lib/data/network";
import { comparisonForListing, loadViewerOpening } from "@/lib/data/opening-context";
import { hardDirectoryError } from "@/lib/data/query";
import { pageSkillOverlapSummary } from "@/lib/domain/opening-fit";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import { RecentOpenings } from "@/features/jobs/recent-openings";

const PAGE_SIZE = 24;

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";
const SUBMIT_CLASS =
  "pressable inline-flex h-11 w-full items-center justify-center rounded-md bg-brand text-sm font-medium text-primary-foreground hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:h-10";
const LINK_CLASS =
  "inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

function FilterPanel({
  title,
  intro,
  children,
}: Readonly<{ title: string; intro: ReactNode; children: ReactNode }>) {
  return (
    <form method="get" className="h-fit space-y-3.5 rounded-2xl border border-border bg-white p-3.5 text-sm shadow-[var(--shadow-xs)] sm:space-y-4 sm:p-4">
      <div>
        <p className="type-card text-foreground">{title}</p>
        <div className="mt-1 space-y-1 leading-6 text-muted-foreground sm:mt-1.5 sm:space-y-1.5">{intro}</div>
      </div>
      {children}
    </form>
  );
}

function FilterField({ id, label, children }: Readonly<{ id: string; label: string; children: ReactNode }>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Summary line above results: which filters are applied, with a way to clear them. */
function ActiveFilters({ items, clearHref }: Readonly<{ items: (string | undefined)[]; clearHref: string }>) {
  const visible = items.filter((item): item is string => Boolean(item && item.trim()));
  if (visible.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="min-w-0 text-sm text-text-secondary">
        Filtered by <span className="font-medium text-foreground">{visible.join(" · ")}</span>
      </p>
      <Link href={clearHref} className={LINK_CLASS}>
        Clear filters
      </Link>
    </div>
  );
}

export async function JobsView({
  city,
  employmentType,
  query,
  easyApply = false,
  page = 1,
  basePath = "/jobs",
}: Readonly<{
  city?: string;
  employmentType?: string;
  query?: string;
  easyApply?: boolean;
  page?: number;
  basePath?: "/jobs" | "/careers";
}>) {
  const [jobs, viewer] = await Promise.all([
    listJobs({ city, employmentType, query, easyApply }, { page, pageSize: PAGE_SIZE }),
    loadViewerOpening(),
  ]);
  const orgRows = await getOrganisationsByIds(jobs.data.map((j) => j.organisationId));
  const orgById = new Map(orgRows.map((org) => [org.id, org]));
  const isCareers = basePath === "/careers";
  const filtered = Boolean(city?.trim() || employmentType || query?.trim() || easyApply);
  const overlaps = jobs.data.map(
    (job) => comparisonForListing(viewer, { labels: job.skills, place: job.city }).sharedLabels,
  );
  const showFit =
    viewer.signedIn && viewer.hasProfile && viewer.skillsKnown && viewer.skills.length > 0 && jobs.data.length > 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-5">
      <FilterDrawer title="Filters">
        <FilterPanel
          title={isCareers ? "Careers" : "Jobs"}
          intro={
            <p>
              {isCareers
                ? "Open roles across the network. Share the apply link from the job page."
                : "Permanent and contract roles — not the same as gigs."}
            </p>
          }
        >
          <FilterField id="job-query" label="Role">
            <Input id="job-query" name="q" defaultValue={query} placeholder="Title or city" className="h-11 sm:h-10" />
          </FilterField>
          <FilterField id="job-city" label="City">
            <Input id="job-city" name="city" defaultValue={city} placeholder="Any city" className="h-11 sm:h-10" />
          </FilterField>
          <FilterField id="job-type" label="Employment type">
            <select id="job-type" name="type" defaultValue={employmentType} className={SELECT_CLASS}>
              <option value="">Any type</option>
              <option value="permanent">Permanent</option>
              <option value="contract">Contract</option>
              <option value="part_time">Part time</option>
              <option value="temporary">Temporary</option>
              <option value="internship">Internship</option>
            </select>
          </FilterField>
          <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
            <input type="checkbox" name="easy" value="1" defaultChecked={easyApply} className="size-4 accent-brand" />
            Easy apply only
          </label>
          <button type="submit" className={SUBMIT_CLASS}>
            Apply filters
          </button>
        </FilterPanel>
      </FilterDrawer>
      <div className="min-w-0 space-y-3">
        <QueryNotice configured={jobs.meta.configured} error={hardDirectoryError(jobs.meta, jobs.data.length)} />
        <RecentOpenings />
        <ActiveFilters
          items={[
            query,
            city,
            employmentType ? employmentTypeLabel(employmentType) : undefined,
            easyApply ? "Easy apply" : undefined,
          ]}
          clearHref={basePath}
        />
        {showFit ? (
          <p className="text-sm leading-6 text-text-secondary">{pageSkillOverlapSummary(overlaps.map((labels) => labels.length), "role")}</p>
        ) : null}
        {hardDirectoryError(jobs.meta, jobs.data.length) ? null : jobs.data.length === 0 ? (
          filtered ? (
            <EmptyState
              title="No roles match"
              body="Nothing open matches this city or employment type. Clear filters to see every open role."
              action={
                <Link href={basePath} className={LINK_CLASS}>
                  Show all roles
                </Link>
              }
            />
          ) : (
            <EmptyState
              title={isCareers ? "No open careers yet" : "No jobs yet"}
              body={
                isCareers
                  ? "Roles published from a business passport appear here with a shareable apply link."
                  : "Permanent and contract roles from business passports list here as soon as one is posted."
              }
              action={
                <Link href="/gigs" className={LINK_CLASS}>
                  Browse gigs
                </Link>
              }
            />
          )
        ) : isCareers ? (
          <div className="grid gap-3">
            {jobs.data.map((j, i) => (
              <CareerJobRow
                key={j.id}
                job={j}
                organisationName={orgById.get(j.organisationId)?.name}
                hrefBase="/careers"
                sharedSkills={overlaps[i] ?? []}
              />
            ))}
          </div>
        ) : (
          <DirectoryList>
            {jobs.data.map((j, i) => (
              <DirectoryListItem key={j.id}>
                <JobCard
                  job={j}
                  organisationName={orgById.get(j.organisationId)?.name}
                  hrefBase="/jobs"
                  sharedSkills={overlaps[i] ?? []}
                />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
        <PageNav
          path={basePath}
          page={page}
          hasMore={jobs.data.length === PAGE_SIZE}
          params={{ city, type: employmentType, q: query, easy: easyApply ? "1" : undefined }}
        />
      </div>
    </div>
  );
}

export async function GigsView({
  city,
  trade,
  query,
  page = 1,
}: {
  city?: string;
  trade?: string;
  query?: string;
  page?: number;
}) {
  const [gigs, viewer] = await Promise.all([
    listGigs({ city, trade, query }, { page, pageSize: PAGE_SIZE }),
    loadViewerOpening(),
  ]);
  const orgRows = await getOrganisationsByIds(gigs.data.map((g) => g.organisationId));
  const orgById = new Map(orgRows.map((org) => [org.id, org]));
  const filtered = Boolean(city?.trim() || trade?.trim() || query?.trim());
  const overlaps = gigs.data.map(
    (gig) => comparisonForListing(viewer, { labels: gig.trade ? [gig.trade] : [], place: gig.siteName }).sharedLabels,
  );
  const showFit =
    viewer.signedIn && viewer.hasProfile && viewer.skillsKnown && viewer.skills.length > 0 && gigs.data.length > 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-5">
      <FilterDrawer title="Filters">
        <FilterPanel
          title="Gigs"
          intro={
            <>
              <p>Immediate work. Date, shift and pay first — not a job listing.</p>
              <p>Nearest first when distance is known.</p>
            </>
          }
        >
          <FilterField id="gig-query" label="Gig">
            <Input id="gig-query" name="q" defaultValue={query} placeholder="Title or site" className="h-11 sm:h-10" />
          </FilterField>
          <FilterField id="gig-city" label="Site or city">
            <Input id="gig-city" name="city" defaultValue={city} placeholder="Any site or city" className="h-11 sm:h-10" />
          </FilterField>
          <FilterField id="gig-trade" label="Trade">
            <Input id="gig-trade" name="trade" defaultValue={trade} placeholder="Any trade" className="h-11 sm:h-10" />
          </FilterField>
          <button type="submit" className={SUBMIT_CLASS}>
            Apply filters
          </button>
        </FilterPanel>
      </FilterDrawer>
      <div className="min-w-0 space-y-3">
        <QueryNotice configured={gigs.meta.configured} error={hardDirectoryError(gigs.meta, gigs.data.length)} />
        <RecentOpenings />
        <ActiveFilters items={[query, city, trade]} clearHref="/gigs" />
        {showFit ? (
          <p className="text-sm leading-6 text-text-secondary">{pageSkillOverlapSummary(overlaps.map((labels) => labels.length), "gig")}</p>
        ) : null}
        {hardDirectoryError(gigs.meta, gigs.data.length) ? null : gigs.data.length === 0 ? (
          filtered ? (
            <EmptyState
              title="No gigs match"
              body="Nothing open matches this site or trade. Clear filters to see every open gig."
              action={
                <Link href="/gigs" className={LINK_CLASS}>
                  Show all gigs
                </Link>
              }
            />
          ) : (
            <EmptyState
              title="No gigs yet"
              body="Shift and day work from business passports list here with date, shift, and pay up front."
              action={
                <Link href="/jobs" className={LINK_CLASS}>
                  Browse jobs
                </Link>
              }
            />
          )
        ) : (
          <DirectoryList>
            {gigs.data.map((g, i) => (
              <DirectoryListItem key={g.id}>
                <GigCard gig={g} organisationName={orgById.get(g.organisationId)?.name} sharedSkills={overlaps[i] ?? []} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
        <PageNav path="/gigs" page={page} hasMore={gigs.data.length === PAGE_SIZE} params={{ city, trade, q: query }} />
      </div>
    </div>
  );
}
