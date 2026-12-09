import type { ReactNode } from "react";
import Link from "next/link";
import { Bookmark, FolderKanban, ShieldCheck, Users } from "lucide-react";
import { CompanyCard, GigCard, JobCard, PersonCard, ProfileMiniCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { DesktopSidebar } from "@/components/layout/app-shell";
import { PageNav } from "@/components/layout/page-nav";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PostCard, PostComposer } from "@/features/feed/feed-ui";
import { getAuthContext, hardDirectoryError } from "@/lib/data/query";
import {
  getConnectionStates,
  getOrganisationsByIds,
  getProfilesByIds,
  listCommentsForPosts,
  listFeedPosts,
  listGigs,
  listJobs,
  listOrganisations,
  listPostReactionState,
  listPublicProfiles,
} from "@/lib/data/network";

const PAGE_SIZE = 20;

const SHORTCUT =
  "flex min-h-10 items-center gap-2.5 rounded-md px-2.5 py-2 text-text-secondary hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const TEXT_LINK =
  "inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

export async function FeedView({ compose = false, page = 1 }: { compose?: boolean; page?: number }) {
  const session = await getAuthContext();
  const currentPage = Math.max(1, page);
  const posts = await listFeedPosts({ viewerId: session.userId, page: currentPage, pageSize: PAGE_SIZE });
  const [reactions, people, companies, jobs, gigs] = await Promise.all([
    listPostReactionState(
      posts.data.map((post) => post.id),
      session.userId,
    ),
    listPublicProfiles({}, { pageSize: 6 }),
    listOrganisations(undefined, undefined, { pageSize: 2 }),
    listJobs({}, { pageSize: 2 }),
    listGigs({}, { pageSize: 2 }),
  ]);

  const authorIds = [...new Set(posts.data.map((post) => post.authorProfileId).filter((id): id is string => Boolean(id)))];
  const orgIds = [...new Set(posts.data.map((post) => post.authorOrganisationId).filter((id): id is string => Boolean(id)))];
  const authors = await getProfilesByIds(authorIds);
  const authorById = new Map(authors.map((person) => [person.id, person]));
  const orgs = await getOrganisationsByIds(orgIds);
  const orgById = new Map(orgs.map((org) => [org.id, org] as const));
  const comments = await listCommentsForPosts(posts.data.map((post) => post.id));
  const commentAuthors = await getProfilesByIds([...new Set(comments.data.map((comment) => comment.authorId))]);
  const railStates = await getConnectionStates(session.userId, people.data.slice(0, 3).map((person) => person.id));
  const feedError = hardDirectoryError(posts.meta, posts.data.length);

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-5 xl:grid-cols-[220px_minmax(0,640px)_280px] xl:justify-center">
      <DesktopSidebar>
        <div className="space-y-3 lg:sticky lg:top-24">
          {session.profile ? (
            <DirectoryList>
              <DirectoryListItem>
                <ProfileMiniCard profile={session.profile} />
              </DirectoryListItem>
            </DirectoryList>
          ) : (
            <p className="rounded-lg border border-border bg-white px-3.5 py-3 text-sm leading-6 text-text-secondary sm:px-4 sm:py-3.5">
              <Link
                href="/auth/sign-in"
                className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
              >
                Sign in
              </Link>{" "}
              to use your passport and network.
            </p>
          )}
          <nav
            aria-label="Workspace shortcuts"
            className="overflow-hidden rounded-lg border border-border bg-white p-1.5 text-sm"
          >
            <Link href="/passport" className={SHORTCUT}>
              <FolderKanban className="size-4 text-muted-foreground" aria-hidden /> Professional passport
            </Link>
            <Link href="/network" className={SHORTCUT}>
              <Users className="size-4 text-muted-foreground" aria-hidden /> My network
            </Link>
            <Link href="/jobs" className={SHORTCUT}>
              <Bookmark className="size-4 text-muted-foreground" aria-hidden /> Jobs & gigs
            </Link>
            {session.isPlatformAdmin ? (
              <Link href="/admin" className={SHORTCUT}>
                <ShieldCheck className="size-4 text-muted-foreground" aria-hidden /> Operations console
              </Link>
            ) : null}
          </nav>
        </div>
      </DesktopSidebar>
      <section className="min-w-0 space-y-2.5 sm:space-y-3" aria-labelledby="feed-title">
        <h1 id="feed-title" className="sr-only">
          Feed
        </h1>
        <QueryNotice configured={posts.meta.configured} error={feedError} />
        <PostComposer openOnMount={compose} />
        {feedError ? null : posts.data.length === 0 ? (
          <EmptyState
            title="No posts yet"
            body="Completions, site progress, credentials, and openings from the network land here. Share the first update from your passport."
            action={
              session.userId ? (
                <Link href="/feed?compose=1" className={TEXT_LINK}>
                  Write the first post
                </Link>
              ) : (
                <Link href="/auth/sign-in?next=/feed" className={TEXT_LINK}>
                  Sign in to post
                </Link>
              )
            }
          />
        ) : (
          posts.data.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              author={post.authorProfileId ? authorById.get(post.authorProfileId) ?? null : null}
              organisationName={post.authorOrganisationId ? orgById.get(post.authorOrganisationId)?.name ?? null : null}
              comments={comments.data.filter((comment) => comment.postId === post.id)}
              commentAuthors={commentAuthors}
              liked={reactions.liked.has(post.id)}
              likeCount={reactions.counts.get(post.id) ?? 0}
            />
          ))
        )}
        <PageNav
          path="/feed"
          page={currentPage}
          hasMore={posts.data.length === PAGE_SIZE}
          total={posts.total}
          params={compose ? { compose: "1" } : undefined}
        />
      </section>
      <aside className="hidden xl:block" aria-label="Across the network">
        <div className="space-y-4 sm:space-y-5">
          <Rail title="People" href="/people" linkLabel="All people">
            {people.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No public professionals yet.</p>
            ) : (
              <DirectoryList>
                {people.data.slice(0, 3).map((p) => (
                  <DirectoryListItem key={p.id}>
                    <PersonCard profile={p} connectionState={railStates.get(p.id) ?? "connect"} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </Rail>
          <Rail title="Companies" href="/companies" linkLabel="All companies">
            {companies.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No organisations yet.</p>
            ) : (
              <DirectoryList>
                {companies.data.slice(0, 2).map((o) => (
                  <DirectoryListItem key={o.id}>
                    <CompanyCard org={o} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </Rail>
          <Rail title="Jobs" href="/jobs" linkLabel="All jobs">
            {jobs.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No open jobs yet.</p>
            ) : (
              <DirectoryList>
                {jobs.data.slice(0, 2).map((j) => (
                  <DirectoryListItem key={j.id}>
                    <JobCard job={j} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </Rail>
          <Rail title="Gigs" href="/gigs" linkLabel="All gigs">
            {gigs.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No open gigs yet.</p>
            ) : (
              <DirectoryList>
                {gigs.data.slice(0, 2).map((g) => (
                  <DirectoryListItem key={g.id}>
                    <GigCard gig={g} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            )}
          </Rail>
        </div>
      </aside>
    </div>
  );
}

function Rail({ title, href, linkLabel, children }: { title: string; href: string; linkLabel: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="type-micro">{title}</h2>
        <Link
          href={href}
          className="text-xs font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {linkLabel}
        </Link>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
