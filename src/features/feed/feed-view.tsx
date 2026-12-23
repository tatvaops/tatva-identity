import type { ReactNode } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import {
  Bookmark,
  Briefcase,
  Building2,
  ChevronRight,
  CircleCheck,
  FolderKanban,
  Layers,
  NotebookPen,
  ShieldCheck,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { publicCardFacts } from "@/components/cards/entity-cards";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar, OrgMonogram, orgInitials } from "@/components/identity/visuals";
import { DesktopSidebar } from "@/components/layout/app-shell";
import { PageNav } from "@/components/layout/page-nav";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { SampleFold } from "@/components/states/sample-fold";
import { FEED_FOLLOWING_FEATURE } from "@/features/feed/feed-features";
import { FEED_VIEWS, feedViewHref, railRows, type FeedViewKind } from "@/features/feed/feed-filter";
import { feedHasMore, feedPageAllHidden, feedPageBeyondTotal, feedPastEnd } from "@/features/feed/feed-paging";
import { PostCard, PostComposer } from "@/features/feed/feed-ui";
import { listFollowingPosts } from "@/features/feed/following-feed";
import { cn } from "@/lib/utils";
import { getAuthContext, hardDirectoryError } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { gigFacts, jobFacts, placeBesideName } from "@/lib/domain/opening-facts";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { partitionSamples, SAMPLE_FOLD_FEATURE } from "@/lib/domain/sample-records";
import { isFeatureEnabled } from "@/lib/features/flags";
import {
  getOrganisationsByIds,
  listFeedPosts,
  listGigs,
  listJobs,
  listOrganisations,
  listPublicProfiles,
} from "@/lib/data/network";
import { loadOpeningsForYou, type FeedOpening, type FeedOpenings } from "@/lib/data/jobs-for-you";
import { loadPostCardContexts } from "@/lib/data/post-cards";
import type { PostCardContexts } from "@/lib/domain/post-card-context";
import type { AuthContext, Post, QueryMeta } from "@/lib/types/identity";

const PAGE_SIZE = 20;
/** Rows a side rail shows. */
const RAIL_SHOWN = 3;
/** Rows read for a rail while sample listings fold away, so live and curated rows can lead it. */
const RAIL_POOL = 8;
/** People the People rail shows. */
const PEOPLE_RAIL_SHOWN = 4;
/** People read for that rail, so live members can lead it ahead of demonstration profiles. */
const PEOPLE_RAIL_POOL = 12;

const SHORTCUT =
  "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text-secondary transition-colors duration-150 hover:bg-surface-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none lg:min-h-10";
const RAIL_ROW =
  "group flex min-h-14 items-center gap-3 px-3.5 py-2.5 transition-colors duration-150 hover:bg-surface-muted/50 focus-visible:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none";
const RAIL_TITLE = "truncate text-sm font-semibold text-foreground group-hover:text-brand";
/**
 * A side-rail row's title: a second line rather than a cut mid-word. Its row is `items-start`, so the
 * 20px Demo chip sits beside the first line.
 */
const RAIL_TITLE_WRAP = "line-clamp-2 min-w-0 break-words text-sm font-semibold leading-5 text-foreground group-hover:text-brand";
const RAIL_META = "truncate text-[13px] leading-5 text-muted-foreground";
/** A person's headline in the People rail: a sentence, so two lines before it is cut. */
const RAIL_HEADLINE = "line-clamp-2 break-words text-[13px] leading-5 text-muted-foreground";
/** Pay on its own line under a rail row's meta: never cut, so a long label wraps. */
const RAIL_PAY = "block text-[13px] font-semibold leading-5 tabular-nums text-foreground [overflow-wrap:anywhere]";
const RAIL_DOWN = "This list could not be loaded just now.";
const TEXT_LINK =
  "inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

/** One page of the feed, whichever view it comes from, with the states the list can be in. */
type FeedPage = {
  posts: Post[];
  meta: QueryMeta;
  /** A failed read: shown instead of the list, never as an empty feed. */
  error: string | null;
  pastEnd: boolean;
  allHidden: boolean;
  total: number | null;
  /** Following only: people and organisations the view draws from; null when unknown. */
  sources: number | null;
};

