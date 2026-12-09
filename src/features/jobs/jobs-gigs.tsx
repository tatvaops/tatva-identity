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
import { pageSkillOverlapSummary } from "@/lib/domain/opening-fit";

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
    <form method="get" className="surface-card h-fit space-y-5 p-5 text-sm">
      <div>
        <p className="type-card text-foreground">{title}</p>
        <div className="mt-1.5 space-y-1.5 leading-6 text-muted-foreground">{intro}</div>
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

const EMPLOYMENT_LABEL: Record<string, string> = {
  permanent: "Permanent",
  contract: "Contract",
  part_time: "Part time",
  temporary: "Temporary",
  internship: "Internship",
};

export async function JobsView({
  city,
  employmentType,
  page = 1,
  basePath = "/jobs",
}: Readonly<{
  city?: string;
  employmentType?: string;
  page?: number;
  basePath?: "/jobs" | "/careers";
}>) {
  const [jobs, viewer] = await Promise.all([
    listJobs({ city, employmentType }, { page, pageSize: PAGE_SIZE }),
    loadViewerOpening(),
  ]);
  const orgRows = await getOrganisationsByIds(jobs.data.map((j) => j.organisationId));
  const orgById = new Map(orgRows.map((org) => [org.id, org]));
  const isCareers = basePath === "/careers";
  const filtered = Boolean(city?.trim() || employmentType);
  const overlaps = jobs.data.map(
    (job) => comparisonForListing(viewer, { labels: job.skills, place: job.city }).sharedLabels,
  );
  const showFit =
    viewer.signedIn && viewer.hasProfile && viewer.skillsKnown && viewer.skills.length > 0 && jobs.data.length > 0;
  return (
    <div className="grid gap-5 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8">
      <FilterDrawer title="Filters">
        <FilterPanel
          title={isCareers ? "Careers" : "Jobs"}
          intro={
            <p>
              {isCareers
                ? "Open roles across the network. Share the apply link from Admin or the job page."
                : "Permanent and contract roles. Not the same as gigs."}
            </p>
          }
        >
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
          <button type="submit" className={SUBMIT_CLASS}>
            Apply filters
          </button>
        </FilterPanel>
      </FilterDrawer>
      <div className="min-w-0 space-y-3">
        <QueryNotice configured={jobs.meta.configured} error={jobs.meta.error} />
        <ActiveFilters
          items={[city, employmentType ? EMPLOYMENT_LABEL[employmentType] ?? employmentType : undefined]}
          clearHref={basePath}
        />
        {showFit ? (
          <p className="text-sm leading-6 text-text-secondary">{pageSkillOverlapSummary(overlaps.map((labels) => labels.length), "role")}</p>
        ) : null}
        {jobs.meta.error ? null : jobs.data.length === 0 ? (
          filtered ? (
            <EmptyState
              title="No roles match these filters"
              body="Nothing open matches this city or employment type right now. Clear the filters to see every open role on the network."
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
                  ? "When an organisation publishes a role from its business passport, it appears here with a shareable apply link."
                  : "Organisations publish permanent and contract roles from their business passport. Open roles will list here as soon as one is posted."
              }
              action={
                <Link href="/gigs" className={LINK_CLASS}>
                  Looking for shift or day work? Browse gigs
                </Link>
              }
            />
          )
        ) : isCareers ? (
          <div className="border-t border-border">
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
        <PageNav path={basePath} page={page} hasMore={jobs.data.length === PAGE_SIZE} params={{ city, type: employmentType }} />
      </div>
    </div>
  );
}

export async function GigsView({ city, trade, page = 1 }: { city?: string; trade?: string; page?: number }) {
  const [gigs, viewer] = await Promise.all([
    listGigs({ city, trade }, { page, pageSize: PAGE_SIZE }),
    loadViewerOpening(),
  ]);
  const orgRows = await getOrganisationsByIds(gigs.data.map((g) => g.organisationId));
  const orgById = new Map(orgRows.map((org) => [org.id, org]));
  const filtered = Boolean(city?.trim() || trade?.trim());
  const overlaps = gigs.data.map(
    (gig) => comparisonForListing(viewer, { labels: gig.trade ? [gig.trade] : [], place: gig.siteName }).sharedLabels,
  );
  const showFit =
    viewer.signedIn && viewer.hasProfile && viewer.skillsKnown && viewer.skills.length > 0 && gigs.data.length > 0;
  return (
    <div className="grid gap-5 lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-8">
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
        <QueryNotice configured={gigs.meta.configured} error={gigs.meta.error} />
        <ActiveFilters items={[city, trade]} clearHref="/gigs" />
        {showFit ? (
          <p className="text-sm leading-6 text-text-secondary">{pageSkillOverlapSummary(overlaps.map((labels) => labels.length), "gig")}</p>
        ) : null}
        {gigs.meta.error ? null : gigs.data.length === 0 ? (
          filtered ? (
            <EmptyState
              title="No gigs match these filters"
              body="Nothing open matches this site or trade right now. Clear the filters to see every open gig."
              action={
                <Link href="/gigs" className={LINK_CLASS}>
                  Show all gigs
                </Link>
              }
            />
          ) : (
            <EmptyState
              title="No gigs yet"
              body="Organisations post shift and day work from their business passport, with the date, shift and pay up front. New gigs list here as soon as they are posted."
              action={
                <Link href="/jobs" className={LINK_CLASS}>
                  Looking for a longer-term role? Browse jobs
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
        <PageNav path="/gigs" page={page} hasMore={gigs.data.length === PAGE_SIZE} params={{ city, trade }} />
      </div>
    </div>
  );
}
