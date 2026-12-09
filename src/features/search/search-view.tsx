import Link from "next/link";
import { CompanyCard, GigCard, JobCard, PersonCard, ProjectCard, ServiceCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PostCard } from "@/features/feed/feed-ui";
import { SearchBox } from "@/features/search/search-box";
import { searchNetwork } from "@/lib/data/discovery";
import { getAuthContext, hardDirectoryError } from "@/lib/data/query";
import { getConnectionStates } from "@/lib/data/network";
import { createServerSupabase } from "@/lib/supabase/server";
import { searchAppearanceProfileIds } from "@/lib/domain/search-appearances";
import { firstPartyAnalyticsEnabled } from "@/lib/config";

const ENTITY_FILTERS = [
  ["all", "All"],
  ["people", "People"],
  ["organisations", "Organisations"],
  ["projects", "Projects"],
  ["jobs", "Jobs"],
  ["gigs", "Gigs"],
  ["skills", "Skills"],
  ["services", "Services"],
  ["posts", "Posts"],
] as const;

export type SearchEntity = (typeof ENTITY_FILTERS)[number][0];

function SearchResultGroup({
  title,
  children,
  count,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <section className="min-w-0 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-400">
      <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-border pb-1.5 sm:mb-3 sm:pb-2">
        <h2 className="type-section text-foreground">{title}</h2>
        <p className="type-meta tabular-nums">
          {count} {count === 1 ? "result" : "results"}
        </p>
      </div>
      {children}
    </section>
  );
}

export async function SearchView({
  initialQuery = "",
  entity = "all",
}: {
  initialQuery?: string;
  entity?: SearchEntity;
}) {
  const results = await searchNetwork(initialQuery);
  const session = await getAuthContext();
  const peopleStates = await getConnectionStates(
    session.userId,
    results.people.map((person) => person.id),
  );
  if (firstPartyAnalyticsEnabled() && initialQuery.trim() && results.people.length > 0) {
    const supabase = await createServerSupabase();
    const ids = searchAppearanceProfileIds(
      results.people.map((person) => person.id),
      session.userId,
      initialQuery,
    );
    if (supabase && ids.length > 0) {
      await supabase.rpc("record_search_appearances", {
        profile_ids: ids,
        search_query: initialQuery.trim(),
      });
    }
  }
  const show = (kind: SearchEntity) => entity === "all" || entity === kind;
  const empty =
    (show("people") ? results.people.length : 0) +
      (show("organisations") ? results.companies.length : 0) +
      (show("jobs") ? results.jobs.length : 0) +
      (show("gigs") ? results.gigs.length : 0) +
      (show("projects") ? results.projects.length : 0) +
      (show("posts") ? results.posts.length : 0) +
      (show("skills") ? results.skills.length : 0) +
      (show("services") ? results.services.length : 0) ===
    0;

  const totalShown =
    (show("people") ? results.people.length : 0) +
    (show("organisations") ? results.companies.length : 0) +
    (show("jobs") ? results.jobs.length : 0) +
    (show("gigs") ? results.gigs.length : 0) +
    (show("projects") ? results.projects.length : 0) +
    (show("posts") ? results.posts.length : 0) +
    (show("skills") ? results.skills.length : 0) +
    (show("services") ? results.services.length : 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="space-y-2.5 sm:space-y-3.5">
        <SearchBox key={`${initialQuery}-${entity}`} initialQuery={initialQuery} size="page" entity={entity} />
        {/* Links to filtered result pages — nav + aria-current, not tabs. */}
        <nav aria-label="Search category" className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul className="flex min-w-min gap-1 sm:gap-1.5 sm:flex-wrap">
            {ENTITY_FILTERS.map(([value, label]) => {
              const active = entity === value;
              return (
                <li key={value}>
                  <Link
                    href={`/search?q=${encodeURIComponent(initialQuery)}&type=${value}`}
                    aria-current={active ? "page" : undefined}
                    className={
                      active
                        ? "inline-flex min-h-9 items-center rounded-md bg-brand px-2.5 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:px-3"
                        : "inline-flex min-h-9 items-center rounded-md border border-border bg-white px-2.5 text-sm text-text-secondary hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:px-3"
                    }
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {!empty && initialQuery.trim() ? (
          <p className="type-meta">
            {totalShown} {totalShown === 1 ? "match" : "matches"} for “{initialQuery.trim()}”
            {entity !== "all" ? ` in ${ENTITY_FILTERS.find(([value]) => value === entity)?.[1] ?? entity}` : ""}
          </p>
        ) : null}
      </div>
      <QueryNotice
        configured={results.meta.configured}
        error={hardDirectoryError(results.meta, totalShown)}
      />
      {hardDirectoryError(results.meta, totalShown) ? null : empty ? (
        <EmptyState
          title={initialQuery ? "Nothing matches that search yet" : "Search the live network"}
          body={
            initialQuery
              ? "Only public people, organisations, projects, jobs, and gigs in the database are searched."
              : "Find professionals, gig workers, organisations, projects, jobs, and gigs — nothing decorative."
          }
        />
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {show("people") && (
            <SearchResultGroup title="People" count={results.people.length}>
              <DirectoryList>
                {results.people.map((p) => (
                  <DirectoryListItem key={p.id}>
                    <PersonCard profile={p} connectionState={peopleStates.get(p.id) ?? "connect"} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </SearchResultGroup>
          )}
          {show("organisations") && (
            <SearchResultGroup title="Organisations" count={results.companies.length}>
              <DirectoryList>
                {results.companies.map((o) => (
                  <DirectoryListItem key={o.id}>
                    <CompanyCard org={o} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </SearchResultGroup>
          )}
          {show("jobs") && (
            <SearchResultGroup title="Jobs" count={results.jobs.length}>
              <DirectoryList>
                {results.jobs.map((j) => (
                  <DirectoryListItem key={j.id}>
                    <JobCard job={j} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </SearchResultGroup>
          )}
          {show("gigs") && (
            <SearchResultGroup title="Gigs" count={results.gigs.length}>
              <DirectoryList>
                {results.gigs.map((g) => (
                  <DirectoryListItem key={g.id}>
                    <GigCard gig={g} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </SearchResultGroup>
          )}
          {show("projects") && (
            <SearchResultGroup title="Projects" count={results.projects.length}>
              <DirectoryList>
                {results.projects.map((p) => (
                  <DirectoryListItem key={p.id}>
                    <ProjectCard project={p} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </SearchResultGroup>
          )}
          {show("skills") && (
            <SearchResultGroup title="Skills" count={results.skills.length}>
              <div className="flex flex-wrap gap-2">
                {results.skills.map((s) => (
                  <Link key={s.id} href={`/search?q=${encodeURIComponent(s.name)}`} className="rounded-md border border-border px-3 py-1 text-sm">
                    {s.name}
                  </Link>
                ))}
              </div>
            </SearchResultGroup>
          )}
          {show("services") && (
            <SearchResultGroup title="Services" count={results.services.length}>
              <DirectoryList>
                {results.services.map((s) => (
                  <DirectoryListItem key={s.id}>
                    <ServiceCard service={s} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            </SearchResultGroup>
          )}
          {show("posts") && (
            <SearchResultGroup title="Posts" count={results.posts.length}>
              <div className="space-y-3">
                {results.posts.map((p) => (
                  <PostCard key={p.id} post={p} />
                ))}
              </div>
            </SearchResultGroup>
          )}
        </div>
      )}
    </div>
  );
}
