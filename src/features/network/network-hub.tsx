import Link from "next/link";
import type { ReactNode } from "react";
import { Clock, HardHat } from "lucide-react";
import { PersonCard, publicCardFacts } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { getAuthContext } from "@/lib/data/query";
import { getViewerConnections, listConnections } from "@/lib/data/network";
import {
  listFollowers,
  listFollowing,
  listMyOrganisationInvites,
  listOutgoingPendingConnections,
  listPendingConnections,
} from "@/lib/data/workspace";
import { isFeatureEnabled } from "@/lib/features/flags";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hasChosenHandle } from "@/lib/domain/public-handle";
import { HubPersonRow } from "@/features/network/hub-person-row";
import { InviteColleague } from "@/features/network/invite-colleague";
import { NetworkSectionSelect } from "@/features/network/network-section-select";
import { OrganisationInvites } from "@/features/network/org-invites";
import { PendingConnections } from "@/features/network/pending-connections";
import { PeopleListTools } from "@/features/network/people-list-tools";
import { PersonRowAction } from "@/features/network/person-row-action";
import { SuggestedPeople } from "@/features/network/suggested-people";
import {
  CountStrip,
  HubHeader,
  HubSection,
  ListTitle,
  QuietNotice,
  RailNav,
  SeeAllLink,
} from "@/features/network/network-hub-parts";
import {
  listSuggestionsWithReasons,
  listWorkedWithProjects,
  loadColleagues,
  type Colleagues,
  type SuggestedPerson,
  type WorkedWithRow,
} from "@/features/network/network-hub-data";
import {
  SECTION_LABEL,
  countOrNull,
  networkHref,
  networkNav,
  orderWorkedWith,
  plural,
  sentRequestsLine,
  withoutWorkedWith,
  type NetworkNavItem,
  type NetworkSection,
} from "@/features/network/network-hub-model";
import type { ListResult } from "@/lib/data/query";
import type { Organisation, PendingConnection, PublicProfile } from "@/lib/types/identity";

/** How many rows each overview section shows before "See all". */
const OVERVIEW_REQUESTS = 5;
const OVERVIEW_WORKED = 4;
const OVERVIEW_SUGGESTIONS = 4;

type Invite = { id: string; roleTitle: string | null; organisation: Organisation };
type ListTools = { one: string; many: string } | null;

/**
 * Feature: messaging-network-hub
 * /network as a hub. The overview puts what is waiting first (requests and
 * team invitations, with Accept and Decline in place), then people you have
 * worked with (with the project you share) and suggestions (with what you have
 * in common). Every list is one tap away: four count tiles and a select on
 * phones, a rail with counts on desktop. Counts come from the rows themselves;
 * a list that failed to load shows a quiet notice, never a zero or an empty state.
 */