/** Every post on the network, less people the viewer blocked or muted. */
async function loadEveryonePage(viewerId: string | null, page: number): Promise<FeedPage> {
  const posts = await listFeedPosts({ viewerId, page, pageSize: PAGE_SIZE });
  const readError = hardDirectoryError(posts.meta, posts.data.length);
  // A page past the last post comes back from the database as a failed read. Before calling
  // that an outage, one small read of the first page gives the real total to compare against.
  const head = readError && page > 1 ? await listFeedPosts({ page: 1, pageSize: 1 }) : null;
  const headTotal = head && !head.meta.error && typeof head.total === "number" ? head.total : null;
  const beyondTotal = feedPageBeyondTotal({ page, pageSize: PAGE_SIZE, total: headTotal });
  const shown = { page, pageSize: PAGE_SIZE, rowCount: posts.data.length, total: posts.total };
  return {
    posts: posts.data,
    meta: posts.meta,
    error: beyondTotal ? null : readError,
    pastEnd: beyondTotal || (!readError && feedPastEnd(shown)),
    allHidden: !readError && feedPageAllHidden(shown),
    total: typeof posts.total === "number" ? posts.total : headTotal,
    sources: null,
  };
}

/** Posts by the viewer's connections and the people and organisations they follow. */
async function loadFollowingPage(viewerId: string, page: number): Promise<FeedPage> {
  const result = await listFollowingPosts({ viewerId, page, pageSize: PAGE_SIZE });
  const error = hardDirectoryError(result.meta, result.data.length);
  const total = typeof result.total === "number" ? result.total : null;
  return {
    posts: result.data,
    meta: result.meta,
    error,
    pastEnd: !error && feedPastEnd({ page, pageSize: PAGE_SIZE, rowCount: result.data.length, total }),
    // Blocked and muted people are left out before the read, so a page is never emptied by them.
    allHidden: false,
    total,
    sources: result.sources,
  };
}

/**
 * "Openings for you" on the feed's first page: open jobs and gigs that name the
 * member's own trade, skills or places. Null for visitors, with the switch off,
 * when nothing fits, or when a read fails: the feed then looks as it did.
 */
