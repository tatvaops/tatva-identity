import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, BookOpen, Building2, Briefcase, ChevronRight, HardHat, Hammer, Layers, MessagesSquare, Package, UserRound, Wrench } from "lucide-react";
import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, ErrorState, QueryNotice } from "@/components/states/empty-state";
import { PostCard } from "@/features/feed/feed-ui";
import { GigResult, JobResult, OrgResult, ProjectResult } from "@/features/search/result-rows";
import { SEARCH_PREVIEW, browsePageSizes, type SearchGroup } from "@/features/search/browse-sizes";
import { searchReadState } from "@/features/search/read-failures";
import { RecentSearches } from "@/features/search/recent-searches";
import { SearchBox } from "@/features/search/search-box";
import { ServiceRow } from "@/features/search/service-row";
import { FOCUS_RING, PillNav, SURFACE, SectionHead, plural } from "@/features/search/utility-kit";
import { searchNetwork } from "@/lib/data/discovery";
import { getAuthContext } from "@/lib/data/query";
import { getConnectionStates, getOrganisationsByIds } from "@/lib/data/network";
import { loadPostCardContexts } from "@/lib/data/post-cards";
import { createServerSupabase } from "@/lib/supabase/server";
import { searchAppearanceProfileIds } from "@/lib/domain/search-appearances";
import { firstPartyAnalyticsEnabled } from "@/lib/config";
import { cn } from "@/lib/utils";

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
type Group = SearchGroup;

/** Where each kind of result has a full directory of its own. */
const DIRECTORY: Record<Group, { href: string; label: string } | null> = {
  people: { href: "/professionals", label: "All professionals" },
  organisations: { href: "/companies", label: "All organisations" },
  projects: { href: "/projects", label: "All projects" },
  jobs: { href: "/jobs", label: "All jobs" },
  gigs: { href: "/gigs", label: "All gigs" },
  skills: { href: "/skills", label: "All skills" },
  services: { href: "/services", label: "All services" },
  posts: null,
};

/** Rows shown per group on the combined view; the group's own view shows every match. */
const PREVIEW = SEARCH_PREVIEW;

const TEXT_LINK = cn("inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING);

function searchHref(query: string, entity: SearchEntity) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (entity !== "all") params.set("type", entity);
  const text = params.toString();
  return text ? `/search?${text}` : "/search";
}

/** Public directories, shown beside results on wide screens. Links only: no counts are claimed. */
const BROWSE = [
  { href: "/professionals", label: "Professionals", icon: UserRound },
  { href: "/gig-workers", label: "Gig workers", icon: HardHat },
  { href: "/service-brands", label: "Service brands", icon: Building2 },
  { href: "/product-brands", label: "Product brands", icon: Package },
  { href: "/projects", label: "Projects", icon: Layers },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/gigs", label: "Gigs", icon: Hammer },
  { href: "/services", label: "Services", icon: Wrench },
  { href: "/journals", label: "Site journals", icon: BookOpen },
  { href: "/forums", label: "Brand forum", icon: MessagesSquare },
] as const;

