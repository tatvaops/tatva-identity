import Link from "next/link";
import type { ReactNode } from "react";
import { PersonCard, publicCardFacts } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { cn } from "@/lib/utils";
import { PendingConnections } from "@/features/network/pending-connections";
import { OrganisationInvites } from "@/features/network/org-invites";
import { PeopleListTools } from "@/features/network/people-list-tools";
import { QuietNotice } from "@/features/network/network-hub-parts";
import { loadColleagues, type Colleagues } from "@/features/network/network-hub-data";
import { countOrNull, legacyDefaultTab } from "@/features/network/network-hub-model";
import { isFeatureEnabled } from "@/lib/features/flags";
import { getAuthContext, listOk, type ListResult } from "@/lib/data/query";
import { listConnections } from "@/lib/data/network";
import { discoverPeople, listFollowers, listFollowing, listMyOrganisationInvites, listPendingConnections, listWorkedWith } from "@/lib/data/workspace";
import type { PublicProfile } from "@/lib/types/identity";

function PeopleList({
  people,
  connectionState,
  manage = false,
  tools,
}: Readonly<{
  people: PublicProfile[];
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  /** The member's own connections: Message plus a menu with Remove connection. */
  manage?: boolean;
  /** messaging-network-list-tools: search, A–Z sort and letter groups. */
  tools?: { one: string; many: string } | null;
}>) {
  if (tools) {
    const rows = people.map((p) => {
      // Only facts the member made public are searchable, same as the card shows.
      const facts = publicCardFacts(p);
      return {
        id: p.id,
        name: p.fullName,
        searchText: [p.headline, p.specialisation, facts.city, facts.trade].filter(Boolean).join(" "),
        node: <PersonCard profile={p} connectionState={connectionState} manageConnection={manage} />,
      };
    });
    return <PeopleListTools rows={rows} noun={tools} />;
  }
  return (
    <DirectoryList>
      {people.map((p) => (
        <DirectoryListItem key={p.id}>
          <PersonCard profile={p} connectionState={connectionState} manageConnection={manage} />
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

/**
 * A tab's content: a failed read says so (with a way to retry) instead of
 * passing for an empty list, then the empty state, then the rows.
 */
function ReadOutcome<T>({
  result,
  failed,
  empty,
  children,
}: Readonly<{ result: ListResult<T>; failed: string; empty: ReactNode; children: ReactNode }>) {
  if (result.meta.error) return <QuietNotice>{failed}</QuietNotice>;
  if (result.data.length === 0) return <>{empty}</>;
  return <>{children}</>;
}

function Trigger({ value, label, count, highlight = false }: { value: string; label: string; count?: number | null; highlight?: boolean }) {
  return (
    <TabsTrigger value={value} className="inline-flex min-h-11 items-center">
      {label}
      {typeof count === "number" && count > 0 ? (
        <span
          className={cn(
            "ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
            highlight ? "bg-brand text-primary-foreground" : "bg-surface-muted text-text-secondary",
          )}
        >
          {count}
        </span>
      ) : null}
    </TabsTrigger>
  );
}

function ActionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
    >
      {children}
    </Link>
  );
}

const NO_COLLEAGUES: Colleagues = { organisation: null, hasOrganisation: false, incomplete: false, people: listOk([]) };

type ListTools = { one: string; many: string } | null;

function ColleaguesTab({ colleagues, tools }: Readonly<{ colleagues: Colleagues; tools: ListTools }>) {
  if (!colleagues.hasOrganisation) {
    return (
      <EmptyState
        title="No shared organisation yet"
        body="Set your current organisation on your profile to list people who opted onto it."
      />
    );
  }
  const name = colleagues.organisation?.name ?? null;
  return (
    <ReadOutcome
      result={colleagues.people}
      failed="We could not load the people at your organisation."
      empty={
        <EmptyState
          title={name ? `No public colleagues at ${name}` : "No public colleagues yet"}
          body="Only people who chose to appear on this organisation, or who show their work history, are listed."
        />
      }
    >
      <div className="space-y-2.5">
        <PeopleList people={colleagues.people.data} tools={tools} />
        {colleagues.incomplete ? <QuietNotice>Some people could not be loaded.</QuietNotice> : null}
      </div>
    </ReadOutcome>
  );
}

export async function NetworkView({ focus }: { focus?: string }) {
  const session = await getAuthContext();
  if (!session.userId) {
    return (
      <EmptyState
        title="Sign in to see your network"
        body="Connections, shared organisations, and people you have worked with stay private to your account."
        action={<ActionLink href="/auth/sign-in?next=/network">Sign in</ActionLink>}
      />
    );
  }
  const userId = session.userId;
  const [connections, pending, followers, following, workedWith, invites, colleagues, discover, listToolsOn] = await Promise.all([
    listConnections(userId),
    listPendingConnections(userId),
    listFollowers(userId),
    listFollowing(userId),
    listWorkedWith(userId),
    listMyOrganisationInvites(userId),
    // Only colleagues who show their work history to you, without people you blocked.
    session.profile ? loadColleagues(session.profile) : Promise.resolve(NO_COLLEAGUES),
    discoverPeople(userId),
    isFeatureEnabled("messaging-network-list-tools"),
  ]);
  const tools = (one: string, many: string): ListTools => (listToolsOn ? { one, many } : null);
  // A tab named in the link wins; otherwise Requests while requests are waiting, else Connections.
  const defaultTab = legacyDefaultTab(focus, countOrNull(pending));
  // A count only when the list loaded in full: a failed read never shows as a number.
  const colleagueCount = colleagues.hasOrganisation && !colleagues.incomplete ? countOrNull(colleagues.people) : null;

  return (
    <Tabs defaultValue={defaultTab}>
      <div className="-mx-3 md:mx-0">
        <TabsList className="px-3 [scrollbar-width:none] md:px-0 [&::-webkit-scrollbar]:hidden" aria-label="Network sections">
          <Trigger value="connections" label="Connections" count={countOrNull(connections)} />
          <Trigger value="pending" label="Requests" count={countOrNull(pending)} highlight />
          <Trigger value="invites" label="Invites" count={countOrNull(invites)} highlight />
          <Trigger value="followers" label="Followers" count={countOrNull(followers)} />
          <Trigger value="following" label="Following" count={countOrNull(following)} />
          <Trigger value="worked" label="Worked with" count={countOrNull(workedWith)} />
          <Trigger value="colleagues" label="Shared organisation" count={colleagueCount} />
          <Trigger value="discover" label="Discover" />
        </TabsList>
      </div>
      <TabsContent value="connections">
        <ReadOutcome
          result={connections}
          failed="We could not load your connections."
          empty={
            <EmptyState
              title="No connections yet"
              body="Accepted requests become connections who can see what you share with connections."
              action={<ActionLink href="/people">Find people</ActionLink>}
            />
          }
        >
          <PeopleList people={connections.data} connectionState="connected" manage tools={tools("connection", "connections")} />
        </ReadOutcome>
      </TabsContent>
      <TabsContent value="pending">
        <ReadOutcome
          result={pending}
          failed="We could not load your connection requests."
          empty={<EmptyState title="No pending requests" body="Incoming connection requests wait here until you accept or decline." />}
        >
          <PendingConnections items={pending.data} />
        </ReadOutcome>
      </TabsContent>
      <TabsContent value="invites">
        <ReadOutcome
          result={invites}
          failed="We could not load your organisation invitations."
          empty={
            <EmptyState
              title="No organisation invitations"
              body="Team invites from organisations appear here to accept or decline."
            />
          }
        >
          <OrganisationInvites items={invites.data} />
        </ReadOutcome>
      </TabsContent>
      <TabsContent value="followers">
        <ReadOutcome
          result={followers}
          failed="We could not load your followers."
          empty={
            <EmptyState
              title="No followers yet"
              body="Followers see your public updates. A complete passport with project proof helps you get found."
              action={<ActionLink href="/passport">Strengthen your passport</ActionLink>}
            />
          }
        >
          <PeopleList people={followers.data} tools={tools("follower", "followers")} />
        </ReadOutcome>
      </TabsContent>
      <TabsContent value="following">
        <ReadOutcome
          result={following}
          failed="We could not load the people you follow."
          empty={
            <EmptyState
              title="Not following anyone yet"
              body="Follow professionals to see public updates in your feed without connecting."
              action={<ActionLink href="/people">Browse professionals</ActionLink>}
            />
          }
        >
          <PeopleList people={following.data} tools={tools("person you follow", "people you follow")} />
        </ReadOutcome>
      </TabsContent>
      <TabsContent value="worked">
        <ReadOutcome
          result={workedWith}
          failed="We could not load the people you have worked with."
          empty={
            <EmptyState
              title="No shared project work yet"
              body="People appear when you both opt into the same public project."
              action={<ActionLink href="/passport?section=projects">Add a project</ActionLink>}
            />
          }
        >
          <PeopleList people={workedWith.data} tools={tools("person", "people")} />
        </ReadOutcome>
      </TabsContent>
      <TabsContent value="colleagues">
        <ColleaguesTab colleagues={colleagues} tools={tools("colleague", "colleagues")} />
      </TabsContent>
      <TabsContent value="discover">
        <ReadOutcome
          result={discover}
          failed="We could not load suggestions."
          empty={
            <EmptyState
              title="No more professionals to discover"
              body="Suggestions are caught up. The public directory lists every published passport."
              action={<ActionLink href="/people">Open the directory</ActionLink>}
            />
          }
        >
          <PeopleList people={discover.data} />
        </ReadOutcome>
      </TabsContent>
    </Tabs>
  );
}
