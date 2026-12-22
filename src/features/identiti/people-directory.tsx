import Link from "next/link";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PersonCard, publicCardFacts } from "@/components/cards/entity-cards";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DIRECTORY_ABOVE,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
import { PhotoFrame } from "@/components/identity/media-photo";
import { AvailabilityBadge } from "@/components/identity/verification";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { FilterDrawer } from "@/components/layout/filter-drawer";
import { PageNav } from "@/components/layout/page-nav";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { getAuthContext, hasMorePages } from "@/lib/data/query";
import { getConnectionStates } from "@/lib/data/network";
import { cn } from "@/lib/utils";
import type { PublicProfile } from "@/lib/types/identity";

const AVAILABILITY_OPTIONS: [string, string][] = [
  ["open_to_gigs", "Open to gigs"],
  ["open_to_jobs", "Open to jobs"],
  ["available_immediately", "Available immediately"],
  ["open_to_opportunities", "Open to opportunities"],
  ["not_looking", "Not looking"],
];

const fieldLabel = "text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground";

function DirectoryFilters({
  query,
  city,
  availability,
  skill,
}: Readonly<{
  query?: string;
  city?: string;
  availability?: string;
  skill?: string;
}>) {
  return (
    <form className="space-y-4" method="get">
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>Name or headline</span>
        <Input name="q" defaultValue={query} placeholder="Name, trade, skill" className="h-11 lg:h-10" />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>Skill or trade</span>
        <Input name="skill" defaultValue={skill} placeholder="Skill or trade" className="h-11 lg:h-10" />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>City</span>
        <Input name="city" defaultValue={city} placeholder="City" className="h-11 lg:h-10" />
      </label>
      <label className="block space-y-1.5 text-sm">
        <span className={fieldLabel}>Availability</span>
        <select
          name="availability"
          defaultValue={availability}
          className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10"
        >
          <option value="">Any availability</option>
          {AVAILABILITY_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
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

export function PassportDirectoryHero({
  micro,
  title,
  body,
}: Readonly<{ micro: string; title: string; body: string }>) {
  return <DirectoryMasthead micro={micro} title={title} body={body} />;
}

/** Title, intro, and a one-line summary of what is showing. Sits above the filter column so phones read it first. */
function DirectoryHeader({
  title,
  body,
  count,
  total,
  page,
  noun,
  filters,
  hideTitle = false,
}: Readonly<{
  title: string;
  body: string;
  count: number;
  total?: number;
  page: number;
  noun: [string, string];
  filters: Array<[string, string | undefined]>;
  hideTitle?: boolean;
}>) {
  const active = filters.filter((entry): entry is [string, string] => Boolean(entry[1]));
  const all = typeof total === "number" ? total : count;
  return (
    <header className="min-w-0 lg:col-span-2">
      {hideTitle ? (
        <h2 className="sr-only">{title}</h2>
      ) : (
        <>
          <h1 className="type-page text-foreground">{title}</h1>
          <p className="mt-2 max-w-3xl text-[15px] leading-7 text-text-secondary">{body}</p>
        </>
      )}
      {count > 0 || active.length > 0 ? (
        <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <p className="type-meta">
            {page > 1 ? `Page ${page} · ` : ""}
            {all > count ? `Showing ${count} of ${all} ` : `Showing ${count} `}
            {all === 1 ? noun[0] : noun[1]}
            {active.length > 0 ? " for" : ""}
          </p>
          {active.map(([label, value]) => (
            <span
              key={label}
              className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-sm border border-border bg-white px-2 py-0.5 text-xs text-text-secondary"
            >
              <span className="text-muted-foreground">{label}:</span>
              <span className="truncate font-medium text-foreground">{value}</span>
            </span>
          ))}
          {active.length > 0 ? (
            <form method="get">
              <button
                type="submit"
                className="inline-flex min-h-11 items-center text-xs font-medium text-brand hover:underline sm:min-h-0"
              >
                Clear filters
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

type DirectoryPaging = {
  /** Current page (1-based) and its size, as requested by the page. */
  page: number;
  pageSize: number;
  /** Exact number of matching people across all pages, when known. */
  total?: number;
};

function PastLastPage({ path }: Readonly<{ path: string }>) {
  return (
    <EmptyState
      title="No more passports on this page"
      body="Past the end of the list — go to the first page or change filters."
      action={
        <Link href={path} className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
          First page
        </Link>
      }
    />
  );
}

function availabilityLabel(value?: string) {
  if (!value) return undefined;
  return AVAILABILITY_OPTIONS.find(([key]) => key === value)?.[1] ?? value;
}

export async function IdentitiPeopleDirectory({
  title,
  body,
  people,
  query,
  city,
  availability,
  skill,
  path = "/professionals",
  paging = { page: 1, pageSize: people.length || 1 },
}: Readonly<{
  title: string;
  body: string;
  /** One page of people, already limited to this directory's occupations by the query. */
  people: PublicProfile[];
  query?: string;
  city?: string;
  availability?: string;
  skill?: string;
  path?: string;
  paging?: DirectoryPaging;
}>) {
  const session = await getAuthContext();
  const states = await getConnectionStates(session.userId, people.map((person) => person.id));
  const filtered = Boolean(query || city || availability || skill);
  const pastEnd = paging.page > 1 && people.length === 0;
  return (
    <div className="min-w-0">
      <PassportDirectoryHero micro="Professionals" title={title} body={body} />
      <div className="grid min-w-0 gap-x-6 gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-y-5">
      <DirectoryHeader
        title={title}
        body={body}
        hideTitle
        count={people.length}
        total={paging.total}
        page={paging.page}
        noun={["passport", "passports"]}
        filters={[
          ["Search", query],
          ["Skill", skill],
          ["City", city],
          ["Availability", availabilityLabel(availability)],
        ]}
      />
      <FilterDrawer title="Filters">
        <div className="h-fit rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:p-4">
          <DirectoryFilters query={query} city={city} availability={availability} skill={skill} />
        </div>
      </FilterDrawer>
      <div className="min-w-0">
        {pastEnd ? (
          <PastLastPage path={path} />
        ) : people.length === 0 ? (
          <EmptyState
            title={filtered ? "No matching professionals" : "No people yet"}
            body={
              filtered
                ? "No published passport matches. Try another city, skill, or availability — or clear filters."
                : "Published professional passports appear here with headline, city, and labelled verification."
            }
            action={
              filtered ? null : (
                <Link
                  href="/auth/sign-in"
                  className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                >
                  Create your passport
                </Link>
              )
            }
          />
        ) : (
          <DirectoryList>
            {people.map((person) => (
              <DirectoryListItem key={person.id}>
                <PersonCard profile={person} connectionState={states.get(person.id) ?? "connect"} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
        <PageNav
          path={path}
          page={paging.page}
          total={paging.total}
          hasMore={hasMorePages({ page: paging.page, pageSize: paging.pageSize, total: paging.total, received: people.length })}
          params={{ q: query, skill, city, availability }}
        />
      </div>
      </div>
    </div>
  );
}

export function GigWorkerDirectory({
  people,
  portfolios,
  query,
  city,
  availability,
  skill,
  path = "/gig-workers",
  paging = { page: 1, pageSize: people.length || 1 },
}: Readonly<{
  /** One page of gig workers, already limited to gig occupations by the query. */
  people: PublicProfile[];
  portfolios: Record<string, { image_url: string; caption: string | null }[]>;
  query?: string;
  city?: string;
  availability?: string;
  skill?: string;
  path?: string;
  paging?: DirectoryPaging;
}>) {
  const workers = people;
  const filtered = Boolean(query || city || availability || skill);
  const pastEnd = paging.page > 1 && workers.length === 0;
  const gigTitle = "Gig workers";
  const gigBody = "Tradespeople shown by delivered work, availability and supervisor reviews.";
  return (
    <div className="min-w-0">
      <PassportDirectoryHero micro="Gig workers" title={gigTitle} body={gigBody} />
      <div className="grid min-w-0 gap-x-6 gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-y-5">
      <DirectoryHeader
        title={gigTitle}
        body={gigBody}
        hideTitle
        count={workers.length}
        total={paging.total}
        page={paging.page}
        noun={["gig worker", "gig workers"]}
        filters={[
          ["Search", query],
          ["Trade", skill],
          ["City", city],
          ["Availability", availabilityLabel(availability)],
        ]}
      />
      <FilterDrawer title="Filters">
        <div className="h-fit rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:p-4">
          <DirectoryFilters query={query} city={city} availability={availability} skill={skill} />
        </div>
      </FilterDrawer>
      <div className="min-w-0">
        {pastEnd ? (
          <PastLastPage path={path} />
        ) : workers.length === 0 ? (
          <EmptyState
            title={filtered ? "No matching gig workers" : "No gig workers yet"}
            body={
              filtered
                ? "No published gig-worker passport matches. Try another city, trade, or availability."
                : "Published worker passports with site photos appear here with trade and city."
            }
            action={
              filtered ? null : (
                <Link
                  href="/auth/sign-in"
                  className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                >
                  Create your passport
                </Link>
              )
            }
          />
        ) : (
          <ul
            aria-label="Gig workers"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5 xl:grid-cols-3 2xl:grid-cols-4"
          >
            {workers.map((person) => (
              <li key={person.id} className="min-w-0">
                <GigWorkerTile person={person} photos={portfolios[person.id] ?? []} />
              </li>
            ))}
          </ul>
        )}
        <PageNav
          path={path}
          page={paging.page}
          total={paging.total}
          hasMore={hasMorePages({ page: paging.page, pageSize: paging.pageSize, total: paging.total, received: workers.length })}
          params={{ q: query, skill, city, availability }}
        />
      </div>
      </div>
    </div>
  );
}

function GigWorkerTile({
  person,
  photos,
}: Readonly<{
  person: PublicProfile;
  photos: { image_url: string; caption: string | null }[];
}>) {
  const facts = publicCardFacts(person);
  const href = personPublicHref(person.handle, person.occupationMode);
  const thumbs = photos.slice(0, 3);
  const hue = hueFromId(person.id);
  const mark = facts.trade || initialsFromName(person.fullName);

  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-card)] transition-[transform,box-shadow,border-color] duration-200 hover:border-border-strong hover:shadow-[var(--shadow-md)] motion-reduce:transition-none active:scale-[0.997] motion-reduce:active:scale-100">
      {thumbs.length > 0 ? (
        <div
          className={cn(
            "grid gap-px border-b border-border bg-border",
            thumbs.length === 1 && "grid-cols-1",
            thumbs.length === 2 && "grid-cols-2",
            thumbs.length >= 3 && "grid-cols-3",
          )}
        >
          {thumbs.map((photo) => (
            <PhotoFrame
              key={photo.image_url}
              src={photo.image_url}
              alt={photo.caption || `${person.fullName} site photo`}
              className="aspect-[4/3] w-full"
              fallbackLabel={initialsFromName(person.fullName)}
              fallbackHue={hue}
              fallbackTone="workshop"
            />
          ))}
        </div>
      ) : (
        <PhotoFrame
          src={null}
          alt={`${person.fullName} site work`}
          className="aspect-[21/9] w-full border-b border-border"
          fallbackLabel={mark}
          fallbackHue={hue}
          fallbackTone="workshop"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-3.5 sm:p-4">
        <div className="flex min-w-0 items-start gap-3">
          <InitialsAvatar
            initials={initialsFromName(person.fullName)}
            hue={hue}
            size={48}
            src={person.avatarPath}
            className="ring-2 ring-white"
          />
          <div className="min-w-0 flex-1">
            <h2 className="min-w-0">
              <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "text-[16px]")}>
                {person.fullName}
              </Link>
            </h2>
            {person.headline ? (
              <p className="mt-0.5 line-clamp-2 text-sm leading-5 text-text-secondary">{person.headline}</p>
            ) : null}
            <DirectoryMeta items={[facts.city, facts.trade]} className="mt-1" />
          </div>
        </div>
        <div className={cn("mt-auto flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={person.id} />
          {facts.trade ? <Badge variant="outline">{facts.trade}</Badge> : null}
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
          {thumbs.length > 0 ? (
            <span className="type-meta text-muted-foreground">
              {thumbs.length} site {thumbs.length === 1 ? "photo" : "photos"}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
