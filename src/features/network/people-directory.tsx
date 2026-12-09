import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { FilterDrawer } from "@/components/layout/filter-drawer";
import { Input } from "@/components/ui/input";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PageNav } from "@/components/layout/page-nav";
import { listPublicProfiles } from "@/lib/data/network";
import { hardDirectoryError } from "@/lib/data/query";

function PeopleFilters({
  query,
  city,
  availability,
  skill,
}: {
  query?: string;
  city?: string;
  availability?: string;
  skill?: string;
}) {
  return (
    <form className="space-y-4" method="get" role="search" aria-label="Filter professionals">
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-foreground" htmlFor="people-q">
          Name, trade or skill
        </label>
        <Input id="people-q" name="q" type="search" defaultValue={query} placeholder="e.g. site supervisor" className="h-11 sm:h-10" />
      </div>
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-foreground" htmlFor="people-skill">
          Skill or trade
        </label>
        <Input id="people-skill" name="skill" defaultValue={skill} placeholder="Any skill" className="h-11 sm:h-10" />
      </div>
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-foreground" htmlFor="people-city">
          Location
        </label>
        <Input id="people-city" name="city" defaultValue={city} placeholder="Any city" className="h-11 sm:h-10" />
      </div>
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-foreground" htmlFor="people-availability">
          Availability
        </label>
        <select
          id="people-availability"
          name="availability"
          defaultValue={availability}
          className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10"
        >
          <option value="">Any availability</option>
          <option value="open_to_gigs">Open to gigs</option>
          <option value="open_to_jobs">Open to jobs</option>
          <option value="available_immediately">Available immediately</option>
          <option value="open_to_opportunities">Open to opportunities</option>
          <option value="not_looking">Not looking</option>
        </select>
      </div>
      <button
        type="submit"
        className="pressable inline-flex h-11 w-full items-center justify-center rounded-md bg-brand text-sm font-medium text-primary-foreground hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:h-10"
      >
        Apply filters
      </button>
    </form>
  );
}

export async function PeopleDirectory({
  query,
  city,
  availability,
  skill,
  page = 1,
}: {
  query?: string;
  city?: string;
  availability?: string;
  skill?: string;
  page?: number;
}) {
  const pageSize = 24;
  const people = await listPublicProfiles({ query, city, availability, skill }, { page, pageSize });
  const noticeError = hardDirectoryError(people.meta, people.data.length);
  return (
    <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-5">
      <FilterDrawer title="Filters">
        <div className="h-fit rounded-lg border border-border bg-white p-3.5 sm:p-4">
          <PeopleFilters query={query} city={city} availability={availability} skill={skill} />
        </div>
      </FilterDrawer>
      <div className="min-w-0">
        <QueryNotice configured={people.meta.configured} error={noticeError} />
        {noticeError ? null : people.data.length === 0 ? (
          <EmptyState
            title="No professionals match"
            body="Try another location, skill, or availability. Only published public passports are listed."
          />
        ) : (
          <DirectoryList>
            {people.data.map((p) => (
              <DirectoryListItem key={p.id}>
                <PersonCard profile={p} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
        <PageNav
          path="/people"
          page={page}
          hasMore={people.data.length === pageSize}
          total={people.total}
          params={{ q: query, city, availability, skill }}
        />
      </div>
    </div>
  );
}
