import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronRight, MapPin, Search, Wrench } from "lucide-react";
import { PageNav } from "@/components/layout/page-nav";
import { Button } from "@/components/ui/button";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { countLive } from "@/lib/data/count-live";
import { JOBS_FOR_YOU_FEATURE } from "@/lib/data/jobs-for-you";
import { OPEN_GIG_SEATS_FILTER, getOrganisationsByIds, listGigs, listJobs } from "@/lib/data/network";
import { comparisonForListing, loadViewerOpening } from "@/lib/data/opening-context";
import { hardDirectoryError } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import { alertDraftFromBoard } from "@/lib/domain/opening-alerts";
import { pageSkillOverlapSummary } from "@/lib/domain/opening-fit";
import { employmentTypeLabel } from "@/lib/domain/opening-filters";
import { SAMPLE_FOLD_FEATURE } from "@/lib/domain/sample-records";
import { isFeatureEnabled } from "@/lib/features/flags";
import { DirectoryAction, DirectoryTabs } from "@/features/identiti/directory-kit";
import {
  DIRECTORY_CTA_QUIET,
  countLiveRows,
  liveCountLead,
  passportStartLink,
  readBoardPage,
  type BoardPage,
} from "@/features/identiti/directory-shared";
import { SampleListingsFold } from "@/features/identiti/org-card";
import { alertEntryState, JobAlertsLink, type AlertEntryState } from "@/features/jobs/alerts/alert-entry";
import { AlertMeButton } from "@/features/jobs/alerts/alert-sheet";
import { RecentOpenings } from "@/features/jobs/recent-openings";
import { OpeningToolbar } from "@/features/jobs/opening-toolbar";
import { GigRow, JobRow, OPENING_CARD, OpeningList, OpeningsMasthead } from "@/features/jobs/opening-ui";

const PAGE_SIZE = 24;

/**
 * Operator switch for the one jobs board: a Roles | Gigs switch under the
 * heading of the roles and gigs boards, with Careers as the roles board.
 * Off: no switch, and the boards link to each other as before.
 */
const SINGLE_BOARD_FEATURE = "posting-single-board";

const FIELD =
  "h-11 rounded-lg border border-input bg-white text-sm text-foreground outline-none transition-colors duration-150 ease-out placeholder:text-muted-foreground hover:border-border-strong focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-ring/30 motion-reduce:transition-none lg:h-10";
const LINK_CLASS =
  "inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

