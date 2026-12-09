import Link from "next/link";
import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { cn } from "@/lib/utils";
import { PendingConnections } from "@/features/network/pending-connections";
import { OrganisationInvites } from "@/features/network/org-invites";
import { getAuthContext } from "@/lib/data/query";
import { getOrganisationById, listConnections, listOrgPeople, listPublicProfiles } from "@/lib/data/network";
import { discoverPeople, listFollowers, listFollowing, listMyOrganisationInvites, listPendingConnections, listWorkedWith } from "@/lib/data/workspace";
import type { PublicProfile } from "@/lib/types/identity";

function PeopleList({
  people,
  connectionState,
}: Readonly<{
  people: PublicProfile[];
  connectionState?: "connect" | "pending" | "incoming" | "connected";
}>) {
  return (
    <DirectoryList>
      {people.map((p) => (
        <DirectoryListItem key={p.id}>
          <PersonCard profile={p} connectionState={connectionState} />
        </DirectoryListItem>
      ))}
    </DirectoryList>
  );
}

function Trigger({ value, label, count, highlight = false }: { value: string; label: string; count?: number; highlight?: boolean }) {
  return (
    <TabsTrigger value={value} className="inline-flex min-h-11 items-center">
      {label}
      {count !== undefined && count > 0 ? (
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
  const [connections, pending, followers, following, workedWith, invites] = await Promise.all([
    listConnections(session.userId),
    listPendingConnections(session.userId),
    listFollowers(session.userId),
    listFollowing(session.userId),
    listWorkedWith(session.userId),
    listMyOrganisationInvites(session.userId),
  ]);
  const org = session.profile?.currentOrganisationId
    ? (await getOrganisationById(session.profile.currentOrganisationId)).data
    : null;
  const colleagues = org ? await listOrgPeople(org.id) : { data: [] };
  const sameOrg = org
    ? (await listPublicProfiles({ organisationId: org.id })).data.filter((p) => p.id !== session.userId)
    : [];
  const uniqueColleagues = [...colleagues.data, ...sameOrg.filter((p) => !colleagues.data.some((c) => c.id === p.id))].filter(
    (p) => p.id !== session.userId,
  );
  const discover = (await discoverPeople(session.userId)).data;
  const defaultTab =
    focus === "followers" || focus === "following" || focus === "pending" || focus === "worked" || focus === "invites"
      ? focus
      : "connections";

  return (
    <Tabs defaultValue={defaultTab}>
      <div className="-mx-3 md:mx-0">
        <TabsList className="px-3 [scrollbar-width:none] md:px-0 [&::-webkit-scrollbar]:hidden" aria-label="Network sections">
          <Trigger value="connections" label="Connections" count={connections.data.length} />
          <Trigger value="pending" label="Requests" count={pending.data.length} highlight />
          <Trigger value="invites" label="Invites" count={invites.data.length} highlight />
          <Trigger value="followers" label="Followers" count={followers.data.length} />
          <Trigger value="following" label="Following" count={following.data.length} />
          <Trigger value="worked" label="Worked with" count={workedWith.data.length} />
          <Trigger value="colleagues" label="Shared organisation" count={org ? uniqueColleagues.length : undefined} />
          <Trigger value="discover" label="Discover" />
        </TabsList>
      </div>
      <TabsContent value="connections">
        {connections.data.length === 0 ? (
          <EmptyState
            title="No connections yet"
            body="Accepted requests become connections who can see what you share with connections."
            action={<ActionLink href="/people">Find people</ActionLink>}
          />
        ) : (
          <PeopleList people={connections.data} connectionState="connected" />
        )}
      </TabsContent>
      <TabsContent value="pending">
        {pending.data.length === 0 ? (
          <EmptyState
            title="No pending requests"
            body="Incoming connection requests wait here until you accept or decline."
          />
        ) : (
          <PendingConnections items={pending.data} />
        )}
      </TabsContent>
      <TabsContent value="invites">
        {invites.data.length === 0 ? (
          <EmptyState
            title="No organisation invitations"
            body="Team invites from organisations appear here to accept or decline."
          />
        ) : (
          <OrganisationInvites items={invites.data} />
        )}
      </TabsContent>
      <TabsContent value="followers">
        {followers.data.length === 0 ? (
          <EmptyState
            title="No followers yet"
            body="Followers see your public updates. A complete passport with project proof helps you get found."
            action={<ActionLink href="/passport">Strengthen your passport</ActionLink>}
          />
        ) : (
          <PeopleList people={followers.data} />
        )}
      </TabsContent>
      <TabsContent value="following">
        {following.data.length === 0 ? (
          <EmptyState
            title="Not following anyone yet"
            body="Follow professionals to see public updates in your feed without connecting."
            action={<ActionLink href="/people">Browse professionals</ActionLink>}
          />
        ) : (
          <PeopleList people={following.data} />
        )}
      </TabsContent>
      <TabsContent value="worked">
        {workedWith.data.length === 0 ? (
          <EmptyState
            title="No shared project work yet"
            body="People appear when you both opt into the same public project."
            action={<ActionLink href="/passport?section=projects">Add a project</ActionLink>}
          />
        ) : (
          <PeopleList people={workedWith.data} />
        )}
      </TabsContent>
      <TabsContent value="colleagues">
        {!org ? (
          <EmptyState
            title="No shared organisation yet"
            body="Set your current organisation on your profile to list people who opted onto it."
          />
        ) : uniqueColleagues.length === 0 ? (
          <EmptyState
            title={`No public colleagues at ${org.name}`}
            body="Only people who opted to appear on this organisation are shown."
          />
        ) : (
          <PeopleList people={uniqueColleagues} />
        )}
      </TabsContent>
      <TabsContent value="discover">
        {discover.length === 0 ? (
          <EmptyState
            title="No more professionals to discover"
            body="Suggestions are caught up. The public directory lists every published passport."
            action={<ActionLink href="/people">Open the directory</ActionLink>}
          />
        ) : (
          <PeopleList people={discover} />
        )}
      </TabsContent>
    </Tabs>
  );
}
