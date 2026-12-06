import Link from "next/link";
import { PersonCard } from "@/components/cards/entity-cards";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/states/empty-state";
import { cn } from "@/lib/utils";
import { PendingConnections } from "@/features/network/pending-connections";
import { OrganisationInvites } from "@/features/network/org-invites";
import { getAuthContext } from "@/lib/data/query";
import { getOrganisationById, listConnections, listOrgPeople, listPublicProfiles } from "@/lib/data/network";
import { discoverPeople, listFollowers, listFollowing, listMyOrganisationInvites, listPendingConnections, listWorkedWith } from "@/lib/data/workspace";

const GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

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
        body="Connections, shared organisations and people you have worked with are private to your account."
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
            body="Connections are people who accepted your request, or whose request you accepted. They can see what you share with connections on your passport."
            action={<ActionLink href="/people">Find people you have worked with</ActionLink>}
          />
        ) : (
          <div className={GRID}>
            {connections.data.map((p) => (
              <PersonCard key={p.id} profile={p} connectionState="connected" />
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="pending">
        {pending.data.length === 0 ? (
          <EmptyState
            title="No pending requests"
            body="When someone asks to connect with you, the request waits here until you accept or decline it."
          />
        ) : (
          <PendingConnections items={pending.data} />
        )}
      </TabsContent>
      <TabsContent value="invites">
        {invites.data.length === 0 ? (
          <EmptyState
            title="No organisation invitations"
            body="When an organisation adds you as a team member, the invitation appears here for you to accept or decline."
          />
        ) : (
          <OrganisationInvites items={invites.data} />
        )}
      </TabsContent>
      <TabsContent value="followers">
        {followers.data.length === 0 ? (
          <EmptyState
            title="No followers yet"
            body="People who follow your passport see your public updates. A complete passport with project proof is the best way to be found."
            action={<ActionLink href="/passport">Strengthen your passport</ActionLink>}
          />
        ) : (
          <div className={GRID}>
            {followers.data.map((p) => (
              <PersonCard key={p.id} profile={p} />
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="following">
        {following.data.length === 0 ? (
          <EmptyState
            title="Not following anyone yet"
            body="Follow professionals to see their public updates in your feed without needing a connection."
            action={<ActionLink href="/people">Browse professionals</ActionLink>}
          />
        ) : (
          <div className={GRID}>
            {following.data.map((p) => (
              <PersonCard key={p.id} profile={p} />
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="worked">
        {workedWith.data.length === 0 ? (
          <EmptyState
            title="No shared project work yet"
            body="People appear here when you both opted into the same public project. Add a project you delivered to your passport to start building this list."
            action={<ActionLink href="/passport?section=projects">Add a project</ActionLink>}
          />
        ) : (
          <div className={GRID}>
            {workedWith.data.map((p) => (
              <PersonCard key={p.id} profile={p} />
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="colleagues">
        {!org ? (
          <EmptyState
            title="No shared organisation yet"
            body="When your current organisation is set on your profile, people who opted to appear on it will list here."
          />
        ) : uniqueColleagues.length === 0 ? (
          <EmptyState
            title={`No public colleagues at ${org.name}`}
            body="Only people who opted to appear on this organisation are shown."
          />
        ) : (
          <div className={GRID}>
            {uniqueColleagues.map((p) => (
              <PersonCard key={p.id} profile={p} />
            ))}
          </div>
        )}
      </TabsContent>
      <TabsContent value="discover">
        {discover.length === 0 ? (
          <EmptyState
            title="No more professionals to discover"
            body="You have seen everyone suggested for now. The public directory lists every professional with a public passport."
            action={<ActionLink href="/people">Open the directory</ActionLink>}
          />
        ) : (
          <div className={GRID}>
            {discover.map((p) => (
              <PersonCard key={p.id} profile={p} />
            ))}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}