async function loadFeedOpenings(): Promise<FeedOpenings | null> {
  try {
    const openings = await loadOpeningsForYou();
    return openings && openings.items.length > 0 ? openings : null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/** The openings beside the feed, with the organisations that posted the jobs. */
async function loadRailOpenings(pageSize: number) {
  const [jobs, gigs] = await Promise.all([listJobs({}, { pageSize }), listGigs({}, { pageSize })]);
  const organisations = await getOrganisationsByIds(jobs.data.map((job) => job.organisationId));
  return { jobs, gigs, orgById: new Map(organisations.map((org) => [org.id, org] as const)) };
}

export async function FeedView({
  compose = false,
  page = 1,
  view,
}: {
  compose?: boolean;
  page?: number;
  /**
   * The view from `?view=` (parseFeedView). Left out, the page shows every post and no view
   * switch, exactly as before the switch existed.
   */
  view?: FeedViewKind;
}) {
  const session = await getAuthContext();
  const currentPage = Math.max(1, page);
  const signedIn = Boolean(session.userId);
  const [followingOn, foldSamples] = await Promise.all([
    view !== undefined && signedIn ? isFeatureEnabled(FEED_FOLLOWING_FEATURE) : false,
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
  ]);
  const activeView: FeedViewKind = followingOn && view === "following" ? "following" : "all";
  const feed =
    activeView === "following" && session.userId
      ? await loadFollowingPage(session.userId, currentPage)
      : await loadEveryonePage(session.userId, currentPage);
  const railPool = foldSamples ? RAIL_POOL : RAIL_SHOWN;
  const [contexts, people, companies, { jobs, gigs, orgById }, forYou] = await Promise.all([
    loadPostCardContexts(feed.posts, session.userId),
    listPublicProfiles(
      { excludeIds: session.userId ? [session.userId] : [] },
      { pageSize: PEOPLE_RAIL_POOL, order: "recent", withCount: false },
    ),
    listOrganisations(undefined, undefined, { pageSize: railPool }),
    loadRailOpenings(railPool),
    // Read with the rest, so the strip never pops in above the composer.
    signedIn && currentPage === 1 && !compose ? loadFeedOpenings() : null,
  ]);
  // Machine-made "Demonstration network post…" filler folds away; curated sample posts stay in line.
  const { primary, samples } = partitionSamples(feed.posts, { enabled: foldSamples });
  const railOrganisations = railRows(companies.data, RAIL_SHOWN, foldSamples);
  const railJobs = railRows(jobs.data, RAIL_SHOWN, foldSamples);
  const railGigs = railRows(gigs.data, RAIL_SHOWN, foldSamples);
  // Live members lead the People rail; demonstration profiles only fill the places left.
  const railPeople = [
    ...people.data.filter((person) => !isDemoRecordId(person.id)),
    ...people.data.filter((person) => isDemoRecordId(person.id)),
  ].slice(0, PEOPLE_RAIL_SHOWN);

  return (
    <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[220px_minmax(0,640px)_300px] xl:justify-center">
      <FeedSidebar session={session} />
      <section className="mx-auto w-full min-w-0 max-w-[640px] lg:mx-0 lg:max-w-none" aria-labelledby="feed-title">
        <header className="flex min-h-12 items-center justify-between gap-3 pb-3 sm:pb-4">
          <h1 id="feed-title" className="type-title text-foreground">
            Feed
          </h1>
          {followingOn ? <FeedViewSwitch view={activeView} /> : null}
        </header>
        <div className="space-y-3 sm:space-y-3.5">
          {forYou ? <OpeningsForYouStrip openings={forYou} /> : null}
          <QueryNotice configured={feed.meta.configured} error={feed.error} variant="inline" />
          <PostComposer openOnMount={compose} />
          <FeedPosts
            feed={feed}
            view={activeView}
            primary={primary}
            samples={samples}
            contexts={contexts}
            signedIn={signedIn}
          />
        </div>
        <PageNav
          path="/feed"
          page={currentPage}
          hasMore={feedHasMore({
            page: currentPage,
            pageSize: PAGE_SIZE,
            total: feed.total,
            rowCount: feed.posts.length,
          })}
          total={feed.total ?? undefined}
          pageSize={PAGE_SIZE}
          params={{
            compose: compose ? "1" : undefined,
            view: activeView === "following" ? "following" : undefined,
          }}
        />
      </section>
      <aside className="hidden xl:block" aria-label="Across the network">
        <div className="space-y-4">
          {forYou ? <OpeningsForYouRail openings={forYou} /> : null}
          <Rail
            title="People"
            href="/professionals"
            linkLabel="All people"
            empty={people.meta.error ? RAIL_DOWN : "No public passports yet."}
          >
            {railPeople.map((person) => {
              const facts = publicCardFacts(person);
              return (
                <Link
                  key={person.id}
                  href={personPublicHref(person.handle, person.occupationMode)}
                  className={RAIL_ROW}
                >
                  <InitialsAvatar
                    initials={initialsFromName(person.fullName)}
                    hue={hueFromId(person.id)}
                    size={40}
                    src={person.avatarPath}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-start gap-1.5">
                      <span className={RAIL_TITLE_WRAP}>{person.fullName}</span>
                      <DemoBadge id={person.id} />
                    </span>
                    <span className={RAIL_HEADLINE}>
                      {person.headline || [facts.trade, facts.city].filter(Boolean).join(" · ") || "Public passport"}
                    </span>
                  </span>
                  <ChevronRight className={RAIL_CHEVRON} aria-hidden />
                </Link>
              );
            })}
          </Rail>
          <Rail
            title="Organisations"
            href="/companies"
            linkLabel="All organisations"
            empty={companies.meta.error ? RAIL_DOWN : "No organisations yet."}
          >
            {railOrganisations.map((org) => (
              <Link key={org.id} href={brandPublicHref(org.passportKind, org.slug)} className={RAIL_ROW}>
                <InitialsAvatar
                  initials={orgInitials(org.name)}
                  hue={hueFromId(org.id)}
                  size={40}
                  src={org.logoPath}
                  className="rounded-lg"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-start gap-1.5">
                    <span className={RAIL_TITLE_WRAP}>{org.name}</span>
                    <DemoBadge id={org.id} />
                  </span>
                  <span className={cn(RAIL_META, "block")}>
                    {[org.industry, org.city].filter(Boolean).join(" · ") || org.tagline || "Organisation"}
                  </span>
                </span>
                <ChevronRight className={RAIL_CHEVRON} aria-hidden />
              </Link>
            ))}
          </Rail>
          <Rail
            title="Open roles"
            href="/careers"
            linkLabel="All careers"
            empty={jobs.meta.error ? RAIL_DOWN : "No open roles yet."}
          >
            {railJobs.map((job) => {
              const facts = jobFacts(job);
              const organisation = orgById.get(job.organisationId)?.name;
              return (
                <RailOpeningRow
                  key={job.id}
                  id={job.id}
                  href={`/careers/${job.id}`}
                  title={job.title}
                  meta={[organisation, placeBesideName(organisation, facts.city)].filter(Boolean).join(" · ")}
                  pay={facts.pay}
                  fallback="Open role"
                />
              );
            })}
          </Rail>
          <Rail
            title="Site gigs"
            href="/gigs"
            linkLabel="All gigs"
            empty={gigs.meta.error ? RAIL_DOWN : "No open gigs yet."}
          >
            {railGigs.map((gig) => {
              const facts = gigFacts(gig);
              return (
                <RailOpeningRow
                  key={gig.id}
                  id={gig.id}
                  href={`/gigs/${gig.id}`}
                  title={gig.title}
                  meta={[facts.trade, facts.shift].filter(Boolean).join(" · ")}
                  pay={facts.pay}
                  fallback="Open gig"
                />
              );
            })}
          </Rail>
        </div>
      </aside>
    </div>
  );
}

const RAIL_CHEVRON =
  "size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none";

/**
 * One job or gig in a side rail: the title (up to two lines) and its Demo label, a one-line meta (who and where,
 * or trade and shift), then the pay on its own line so it is never cut. The fallback ("Open role")
 * shows only when the row has nothing else to say.
 */
function RailOpeningRow({
  id,
  href,
  title,
  meta,
  pay,
  fallback,
}: Readonly<{ id: string; href: string; title: string; meta: string; pay: string | null; fallback: string }>) {
  const line = meta || (pay ? null : fallback);
  return (
    <Link href={href} className={RAIL_ROW}>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-start gap-1.5">
          <span className={RAIL_TITLE_WRAP}>{title}</span>
          <DemoBadge id={id} />
        </span>
        {line ? <span className={cn(RAIL_META, "block")}>{line}</span> : null}
        {pay ? <span className={RAIL_PAY}>{pay}</span> : null}
      </span>
      <ChevronRight className={RAIL_CHEVRON} aria-hidden />
    </Link>
  );
}

/** One opening as the feed prints it: title, who and where, and the member's own words that matched. */
type FeedOpeningLine = {
  key: string;
  id: string;
  href: string;
  title: string;
  orgName: string | null;
  logoPath: string | null | undefined;
  meta: string;
  reason: string | null;
};

function feedOpeningLine(opening: FeedOpening): FeedOpeningLine {
  const { organisation, summary, reasons } = opening.item;
  const orgName = organisation?.name ?? null;
  const place = opening.kind === "job" ? jobFacts(opening.item.opening).city : gigFacts(opening.item.opening).site;
  const id = opening.item.opening.id;
  return {
    key: `${opening.kind}:${id}`,
    id,
    href: `/${opening.kind === "job" ? "jobs" : "gigs"}/${id}`,
    title: opening.item.opening.title,
    orgName,
    logoPath: organisation?.logoPath,
    meta: [orgName, placeBesideName(orgName, place)].filter(Boolean).join(" · "),
    reason: summary ?? reasons[0]?.text ?? null,
  };
}

/** Where "See more" goes: the board for the kind of work the member does first. */
function moreOpenings(openings: FeedOpenings): { href: string; label: string; short: string } {
  return openings.prefersGigs
    ? { href: "/gigs", label: "See more on Gigs", short: "All gigs" }
    : { href: "/jobs", label: "See more on Jobs", short: "All jobs" };
}

function OpeningReason({ text }: Readonly<{ text: string }>) {
  return (
    <span className="mt-1 flex min-w-0 items-center gap-1 text-xs font-medium leading-4 text-brand">
      <CircleCheck aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">Matches your passport: </span>
      <span className="truncate">{text}</span>
    </span>
  );
}

/**
 * Phones and tablets: up to six openings that name the member's own work,
 * scrolling sideways between the Feed heading and the composer.
 */
function OpeningsForYouStrip({ openings }: Readonly<{ openings: FeedOpenings }>) {
  const more = moreOpenings(openings);
  return (
    <section aria-labelledby="feed-openings-heading" className="xl:hidden">
      <div className="flex items-center justify-between gap-3">
        <h2 id="feed-openings-heading" className="type-micro text-brand">
          Openings for you
        </h2>
        <Link href={more.href} className={TEXT_LINK}>
          {more.label}
        </Link>
      </div>
      <ul className="-mx-4 mt-1 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {openings.items.map((opening) => {
          const line = feedOpeningLine(opening);
          return (
            <li
              key={line.key}
              // One opening fills the row (and shows its whole meta line); two or more keep the peeking scroller.
              className={cn("flex shrink-0 snap-start", openings.items.length === 1 ? "w-full" : "w-[16.5rem] max-w-[18rem]")}
            >
              <Link
                href={line.href}
                className="surface-card group flex min-h-11 w-full items-start gap-3 p-3 transition-[border-color] duration-150 hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                <OrgMonogram name={line.orgName} src={line.logoPath} size={36} loading="lazy" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-start gap-1.5">
                    <span className="line-clamp-2 min-w-0 break-words text-sm font-semibold leading-5 text-foreground group-hover:text-brand">
                      {line.title}
                    </span>
                    <DemoBadge id={line.id} />
                  </span>
                  {line.meta ? <span className="mt-0.5 block truncate text-[13px] leading-5 text-muted-foreground">{line.meta}</span> : null}
                  {line.reason ? <OpeningReason text={line.reason} /> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Wide screens: the first three, at the top of the side rail. */
function OpeningsForYouRail({ openings }: Readonly<{ openings: FeedOpenings }>) {
  const more = moreOpenings(openings);
  return (
    <Rail title="Openings for you" href={more.href} linkLabel={more.short} empty="">
      {openings.items.slice(0, RAIL_SHOWN).map((opening) => {
        const line = feedOpeningLine(opening);
        return (
          <Link key={line.key} href={line.href} className={RAIL_ROW}>
            <OrgMonogram name={line.orgName} src={line.logoPath} size={40} loading="lazy" />
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-start gap-1.5">
                <span className={RAIL_TITLE_WRAP}>{line.title}</span>
                <DemoBadge id={line.id} />
              </span>
              {line.meta ? <span className={cn(RAIL_META, "block")}>{line.meta}</span> : null}
              {line.reason ? <OpeningReason text={line.reason} /> : null}
            </span>
            <ChevronRight className={RAIL_CHEVRON} aria-hidden />
          </Link>
        );
      })}
    </Rail>
  );
}

/** Desktop left column: the member's own card and shortcuts, or a sign-in card for visitors. */
function FeedSidebar({ session }: Readonly<{ session: AuthContext }>) {
  const signedIn = Boolean(session.userId);
  return (
    <DesktopSidebar>
      <div className="space-y-3 lg:sticky lg:top-24">
        {session.profile ? (
          <Link
            href={personPublicHref(session.profile.handle, session.profile.occupationMode)}
            className="surface-card group flex items-center gap-3 p-3 transition-[border-color] duration-150 hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <InitialsAvatar
              initials={initialsFromName(session.profile.fullName)}
              hue={hueFromId(session.profile.id)}
              size={44}
              src={session.profile.avatarPath}
            />
            <span className="min-w-0 flex-1">
              <span className={cn(RAIL_TITLE, "block")}>{session.profile.fullName}</span>
              <span className={cn(RAIL_META, "block")}>{session.profile.headline || "View your public passport"}</span>
            </span>
          </Link>
        ) : (
          <div className="surface-card p-3.5">
            <p className="text-sm font-semibold text-foreground">Your passport</p>
            <p className="mt-1 text-[13px] leading-5 text-text-secondary">
              Sign in to post, follow people and keep your own record of delivered work.
            </p>
            <Link href="/auth/sign-in?next=/feed" className={cn(TEXT_LINK, "mt-1 text-[13px]")}>
              Sign in
            </Link>
          </div>
        )}
        <nav aria-label={signedIn ? "Workspace shortcuts" : "Browse the network"} className="surface-card p-1.5">
          {(signedIn ? WORKSPACE_LINKS : BROWSE_LINKS).map((item) => (
            <Link key={item.href} href={item.href} className={SHORTCUT}>
              <item.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden /> {item.label}
            </Link>
          ))}
          {session.isPlatformAdmin ? (
            <Link href="/admin" className={SHORTCUT}>
              <ShieldCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden /> Operations console
            </Link>
          ) : null}
        </nav>
      </div>
    </DesktopSidebar>
  );
}

const WORKSPACE_LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/passport", label: "Professional passport", icon: FolderKanban },
  { href: "/network", label: "My network", icon: Users },
  { href: "/jobs", label: "Jobs and gigs", icon: Bookmark },
];

const BROWSE_LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/professionals", label: "Professionals", icon: UserRound },
  { href: "/service-brands", label: "Service brands", icon: Building2 },
  { href: "/projects", label: "Projects", icon: Layers },
  { href: "/journals", label: "Site journals", icon: NotebookPen },
  { href: "/careers", label: "Careers", icon: Briefcase },
];

const VIEW_SEGMENT =
  "inline-flex h-11 min-w-[5.25rem] items-center justify-center rounded-full px-4 text-sm font-medium transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:h-8 sm:min-w-20";

/** All · Following, as links: each view has its own address, so Back and shared links work. */
function FeedViewSwitch({ view }: Readonly<{ view: FeedViewKind }>) {
  return (
    <nav
      aria-label="Feed view"
      className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-[color-mix(in_srgb,var(--foreground)_4%,white)] p-0.5"
    >
      {FEED_VIEWS.map((option) => {
        const active = option.value === view;
        return (
          <Link
            key={option.value}
            href={feedViewHref(option.value)}
            aria-current={active ? "page" : undefined}
            className={cn(
              VIEW_SEGMENT,
              active
                ? "bg-white text-foreground shadow-[var(--shadow-xs)] ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * The posts, or the one state that replaces them. A failed read shows nothing here: the notice
 * above the composer says so, and the feed is never drawn as empty.
 */
function FeedPosts({
  feed,
  view,
  primary,
  samples,
  contexts,
  signedIn,
}: Readonly<{
  feed: FeedPage;
  view: FeedViewKind;
  /** Live and curated posts, in feed order. */
  primary: readonly Post[];
  /** Machine-made sample posts, folded under one band. */
  samples: readonly Post[];
  contexts: PostCardContexts;
  signedIn: boolean;
}>) {
  if (feed.error) return null;
  if (feed.pastEnd) {
    return (
      <EmptyState
        title="No more posts"
        body="This page is past the end of the feed. The latest posts are on the first page."
        action={
          <Link href={feedViewHref(view)} className={TEXT_LINK}>
            Back to the latest posts
          </Link>
        }
      />
    );
  }
  if (feed.allHidden) {
    return (
      <EmptyState
        title="Nothing to show on this page"
        body="The posts here are hidden because of blocked or muted accounts."
      />
    );
  }
  if (feed.posts.length === 0) {
    if (view === "following") return <FollowingEmpty sources={feed.sources} />;
    return (
      <EmptyState
        title="No posts yet"
        body="Completions, site progress, credentials, and openings from the network land here. Share the first update from your passport."
        action={
          <Link href={signedIn ? "/feed?compose=1" : "/auth/sign-in?next=/feed"} className={TEXT_LINK}>
            {signedIn ? "Write the first post" : "Sign in to post"}
          </Link>
        }
      />
    );
  }
  return (
    <>
      {primary.map((post) => (
        <PostCard key={post.id} post={post} {...contexts[post.id]} />
      ))}
      <SampleFold
        count={samples.length}
        noun="post"
        title="Sample posts"
        defaultOpen={primary.length === 0}
        contentClassName="space-y-3 bg-background/60"
      >
        {samples.map((post) => (
          <PostCard key={post.id} post={post} {...contexts[post.id]} />
        ))}
      </SampleFold>
    </>
  );
}

/** The Following view with no posts: say why, and where to go next. Nothing when the reason is unknown. */
function FollowingEmpty({ sources }: Readonly<{ sources: number | null }>) {
  if (sources === null) return null;
  if (sources === 0) {
    return (
      <EmptyState
        title="Follow people to see their posts here"
        body="Posts from people you follow, your connections and organisations you follow show up in this view."
        action={
          <Link href="/people" className={TEXT_LINK}>
            Find people to follow
          </Link>
        }
      />
    );
  }
  return (
    <EmptyState
      title="Nothing from your network yet"
      body="People you follow and your connections have not posted yet. Every post on the network is under All."
      action={
        <Link href="/feed" className={TEXT_LINK}>
          See all posts
        </Link>
      }
    />
  );
}

function Rail({
  title,
  href,
  linkLabel,
  empty,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  empty: string;
  children: ReactNode[];
}) {
  return (
    <section aria-label={title} className="surface-card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="text-sm font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
        <Link
          href={href}
          className="text-[13px] font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {linkLabel}
        </Link>
      </div>
      {children.length === 0 ? (
        <p className="px-3.5 py-4 text-[13px] leading-5 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {children.map((child, index) => (
            <li key={index} className="min-w-0">
              {child}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