function IconField({
  id,
  name,
  label,
  placeholder,
  defaultValue,
  icon,
  className,
  type = "text",
}: Readonly<{
  id: string;
  name: string;
  label: string;
  placeholder: string;
  defaultValue?: string;
  icon: ReactNode;
  className?: string;
  type?: "text" | "search";
}>) {
  return (
    <div className={`relative ${className ?? ""}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        className={`${FIELD} w-full pl-9 pr-3`}
      />
    </div>
  );
}

/** Second toolbar row: scrolls sideways on phones, sits inline on desktop. */
function ToolbarExtras({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0.5 lg:shrink-0 lg:overflow-visible [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  );
}

function SearchSubmit() {
  return (
    <Button type="submit" variant="outline" className="h-11 shrink-0 rounded-lg px-3.5 text-sm lg:h-10">
      Search
    </Button>
  );
}

/** Count line above results with the applied filters, a way to clear them and, once alerts are ready, "Alert me". */
function ResultsBar({
  summary,
  filters,
  clearHref,
  alert,
}: Readonly<{ summary: string | null; filters: (string | undefined)[]; clearHref: string; alert?: ReactNode }>) {
  const visible = filters.filter((item): item is string => Boolean(item && item.trim()));
  if (!summary && visible.length === 0) return null;
  const clear = (
    <Link href={clearHref} className={LINK_CLASS}>
      Clear filters
    </Link>
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <p className="min-w-0 text-[13px] leading-5 text-muted-foreground" aria-live="polite">
        {summary ? <span className="tabular-nums">{summary}</span> : null}
        {visible.length > 0 ? (
          <>
            {summary ? " · " : ""}Filtered by <span className="font-medium text-foreground">{visible.join(" · ")}</span>
          </>
        ) : null}
      </p>
      {visible.length > 0 && alert ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {alert}
          {clear}
        </div>
      ) : null}
      {visible.length > 0 && !alert ? clear : null}
    </div>
  );
}

/** "Alert me about new matches" for the search on screen, from its state read with the board. */
function BoardAlert({ entry }: Readonly<{ entry: AlertEntryState }>) {
  return (
    <AlertMeButton
      state={entry.state}
      draft={entry.draft}
      suggestions={entry.suggestions}
      signInHref={entry.signInHref}
      label="Alert me about new matches"
    />
  );
}

/**
 * The count line above the list. Demonstration rows are listed with a Demo
 * label, so they are counted apart and never called open: the masthead counts
 * live openings only, and the two lines must agree ("1 open role" over
 * "1 open role · 5 Demo"). `demo` is the Demo rows on this page;
 * `totalHoldsDemo` says the total also counts Demo rows on other pages.
 */
function rangeSummary(input: {
  page: number;
  shown: number;
  demo: number;
  totalHoldsDemo: boolean;
  total?: number;
  one: string;
  many: string;
}): string | null {
  if (input.shown === 0) return null;
  const from = (input.page - 1) * PAGE_SIZE + 1;
  const to = from + input.shown - 1;
  const demo = Math.min(Math.max(0, input.demo), input.shown);
  const open = (count: number) => `${count.toLocaleString("en-IN")} ${count === 1 ? input.one : input.many}`;
  const demoCount = `${demo.toLocaleString("en-IN")} Demo`;
  let split = open(input.shown);
  if (demo === input.shown) split = `${demoCount} ${demo === 1 ? "listing" : "listings"}`;
  else if (demo > 0) split = `${open(input.shown - demo)} · ${demoCount}`;
  if (typeof input.total !== "number") return `${split} on this page`;
  if (input.total <= input.shown && input.page === 1) return demo === 0 ? open(input.total) : split;
  // A paged board's total counts every listed row, so it is not called open while it holds Demo rows.
  const range = `${from}–${to} of ${input.total.toLocaleString("en-IN")}`;
  if (demo === 0 && !input.totalHoldsDemo) return `${range} ${input.many}`;
  return demo > 0 ? `${range} listed · ${demoCount} on this page` : `${range} listed`;
}

/** Demonstration rows among the ones a board lists on this page. */
function demoRows(view: BoardPage<{ id: string }>): number {
  return view.rows.length - countLiveRows(view.rows, (row) => row.id);
}

/** True when the board's total counts Demo rows: it is larger than the live count (an unfiltered board only). */
function totalHoldsDemo(view: BoardPage<{ id: string }>, live: number | null): boolean {
  return typeof live === "number" && typeof view.total === "number" && view.total > live;
}

/** Board address for a page with the current filters; page 1 carries no `page` parameter. */
function boardHref(path: string, params: Record<string, string | undefined>, page: number): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** True when the board lists a demonstration record anywhere: inline or in its fold. */
function listsDemo(view: BoardPage<{ id: string }>): boolean {
  return view.sampleCount > 0 || view.rows.some((row) => isDemoRecordId(row.id));
}

function RailCard({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section className={`${OPENING_CARD} p-4`}>
      <h2 className="type-micro">{title}</h2>
      <div className="mt-2 space-y-2 text-[13px] leading-5 text-text-secondary">{children}</div>
    </section>
  );
}

function RailLink({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="group flex min-h-11 items-center justify-between gap-2 border-t border-border text-sm font-medium text-foreground first:border-t-0 hover:text-brand focus-visible:text-brand focus-visible:underline focus-visible:outline-none lg:min-h-10"
    >
      {children}
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none"
      />
    </Link>
  );
}

function BoardLayout({ main, rail }: Readonly<{ main: ReactNode; rail: ReactNode }>) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-6">
      <div className="min-w-0 space-y-3">{main}</div>
      <aside className="min-w-0 space-y-3 lg:sticky lg:top-24 lg:self-start" aria-label="More on this board">
        {rail}
      </aside>
    </div>
  );
}

/** Roles | Gigs: the two boards as one, under the masthead. `current` is the tab of this page. */
function BoardSwitch({ rolesHref, current }: Readonly<{ rolesHref: string; current: string }>) {
  return (
    <DirectoryTabs
      label="Openings"
      current={current}
      tabs={[
        { href: rolesHref, label: "Roles" },
        { href: "/gigs", label: "Gigs" },
      ]}
    />
  );
}

export async function JobsView({
  city,
  employmentType,
  query,
  easyApply = false,
  page = 1,
  basePath = "/jobs",
  lead,
}: Readonly<{
  city?: string;
  employmentType?: string;
  query?: string;
  easyApply?: boolean;
  page?: number;
  basePath?: "/jobs" | "/careers";
  /** Full-width band between the header and the board, such as "For you". */
  lead?: ReactNode;
}>) {
  const isCareers = basePath === "/careers";
  const filtered = Boolean(city?.trim() || employmentType || query?.trim() || easyApply);
  const params = { city, type: employmentType, q: query, easy: easyApply ? "1" : undefined };
  // A search that names work or a place can become an alert; sign-in comes back to this same search.
  const alertDraft = filtered ? alertDraftFromBoard({ kind: "job", query, city, employmentType }) : null;
  const [fold, singleBoard, forYouOn] = await Promise.all([
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
    isFeatureEnabled(SINGLE_BOARD_FEATURE),
    isFeatureEnabled(JOBS_FOR_YOU_FEATURE),
  ]);
  const [board, viewer, live, boardAlert] = await Promise.all([
    readBoardPage((options) => listJobs({ city, employmentType, query, easyApply }, options), { page, pageSize: PAGE_SIZE, fold }),
    loadViewerOpening(),
    // The masthead states the board's live size, so a filtered view does not need it.
    filtered ? Promise.resolve(null) : countLive("job_posts", { is: { closed_at: null } }),
    alertDraft ? alertEntryState("job", alertDraft, boardHref(basePath, params, page)) : Promise.resolve(null),
  ]);
  const { read: jobs, view } = board;
  // A page past the last one (an old link, or a board that shrank) goes to the last page with rows.
  if (view.instead !== null) redirect(boardHref(basePath, params, view.instead));
  const orgRows = await getOrganisationsByIds(view.rows.map((j) => j.organisationId));
  const orgById = new Map(orgRows.map((org) => [org.id, org]));
  const overlaps = view.rows.map((job) => comparisonForListing(viewer, { labels: job.skills, place: job.city }).sharedLabels);
  const showFit = viewer.signedIn && viewer.hasProfile && viewer.skillsKnown && viewer.skills.length > 0 && view.rows.length > 0;
  const hardError = hardDirectoryError(jobs.meta, jobs.data.length);
  // The roles the result line counts (samples in the fold left out), less the live ones: the Demo roles listed beside them.
  const demoListed = typeof live === "number" && typeof view.total === "number" ? view.total - live : null;
  const count = hardError ? null : liveCountLead(live, "open role", listsDemo(view), demoListed, "role");
  const passport = passportStartLink(viewer);
  const sampleLines = view.samples.map((job) => ({ id: job.id, href: `${basePath}/${job.id}`, title: job.title }));

  return (
    <div>
      <OpeningsMasthead
        eyebrow={isCareers ? "Careers" : "Jobs"}
        title={isCareers ? "Open roles for the built world" : "Permanent and contract roles"}
        count={count}
        description={
          isCareers
            ? "Each role is posted by an organisation on IDENTITI and keeps an apply link you can share."
            : "Each role is posted by an organisation on IDENTITI. Shift and day work is on the gigs board."
        }
        tabs={singleBoard ? <BoardSwitch rolesHref={basePath} current={basePath} /> : undefined}
      >
        <JobAlertsLink />
        {isCareers ? (
          <>
            <Button asChild size="touch">
              <Link href={passport.href}>{passport.label}</Link>
            </Button>
            {singleBoard ? null : (
              <Link href="/jobs" className={DIRECTORY_CTA_QUIET}>
                All jobs
              </Link>
            )}
          </>
        ) : (
          <DirectoryAction href="/jobs/create" tone="quiet">Post a job</DirectoryAction>
        )}
      </OpeningsMasthead>
      {lead}
      <BoardLayout
        main={
          <>
            <OpeningToolbar action={basePath} label={isCareers ? "Filter careers" : "Filter jobs"}>
              <IconField
                id="job-query"
                name="q"
                type="search"
                label="Search roles"
                placeholder="Search role, skill or city"
                defaultValue={query}
                icon={<Search />}
                className="min-w-0 lg:flex-1"
              />
              <ToolbarExtras>
                <IconField
                  id="job-city"
                  name="city"
                  label="City"
                  placeholder="Any city"
                  defaultValue={city}
                  icon={<MapPin />}
                  className="w-36 shrink-0"
                />
                <label htmlFor="job-type" className="sr-only">
                  Employment type
                </label>
                <select id="job-type" name="type" defaultValue={employmentType ?? ""} className={`${FIELD} shrink-0 px-3`}>
                  <option value="">Any type</option>
                  <option value="permanent">Permanent</option>
                  <option value="contract">Contract</option>
                  <option value="part_time">Part time</option>
                  <option value="temporary">Temporary</option>
                  <option value="internship">Internship</option>
                </select>
                <SearchSubmit />
              </ToolbarExtras>
            </OpeningToolbar>

            <QueryNotice variant="inline" configured={jobs.meta.configured} error={hardError} />
            <RecentOpenings className="lg:hidden" />
            <ResultsBar
              summary={rangeSummary({
                page,
                shown: view.rows.length,
                demo: demoRows(view),
                totalHoldsDemo: totalHoldsDemo(view, live),
                total: view.total,
                one: "open role",
                many: "open roles",
              })}
              filters={[
                query,
                city,
                employmentType ? employmentTypeLabel(employmentType) : undefined,
                // The toolbar no longer offers Easy apply; an old ?easy=1 link still filters, so it stays visible and clearable.
                easyApply ? "Easy apply" : undefined,
              ]}
              clearHref={basePath}
              alert={boardAlert ? <BoardAlert entry={boardAlert} /> : undefined}
            />
            {/* With For you switched on, the landing page leaves "none match" to its band, so only a match is said again here. */}
            {showFit && (lead == null || !forYouOn || overlaps.some((labels) => labels.length > 0)) ? (
              <p className="text-[13px] leading-5 text-text-secondary">
                {pageSkillOverlapSummary(overlaps.map((labels) => labels.length), "role")}
              </p>
            ) : null}
            {hardError ? null : view.rows.length === 0 ? (
              sampleLines.length > 0 ? null : filtered ? (
                <EmptyState
                  title="No roles match"
                  body="Nothing open matches these filters. Clear them to see every open role."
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
            ) : (
              <OpeningList>
                {view.rows.map((j, i) => (
                  <JobRow
                    key={j.id}
                    job={j}
                    organisation={orgById.get(j.organisationId)}
                    hrefBase={basePath}
                    sharedSkills={overlaps[i] ?? []}
                  />
                ))}
              </OpeningList>
            )}
            <PageNav
              path={basePath}
              page={page}
              hasMore={view.hasMore}
              params={params}
              total={view.pagerTotal}
              pageSize={PAGE_SIZE}
            />
            {hardError ? null : (
              <SampleListingsFold
                lines={sampleLines}
                noun="job"
                label="Sample jobs"
                open={view.rows.length === 0}
                className="mt-4"
              />
            )}
          </>
        }
        rail={
          <>
            <RecentOpenings variant="rail" className="hidden lg:block" />
            <RailCard title="How applying works">
              <p>Applying sends the employer your public IDENTITI passport, so keep it current before you apply.</p>
              <div className="pt-1">
                <RailLink href="/applications">Track your applications</RailLink>
                <RailLink href="/gigs">Shift and day work on Gigs</RailLink>
                {isCareers ? (
                  <RailLink href="/jobs/create">Post a job</RailLink>
                ) : singleBoard ? null : (
                  <RailLink href="/careers">Shareable careers board</RailLink>
                )}
              </div>
            </RailCard>
          </>
        }
      />
    </div>
  );
}

export async function GigsView({
  city,
  trade,
  query,
  page = 1,
  lead,
}: {
  city?: string;
  trade?: string;
  query?: string;
  page?: number;
  /** Full-width band between the header and the board, such as "For you". */
  lead?: ReactNode;
}) {
  const filtered = Boolean(city?.trim() || trade?.trim() || query?.trim());
  const params = { city, trade, q: query };
  // A search that names work or a place can become an alert; sign-in comes back to this same search.
  const alertDraft = filtered ? alertDraftFromBoard({ kind: "gig", query, city, trade }) : null;
  const [fold, singleBoard, forYouOn] = await Promise.all([
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
    isFeatureEnabled(SINGLE_BOARD_FEATURE),
    isFeatureEnabled(JOBS_FOR_YOU_FEATURE),
  ]);
  const [board, viewer, live, boardAlert] = await Promise.all([
    readBoardPage((options) => listGigs({ city, trade, query }, options), { page, pageSize: PAGE_SIZE, fold }),
    loadViewerOpening(),
    // Open means still taking applications: not closed, and seats unstated or left (as listGigs).
    filtered ? Promise.resolve(null) : countLive("gig_posts", { is: { closed_at: null }, or: [OPEN_GIG_SEATS_FILTER] }),
    alertDraft ? alertEntryState("gig", alertDraft, boardHref("/gigs", params, page)) : Promise.resolve(null),
  ]);
  const { read: gigs, view } = board;
  // A page past the last one (an old link, or a board that shrank) goes to the last page with rows.
  if (view.instead !== null) redirect(boardHref("/gigs", params, view.instead));
  const orgRows = await getOrganisationsByIds(view.rows.map((g) => g.organisationId));
  const orgById = new Map(orgRows.map((org) => [org.id, org]));
  const overlaps = view.rows.map(
    (gig) => comparisonForListing(viewer, { labels: gig.trade ? [gig.trade] : [], place: gig.siteName }).sharedLabels,
  );
  const showFit = viewer.signedIn && viewer.hasProfile && viewer.skillsKnown && viewer.skills.length > 0 && view.rows.length > 0;
  const hardError = hardDirectoryError(gigs.meta, gigs.data.length);
  // The gigs the result line counts (samples in the fold left out), less the live ones: the Demo gigs listed beside them.
  const demoListed = typeof live === "number" && typeof view.total === "number" ? view.total - live : null;
  const count = hardError ? null : liveCountLead(live, "open gig", listsDemo(view), demoListed, "gig");
  const rolesBoard = singleBoard ? "/careers" : "/jobs";
  const sampleLines = view.samples.map((gig) => ({ id: gig.id, href: `/gigs/${gig.id}`, title: gig.title }));

  return (
    <div>
      <OpeningsMasthead
        eyebrow="Gigs"
        title="Shift and day work"
        count={count}
        description="Each gig is posted by an organisation on IDENTITI. Pay, seats and dates show when the organisation lists them."
        tabs={singleBoard ? <BoardSwitch rolesHref="/careers" current="/gigs" /> : undefined}
      >
        <JobAlertsLink />
        <DirectoryAction href="/gigs/create" tone="quiet">Post a gig</DirectoryAction>
      </OpeningsMasthead>
      {lead}
      <BoardLayout
        main={
          <>
            <OpeningToolbar action="/gigs" label="Filter gigs">
              <IconField
                id="gig-query"
                name="q"
                type="search"
                label="Search gigs"
                placeholder="Search gig or site"
                defaultValue={query}
                icon={<Search />}
                className="min-w-0 lg:flex-1"
              />
              <ToolbarExtras>
                <IconField
                  id="gig-city"
                  name="city"
                  label="Site or city"
                  placeholder="Any site or city"
                  defaultValue={city}
                  icon={<MapPin />}
                  className="w-44 shrink-0"
                />
                <IconField
                  id="gig-trade"
                  name="trade"
                  label="Trade"
                  placeholder="Any trade"
                  defaultValue={trade}
                  icon={<Wrench />}
                  className="w-36 shrink-0"
                />
                <SearchSubmit />
              </ToolbarExtras>
            </OpeningToolbar>

            <QueryNotice variant="inline" configured={gigs.meta.configured} error={hardError} />
            <RecentOpenings className="lg:hidden" />
            <ResultsBar
              summary={rangeSummary({
                page,
                shown: view.rows.length,
                demo: demoRows(view),
                totalHoldsDemo: totalHoldsDemo(view, live),
                total: view.total,
                one: "open gig",
                many: "open gigs",
              })}
              filters={[query, city, trade]}
              clearHref="/gigs"
              alert={boardAlert ? <BoardAlert entry={boardAlert} /> : undefined}
            />
            {/* With For you switched on, the landing page leaves "none match" to its band, so only a match is said again here. */}
            {showFit && (lead == null || !forYouOn || overlaps.some((labels) => labels.length > 0)) ? (
              <p className="text-[13px] leading-5 text-text-secondary">
                {pageSkillOverlapSummary(overlaps.map((labels) => labels.length), "gig")}
              </p>
            ) : null}
            {hardError ? null : view.rows.length === 0 ? (
              sampleLines.length > 0 ? null : filtered ? (
                <EmptyState
                  title="No gigs match"
                  body="Nothing open matches these filters. Clear them to see every open gig."
                  action={
                    <Link href="/gigs" className={LINK_CLASS}>
                      Show all gigs
                    </Link>
                  }
                />
              ) : (
                <EmptyState
                  title="No gigs yet"
                  body="Shift and day work from business passports lists here as soon as an organisation posts it."
                  action={
                    <Link href={rolesBoard} className={LINK_CLASS}>
                      Browse roles
                    </Link>
                  }
                />
              )
            ) : (
              <OpeningList>
                {view.rows.map((g, i) => (
                  <GigRow key={g.id} gig={g} organisation={orgById.get(g.organisationId)} sharedSkills={overlaps[i] ?? []} />
                ))}
              </OpeningList>
            )}
            <PageNav
              path="/gigs"
              page={page}
              hasMore={view.hasMore}
              params={params}
              total={view.pagerTotal}
              pageSize={PAGE_SIZE}
            />
            {hardError ? null : (
              <SampleListingsFold
                lines={sampleLines}
                noun="gig"
                label="Sample gigs"
                open={view.rows.length === 0}
                className="mt-4"
              />
            )}
          </>
        }
        rail={
          <>
            <RecentOpenings variant="rail" className="hidden lg:block" />
            <RailCard title="How gigs work">
              <p>Applying sends the organisation your public IDENTITI passport. Seats are the places still open on the shift.</p>
              <div className="pt-1">
                <RailLink href="/applications">Track your applications</RailLink>
                <RailLink href={rolesBoard}>Permanent and contract roles</RailLink>
              </div>
            </RailCard>
          </>
        }
      />
    </div>
  );
}