export async function NetworkHub({ section }: Readonly<{ section: NetworkSection }>) {
  const session = await getAuthContext();
  if (!session.userId || !session.profile) {
    return (
      <div>
        <HubHeader />
        <EmptyState
          title="Sign in to see your network"
          body="Connections, requests and people you have worked with stay private to your account."
          action={
            <Button asChild size="touch">
              <Link href={`/auth/sign-in?next=${encodeURIComponent(networkHref(section))}`}>Sign in</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const viewer = session.profile;
  const userId = session.userId;
  const wantsSuggestions = section === "overview" || section === "discover";
  const [pending, invites, sent, connections, followers, following, worked, suggestions, colleagues, states, listToolsOn] =
    await Promise.all([
      listPendingConnections(userId),
      listMyOrganisationInvites(userId),
      listOutgoingPendingConnections(userId),
      listConnections(userId),
      listFollowers(userId),
      listFollowing(userId),
      listWorkedWithProjects(userId),
      wantsSuggestions ? listSuggestionsWithReasons(viewer) : Promise.resolve(null),
      section === "colleagues" ? loadColleagues(viewer) : Promise.resolve(null),
      getViewerConnections(),
      isFeatureEnabled("messaging-network-list-tools"),
    ]);

  const nav = networkNav({
    current: section,
    counts: {
      pending: countOrNull(pending),
      invites: countOrNull(invites),
      sent: countOrNull(sent),
      connections: countOrNull(connections),
      followers: countOrNull(followers),
      following: countOrNull(following),
      worked: countOrNull(worked),
    },
    hasOrganisation: Boolean(viewer.currentOrganisationId),
  });
  const tools = (one: string, many: string): ListTools => (listToolsOn ? { one, many } : null);
  const workedRows = orderWorkedWith(worked.data, states);
  // A public link only: a generated u-… handle is never put in an invitation.
  const invitePath = hasChosenHandle(viewer.handle) ? personPublicHref(viewer.handle, viewer.occupationMode) : null;
  const overview = section === "overview";

  return (
    <div>
      <HubHeader />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8 xl:gap-10">
        <div className="min-w-0">
          {overview ? null : <NetworkSectionSelect key={section} groups={nav} current={section} />}
          {section === "overview" ? (
            <Overview
              userId={userId}
              pending={pending}
              invites={invites}
              sentCount={countOrNull(sent)}
              worked={{ ...worked, data: workedRows }}
              suggestions={suggestions}
              tiles={nav.flatMap((group) => group.items).filter((item) => TILE_SECTIONS.has(item.section))}
              hasOrganisation={Boolean(viewer.currentOrganisationId)}
            />
          ) : (
            <SectionList
              section={section}
              userId={userId}
              pending={pending}
              invites={invites}
              sent={sent}
              connections={connections}
              followers={followers}
              following={following}
              worked={{ ...worked, data: workedRows }}
              suggestions={suggestions}
              colleagues={colleagues}
              tools={tools}
            />
          )}
        </div>
        <aside
          aria-label="Network lists and invitations"
          className={overview ? "mt-8 space-y-4 lg:sticky lg:top-20 lg:mt-0" : "hidden space-y-4 lg:sticky lg:top-20 lg:block"}
        >
          <RailNav groups={nav} />
          {invitePath ? <InviteColleague path={invitePath} /> : null}
        </aside>
      </div>
    </div>
  );
}

const TILE_SECTIONS: ReadonlySet<NetworkSection> = new Set(["connections", "followers", "following", "worked"]);

function Overview({
  userId,
  pending,
  invites,
  sentCount,
  worked,
  suggestions,
  tiles,
  hasOrganisation,
}: Readonly<{
  userId: string;
  pending: ListResult<PendingConnection>;
  invites: ListResult<Invite>;
  sentCount: number | null;
  worked: ListResult<WorkedWithRow>;
  suggestions: ListResult<SuggestedPerson> | null;
  tiles: NetworkNavItem[];
  hasOrganisation: boolean;
}>) {
  const sentLine = sentRequestsLine(sentCount);
  // People you have worked with are listed above with the project you share: not suggested again.
  const suggested = suggestions ? withoutWorkedWith(suggestions.data, worked.data) : [];
  return (
    <div className="space-y-7 sm:space-y-8">
      {pending.meta.error ? <QuietNotice>We could not check for new connection requests.</QuietNotice> : null}
      {pending.data.length > 0 ? (
        <HubSection
          id="network-requests"
          title="Requests"
          count={pending.data.length}
          attention
          action={
            pending.data.length > OVERVIEW_REQUESTS ? (
              <SeeAllLink href={networkHref("pending")}>See all {pending.data.length}</SeeAllLink>
            ) : null
          }
        >
          <PendingConnections items={pending.data.slice(0, OVERVIEW_REQUESTS)} />
        </HubSection>
      ) : null}

      {invites.meta.error ? <QuietNotice>We could not check for team invitations.</QuietNotice> : null}
      {invites.data.length > 0 ? (
        <HubSection id="network-invites" title="Team invitations" count={invites.data.length} attention>
          <OrganisationInvites items={invites.data} />
        </HubSection>
      ) : null}

      <div className="space-y-3">
        <CountStrip items={tiles} />
        {sentLine ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm leading-6 text-text-secondary">
            <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0">{sentLine}</span>
            <Link
              href={networkHref("sent")}
              className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
            >
              Review
            </Link>
          </p>
        ) : null}
      </div>

      <HubSection
        id="network-worked"
        title="People you have worked with"
        description="From public projects you both opted in to."
        action={
          worked.data.length > OVERVIEW_WORKED ? (
            <SeeAllLink href={networkHref("worked")}>See all {worked.data.length}</SeeAllLink>
          ) : null
        }
      >
        <WorkedWithPreview worked={worked} />
        {hasOrganisation ? (
          <p className="mt-2.5">
            <SeeAllLink href={networkHref("colleagues")}>People at your organisation</SeeAllLink>
          </p>
        ) : null}
      </HubSection>

      {suggestions ? (
        <HubSection
          id="network-suggestions"
          title="Suggested for you"
          description="Ranked by what you have in common, such as skills, city and organisation."
          action={
            suggested.length > OVERVIEW_SUGGESTIONS ? <SeeAllLink href={networkHref("discover")}>See all</SeeAllLink> : null
          }
        >
          {suggestions.meta.error ? (
            <QuietNotice>We could not load suggestions.</QuietNotice>
          ) : (
            <SuggestedPeople userId={userId} items={suggested} limit={OVERVIEW_SUGGESTIONS} />
          )}
        </HubSection>
      ) : null}
    </div>
  );
}

function WorkedWithPreview({ worked }: Readonly<{ worked: ListResult<WorkedWithRow> }>) {
  if (worked.meta.error) return <QuietNotice>We could not load the people you have worked with.</QuietNotice>;
  if (worked.data.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-border-strong bg-white/70 px-4 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-white text-brand" aria-hidden>
          <HardHat className="size-[18px]" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="type-card text-foreground">Find the people from your sites</p>
          <p className="mt-0.5 text-sm leading-6 text-text-secondary">
            Add a project to your passport. Everyone who opts in to the same project appears here.
          </p>
          <Button asChild variant="outline" size="touch" className="mt-2.5 bg-white">
            <Link href="/passport?section=projects">Add a project</Link>
          </Button>
        </div>
      </div>
    );
  }
  return <WorkedWithList rows={worked.data.slice(0, OVERVIEW_WORKED)} />;
}

function WorkedWithList({ rows }: Readonly<{ rows: WorkedWithRow[] }>) {
  return (
    <DirectoryList aria-label="People you have worked with">
      {rows.map((row) => (
        <DirectoryListItem key={row.person.id}>
          <WorkedWithRowView row={row} />
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

function WorkedWithRowView({ row }: Readonly<{ row: WorkedWithRow }>) {
  return (
    <HubPersonRow
      person={row.person}
      reason={row.reason}
      reasonKind="project"
      action={<PersonRowAction profileId={row.person.id} name={row.person.fullName} />}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Full lists                                                           */
/* ------------------------------------------------------------------ */

function SectionList({
  section,
  userId,
  pending,
  invites,
  sent,
  connections,
  followers,
  following,
  worked,
  suggestions,
  colleagues,
  tools,
}: Readonly<{
  section: Exclude<NetworkSection, "overview">;
  userId: string;
  pending: ListResult<PendingConnection>;
  invites: ListResult<Invite>;
  sent: ListResult<PendingConnection>;
  connections: ListResult<PublicProfile>;
  followers: ListResult<PublicProfile>;
  following: ListResult<PublicProfile>;
  worked: ListResult<WorkedWithRow>;
  suggestions: ListResult<SuggestedPerson> | null;
  colleagues: Colleagues | null;
  tools: (one: string, many: string) => ListTools;
}>) {
  const title = SECTION_LABEL[section];
  switch (section) {
    case "pending":
      return (
        <ListShell title={title} meta={countMeta(pending, "request", "requests")}>
          {pending.meta.error ? (
            <QuietNotice>We could not load your connection requests.</QuietNotice>
          ) : pending.data.length === 0 ? (
            <EmptyState title="No requests waiting" body="New connection requests appear here for you to accept or decline." />
          ) : (
            <PendingConnections items={pending.data} />
          )}
        </ListShell>
      );
    case "invites":
      return (
        <ListShell title={title} meta={countMeta(invites, "invitation", "invitations")}>
          {invites.meta.error ? (
            <QuietNotice>We could not load your team invitations.</QuietNotice>
          ) : invites.data.length === 0 ? (
            <EmptyState title="No team invitations" body="When an organisation invites you to its team, the invitation appears here." />
          ) : (
            <OrganisationInvites items={invites.data} />
          )}
        </ListShell>
      );
    case "sent":
      return (
        <ListShell title={title} meta={countMeta(sent, "request", "requests")}>
          {sent.meta.error ? (
            <QuietNotice>We could not load the requests you sent.</QuietNotice>
          ) : sent.data.length === 0 ? (
            <EmptyState
              title="No sent requests waiting"
              body="Requests you send stay here until the person answers. You can withdraw one at any time."
              action={<FindPeopleLink />}
            />
          ) : (
            <PeopleRows people={sent.data.map((item) => item.profile)} state="pending" tools={tools("request", "requests")} />
          )}
        </ListShell>
      );
    case "connections":
      return (
        <ListShell title={title} meta={countMeta(connections, "connection", "connections")}>
          {connections.meta.error ? (
            <QuietNotice>We could not load your connections.</QuietNotice>
          ) : connections.data.length === 0 ? (
            <EmptyState
              title="No connections yet"
              body="When someone accepts your request, or you accept theirs, they appear here and you can message them."
              action={<FindPeopleLink />}
            />
          ) : (
            <PeopleRows people={connections.data} state="connected" manage tools={tools("connection", "connections")} />
          )}
        </ListShell>
      );
    case "followers":
      return (
        <ListShell title={title} meta={countMeta(followers, "follower", "followers")}>
          {followers.meta.error ? (
            <QuietNotice>We could not load your followers.</QuietNotice>
          ) : followers.data.length === 0 ? (
            <EmptyState
              title="No followers yet"
              body="Followers see your public updates. A complete passport with project proof helps people find you."
              action={<TextLink href="/passport">Strengthen your passport</TextLink>}
            />
          ) : (
            <PeopleRows people={followers.data} tools={tools("follower", "followers")} />
          )}
        </ListShell>
      );
    case "following":
      return (
        <ListShell title={title} meta={countMeta(following, "person", "people")}>
          {following.meta.error ? (
            <QuietNotice>We could not load the people you follow.</QuietNotice>
          ) : following.data.length === 0 ? (
            <EmptyState
              title="Not following anyone yet"
              body="Follow people to see their public updates in your feed without connecting."
              action={<FindPeopleLink />}
            />
          ) : (
            <PeopleRows people={following.data} tools={tools("person you follow", "people you follow")} />
          )}
        </ListShell>
      );
    case "worked":
      return (
        <ListShell title={title} meta={countMeta(worked, "person", "people")}>
          {worked.meta.error ? (
            <QuietNotice>We could not load the people you have worked with.</QuietNotice>
          ) : worked.data.length === 0 ? (
            <EmptyState
              title="No shared project work yet"
              body="People appear when you both opt in to the same public project."
              action={<TextLink href="/passport?section=projects">Add a project</TextLink>}
            />
          ) : (
            <WorkedRows rows={worked.data} tools={tools("person", "people")} />
          )}
        </ListShell>
      );
    case "colleagues":
      return <ColleaguesList colleagues={colleagues} tools={tools("colleague", "colleagues")} />;
    case "discover":
      return (
        <ListShell title={title} meta={null}>
          {!suggestions || suggestions.meta.error ? (
            <QuietNotice>We could not load suggestions.</QuietNotice>
          ) : suggestions.data.length === 0 ? (
            <EmptyState
              title="No suggestions right now"
              body="Suggestions are caught up. The directory lists every published passport."
              action={<FindPeopleLink label="Open the directory" />}
            />
          ) : (
            <SuggestedPeople userId={userId} items={suggestions.data} />
          )}
        </ListShell>
      );
  }
}

function countMeta(result: { data: readonly unknown[]; meta: { error: string | null } }, one: string, many: string) {
  const count = countOrNull(result);
  return count === null || count === 0 ? null : plural(count, one, many);
}

function ListShell({ title, meta, children }: Readonly<{ title: string; meta: string | null; children: ReactNode }>) {
  return (
    <section className="min-w-0">
      <ListTitle title={title} meta={meta} />
      {children}
    </section>
  );
}

function TextLink({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
    >
      {children}
    </Link>
  );
}

function FindPeopleLink({ label = "Find people" }: Readonly<{ label?: string }>) {
  return <TextLink href="/people">{label}</TextLink>;
}

function PeopleRows({
  people,
  state,
  manage = false,
  tools,
}: Readonly<{
  people: PublicProfile[];
  state?: "pending" | "connected";
  manage?: boolean;
  tools: ListTools;
}>) {
  if (tools) {
    const rows = people.map((p) => {
      // Only facts the member made public are searchable, the same ones the card shows.
      const facts = publicCardFacts(p);
      return {
        id: p.id,
        name: p.fullName,
        searchText: [p.headline, p.specialisation, facts.city, facts.trade].filter(Boolean).join(" "),
        node: <PersonCard profile={p} connectionState={state} manageConnection={manage} />,
      };
    });
    return <PeopleListTools rows={rows} noun={tools} />;
  }
  return (
    <DirectoryList>
      {people.map((p) => (
        <DirectoryListItem key={p.id}>
          <PersonCard profile={p} connectionState={state} manageConnection={manage} />
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

function WorkedRows({ rows, tools }: Readonly<{ rows: WorkedWithRow[]; tools: ListTools }>) {
  if (tools) {
    return (
      <PeopleListTools
        noun={tools}
        rows={rows.map((row) => {
          const facts = publicCardFacts(row.person);
          return {
            id: row.person.id,
            name: row.person.fullName,
            searchText: [row.person.headline, facts.city, facts.trade, ...row.projects.map((project) => project.name)]
              .filter(Boolean)
              .join(" "),
            node: <WorkedWithRowView row={row} />,
          };
        })}
      />
    );
  }
  return <WorkedWithList rows={rows} />;
}

function ColleaguesList({ colleagues, tools }: Readonly<{ colleagues: Colleagues | null; tools: ListTools }>) {
  const organisationName = colleagues?.organisation?.name ?? null;
  const title = organisationName ? `People at ${organisationName}` : SECTION_LABEL.colleagues;
  if (!colleagues?.hasOrganisation) {
    return (
      <ListShell title={title} meta={null}>
        <EmptyState
          title="No current organisation"
          body="Set your current organisation on your passport to see the people who opted to appear on it."
          action={<TextLink href="/passport?section=employment">Update your passport</TextLink>}
        />
      </ListShell>
    );
  }
  const people = colleagues.people;
  return (
    <ListShell title={title} meta={countMeta(people, "person", "people")}>
      {people.meta.error ? (
        <QuietNotice>We could not load the people at your organisation.</QuietNotice>
      ) : people.data.length === 0 ? (
        <EmptyState
          title={organisationName ? `No public colleagues at ${organisationName}` : "No public colleagues yet"}
          body="Only people who chose to appear on your organisation, or who show their work history, are listed."
        />
      ) : (
        <div className="space-y-2.5">
          <PeopleRows people={people.data} tools={tools} />
          {colleagues.incomplete ? (
            <p className="type-meta" role="status">
              Some people could not be loaded. <a href="" className="font-medium text-brand underline-offset-4 hover:underline">Try again</a>
            </p>
          ) : null}
        </div>
      )}
    </ListShell>
  );
}