function BrowseRail() {
  return (
    <aside className="hidden min-w-0 xl:sticky xl:top-20 xl:block xl:self-start" aria-labelledby="search-browse-title">
      <div className={cn(SURFACE, "overflow-hidden")}>
        <h2 id="search-browse-title" className="px-4 pb-1 pt-3.5 text-sm font-semibold tracking-[-0.01em] text-foreground">
          Browse directories
        </h2>
        <p className="px-4 pb-2 text-[13px] leading-5 text-muted-foreground">Every public list on the network, with its own filters.</p>
        <ul className="border-t border-border/70 p-1.5">
          {BROWSE.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "group flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-text-secondary transition-colors duration-150 ease-out hover:bg-[color-mix(in_srgb,var(--brand)_5%,white)] hover:text-foreground motion-reduce:transition-none",
                  FOCUS_RING,
                )}
              >
                <item.icon className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" strokeWidth={1.75} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/50 group-hover:text-brand" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

export async function SearchView({
  initialQuery = "",
  entity = "all",
}: {
  initialQuery?: string;
  entity?: SearchEntity;
}) {
  // Shared with the layout within one request, so reading it first costs nothing extra.
  const session = await getAuthContext();
  // Without a query the page is a preview of each kind, so only that much is loaded.
  const results = await searchNetwork(initialQuery, browsePageSizes(entity), session.userId);
  // Text with nothing to search for ("%") lists the same preview as no text, so it must not be called a match.
  const query = results.query ? initialQuery.trim() : "";
  // Only the posts this view will print: a preview on the combined view, none on another kind's view.
  const shownPosts =
    entity === "all" ? results.posts.slice(0, PREVIEW.posts) : entity === "posts" ? results.posts : [];
  // Who is hiring, for the jobs and gigs this view prints, read the same way /jobs and /gigs read it.
  const shownOpenings = [
    ...(entity === "all" ? results.jobs.slice(0, PREVIEW.jobs) : entity === "jobs" ? results.jobs : []),
    ...(entity === "all" ? results.gigs.slice(0, PREVIEW.gigs) : entity === "gigs" ? results.gigs : []),
  ];
  const [peopleStates, postContexts, openingOrganisations] = await Promise.all([
    getConnectionStates(
      session.userId,
      results.people.map((person) => person.id),
    ),
    loadPostCardContexts(shownPosts, session.userId),
    getOrganisationsByIds(shownOpenings.map((opening) => opening.organisationId)),
  ]);
  const orgById = new Map(openingOrganisations.map((org) => [org.id, org]));
  if (firstPartyAnalyticsEnabled() && query && results.people.length > 0) {
    const supabase = await createServerSupabase();
    const ids = searchAppearanceProfileIds(
      results.people.map((person) => person.id),
      session.userId,
      initialQuery,
    );
    if (supabase && ids.length > 0) {
      await supabase.rpc("record_search_appearances", {
        profile_ids: ids,
        search_query: query,
      });
    }
  }

  const counts: Record<Group, number> = {
    people: results.people.length,
    organisations: results.companies.length,
    projects: results.projects.length,
    jobs: results.jobs.length,
    gigs: results.gigs.length,
    skills: results.skills.length,
    services: results.services.length,
    posts: results.posts.length,
  };
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const totalShown = entity === "all" ? total : counts[entity];
  const entityLabel = ENTITY_FILTERS.find(([value]) => value === entity)?.[1] ?? "All";
  // A kind whose read failed has an empty list: with nothing else to show that is an
  // error, and beside other rows the missing kinds are named instead of passing as "no matches".
  const { hardError, missingTitle } = searchReadState({
    entity,
    failedKinds: results.failedKinds,
    partialKinds: results.partialKinds,
    totalShown,
    configured: results.meta.configured,
    error: results.meta.error,
  });

  const show = (kind: Group) => (entity === "all" || entity === kind) && counts[kind] > 0;
  /** On the combined view each group is a preview; its own view lists every match. */
  const take = <T,>(kind: Group, rows: readonly T[]) => (entity === "all" ? rows.slice(0, PREVIEW[kind]) : [...rows]);

  function group(kind: Group, title: string, children: ReactNode) {
    if (!show(kind)) return null;
    const count = counts[kind];
    const clipped = entity === "all" && count > PREVIEW[kind];
    const directory = DIRECTORY[kind];
    // With a query: "Show all N" opens the group. Without one the lists are a first
    // page of the network, so the link goes to the full directory and no total is claimed.
    const link = query
      ? clipped
        ? { href: searchHref(query, kind), label: `Show all ${count}` }
        : null
      : (directory ?? (clipped ? { href: searchHref(query, kind), label: "See more" } : null));
    return (
      <section key={kind} className="min-w-0" aria-labelledby={`search-group-${kind}`}>
        <SectionHead
          id={`search-group-${kind}`}
          title={title}
          count={query ? count : null}
          href={link?.href}
          hrefLabel={link?.label}
        />
        {children}
      </section>
    );
  }

  const pills = ENTITY_FILTERS.filter(([value]) => value === "all" || value === entity || counts[value] > 0).map(
    ([value, label]) => ({
      href: searchHref(query, value),
      label,
      // Counts are shown for a query only; each kind is capped at one page of matches.
      count: query ? (value === "all" ? total : counts[value]) : null,
      active: entity === value,
    }),
  );

  return (
    <div className="min-w-0">
      <SearchBox key={`${initialQuery}-${entity}`} initialQuery={initialQuery} size="page" entity={entity} />
      <RecentSearches query={query} />

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[13rem_minmax(0,1fr)_16rem]">
        <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <p className="mb-1.5 hidden px-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground lg:block">
            {query ? "Results" : "Browse"}
          </p>
          {/* Links to filtered result pages: nav + aria-current, not tabs. */}
          <PillNav items={pills} label="Search category" rail />
        </aside>

        <div className="min-w-0 space-y-6">
          {query && !hardError && totalShown > 0 ? (
            <p className="text-[13px] tabular-nums text-muted-foreground" role="status">
              <span className="font-semibold text-foreground">{totalShown}</span> {plural(totalShown, "match", "matches")} for
              “{query}”{entity !== "all" ? ` in ${entityLabel}` : ""}
            </p>
          ) : null}
          {!query && !hardError && totalShown > 0 ? (
            <p className="text-[13px] leading-5 text-muted-foreground">
              Type a name, trade, city or company above. Until then, this is what is on the network now.
            </p>
          ) : null}
          <QueryNotice configured={results.meta.configured} error={hardError} variant="inline" />
          {missingTitle ? (
            <ErrorState title={missingTitle} variant="inline" homeHref={null} />
          ) : null}
          {hardError ? null : totalShown === 0 ? (
            <EmptyState
              title={
                query
                  ? entity === "all"
                    ? `Nothing matches “${query}”`
                    : `No ${entityLabel.toLowerCase()} match “${query}”`
                  : "Nothing is published here yet"
              }
              body={
                query
                  ? "Search covers public people, organisations, projects, jobs, gigs, skills, services and posts. Try a shorter word, a trade or a city."
                  : "People, organisations, projects and openings appear here once they are published."
              }
              action={
                <>
                  {query && entity !== "all" && total > 0 ? (
                    <Link href={searchHref(query, "all")} className={TEXT_LINK}>
                      See all {total} {plural(total, "match", "matches")}
                    </Link>
                  ) : null}
                  <Link href="/professionals" className={TEXT_LINK}>
                    Browse professionals
                  </Link>
                  <Link href="/companies" className={TEXT_LINK}>
                    Browse organisations
                  </Link>
                </>
              }
            />
          ) : (
            <>
              {group(
                "people",
                "People",
                <DirectoryList>
                  {take("people", results.people).map((p) => (
                    <DirectoryListItem key={p.id}>
                      <PersonCard profile={p} connectionState={peopleStates.get(p.id) ?? "connect"} />
                    </DirectoryListItem>
                  ))}
                </DirectoryList>,
              )}
              {group(
                "organisations",
                "Organisations",
                <DirectoryList>
                  {take("organisations", results.companies).map((o) => (
                    <DirectoryListItem key={o.id}>
                      <OrgResult org={o} />
                    </DirectoryListItem>
                  ))}
                </DirectoryList>,
              )}
              {group(
                "projects",
                "Projects",
                <DirectoryList>
                  {take("projects", results.projects).map((p) => (
                    <DirectoryListItem key={p.id}>
                      <ProjectResult project={p} />
                    </DirectoryListItem>
                  ))}
                </DirectoryList>,
              )}
              {group(
                "jobs",
                "Jobs",
                <DirectoryList>
                  {take("jobs", results.jobs).map((j) => (
                    <DirectoryListItem key={j.id}>
                      <JobResult job={j} organisation={orgById.get(j.organisationId) ?? null} />
                    </DirectoryListItem>
                  ))}
                </DirectoryList>,
              )}
              {group(
                "gigs",
                "Gigs",
                <DirectoryList>
                  {take("gigs", results.gigs).map((g) => (
                    <DirectoryListItem key={g.id}>
                      <GigResult gig={g} organisation={orgById.get(g.organisationId) ?? null} />
                    </DirectoryListItem>
                  ))}
                </DirectoryList>,
              )}
              {group(
                "services",
                "Services",
                <ul className="grid min-w-0 gap-2.5 sm:grid-cols-2">
                  {take("services", results.services).map((s) => (
                    <li key={s.id} className="min-w-0">
                      <ServiceRow service={s} />
                    </li>
                  ))}
                </ul>,
              )}
              {group(
                "skills",
                "Skills",
                <ul className="flex flex-wrap gap-2">
                  {take("skills", results.skills).map((s) => (
                    <li key={s.id}>
                      <Link
                        // Searched without a seeded skill's closing "(demo)": the search turns brackets into spaces, so the label would match nothing.
                        href={`/search?q=${encodeURIComponent(s.name.replace(/\s*\(demo\)\s*$/i, ""))}`}
                        className={cn(
                          "inline-flex min-h-11 items-center rounded-full border border-border bg-white px-3.5 text-sm text-foreground transition-colors duration-150 ease-out hover:border-border-strong hover:text-brand motion-reduce:transition-none sm:min-h-9",
                          FOCUS_RING,
                        )}
                      >
                        {s.name}
                      </Link>
                    </li>
                  ))}
                </ul>,
              )}
              {group(
                "posts",
                "Posts",
                <div className="space-y-3">
                  {shownPosts.map((p) => (
                    <PostCard key={p.id} post={p} {...postContexts[p.id]} />
                  ))}
                </div>,
              )}
              {entity !== "all" && DIRECTORY[entity] ? (
                <Link
                  href={DIRECTORY[entity].href}
                  className={cn("inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium text-brand hover:underline", FOCUS_RING)}
                >
                  {DIRECTORY[entity].label}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              ) : null}
            </>
          )}
        </div>
        <BrowseRail />
      </div>
    </div>
  );
}
