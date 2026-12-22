import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { BadgeCheck, Hourglass, Link2, QrCode, ShieldAlert, Users } from "lucide-react";
import { OrgMonogram } from "@/components/identity/visuals";
import { QueryNotice } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Stat, StatGroup } from "@/components/ui/stat";
import { InviteCrewDialog } from "@/features/crew/invite-crew-dialog";
import { InviteLinksList, type InviteLinkView, type PendingInvitationView } from "@/features/crew/invite-links-list";
import { TeamRoster, type TeamMemberView } from "@/features/crew/team-roster";
import { crewInvitesAvailable, loadCrewTeam, type CrewInviteView } from "@/lib/data/crew";
import { getOrganisationBySlug } from "@/lib/data/network";
import { getAuthContext } from "@/lib/data/query";
import { COMPANY_EDIT_ANCHORS } from "@/lib/domain/company-ui-profile";
import {
  confirmedChipLabel,
  istDayMonth,
  joinedLabel,
  memberKindLabel,
  monthYearOfDate,
  type CrewRosterEntry,
} from "@/lib/domain/crew-invites";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import {
  ORG_ROLES,
  asOrgRole,
  canManageMembers,
  orgRoleLabel,
  removalRefusal,
  roleChangeRefusal,
  type OrgRole,
} from "@/lib/domain/org-permissions";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { publicHandleLabel } from "@/lib/domain/public-handle";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import { createServerSupabase } from "@/lib/supabase/server";

/**
 * /companies/<slug>/team: the owners' and admins' page for bringing the crew
 * onto IDENTITI. Invite by WhatsApp or QR, see who joined, confirm their
 * roles, manage access and links. Missing (404) until the
 * "company-crew-invites" switch is on and the migration is applied.
 */

export const metadata: Metadata = { title: "Team", robots: NOINDEX_ROBOTS };

const DAY_MS = 86_400_000;

/** The server's clock for this request, read once so every "Joined" label uses the same instant. */
function requestClock(): number {
  return Date.now();
}

type MemberContext = { viewerRole: OrgRole; activeOwners: number; now: number };

function displayName(entry: CrewRosterEntry) {
  const fullName = entry.fullName?.trim() ?? "";
  const handleLabel = publicHandleLabel(entry.handle);
  const named = isNamedProfile(fullName);
  // A profile hidden from this viewer comes back without a name or handle.
  return { named, fullName, handleLabel, name: named ? fullName : (handleLabel ?? "Account not shown") };
}

function memberView(entry: CrewRosterEntry, context: MemberContext): TeamMemberView | null {
  const orgRole = asOrgRole(entry.orgRole);
  if (!orgRole) return null;
  const person = displayName(entry);
  const target = {
    role: orgRole,
    status: entry.inviteStatus,
    isSelf: entry.isViewer,
    isLastActiveOwner: orgRole === "owner" && entry.inviteStatus === "active" && context.activeOwners === 1,
  };
  const role = entry.role;
  return {
    membershipId: entry.membershipId,
    profileId: entry.profileId,
    name: person.name,
    handleLabel: person.handleLabel,
    href: person.handleLabel && entry.handle ? `/passport/${entry.handle}` : null,
    avatarPath: entry.avatarPath,
    hue: hueFromId(entry.profileId),
    initials: person.named ? initialsFromName(person.fullName) : "?",
    orgRole,
    kindLabel: memberKindLabel(entry.memberKind),
    joinedLabel: joinedLabel(entry.createdAt, context.now),
    isViewer: entry.isViewer,
    isStaff: entry.isStaff,
    isPrivate: entry.visibility === "private",
    isDemo: isDemoRecordId(entry.profileId),
    role: role
      ? {
          experienceId: role.experienceId,
          title: role.title,
          startDate: role.startDate,
          startLabel: monthYearOfDate(role.startDate),
          ended: Boolean(role.endDate),
          endLabel: monthYearOfDate(role.endDate),
          confirmed: role.confirmed,
          confirmedLabel: role.confirmed ? confirmedChipLabel(role.confirmedAt) : null,
        }
      : null,
    roleState: entry.roleState,
    roleOptions: ORG_ROLES.filter((option) => option === orgRole || roleChangeRefusal(context.viewerRole, target, option) === null),
    removeRefusal: removalRefusal(context.viewerRole, target),
  };
}

function pendingView(entry: CrewRosterEntry, viewerRole: OrgRole): PendingInvitationView | null {
  const orgRole = asOrgRole(entry.orgRole);
  if (!orgRole) return null;
  const person = displayName(entry);
  const sent = istDayMonth(entry.createdAt);
  return {
    membershipId: entry.membershipId,
    name: person.name,
    handleLabel: person.named ? person.handleLabel : null,
    accessLabel: orgRoleLabel(orgRole),
    sentLabel: sent ? `Sent ${sent}` : null,
    cancelRefusal: removalRefusal(viewerRole, { role: orgRole, status: entry.inviteStatus, isSelf: entry.isViewer, isLastActiveOwner: false }),
  };
}

function linkView(invite: CrewInviteView): InviteLinkView {
  const made = istDayMonth(invite.createdAt);
  const creator = isNamedProfile(invite.creatorName) ? invite.creatorName : null;
  const days = Math.round((Date.parse(invite.expiresAt) - Date.parse(invite.createdAt)) / DAY_MS);
  return {
    id: invite.id,
    label: invite.label,
    roleTitle: invite.roleTitle,
    kindLabel: memberKindLabel(invite.memberKind),
    maxUses: invite.maxUses,
    useCount: invite.useCount,
    state: invite.state,
    stateLabel: invite.stateLabel,
    progressLabel: invite.progressLabel,
    madeLabel: made ? `Made ${made}${creator ? ` by ${creator}` : ""}` : null,
    preset: {
      mode: invite.maxUses > 1 ? "crew" : "person",
      roleTitle: invite.roleTitle,
      memberKind: invite.memberKind,
      maxUses: invite.maxUses,
      validDays: Number.isFinite(days) ? days : undefined,
    },
  };
}

function FirstRun({ invite }: { invite: ReactNode }) {
  const steps = [
    { icon: Link2, title: "Make a crew link", body: "Pick the role and how many people. One link covers the whole crew." },
    { icon: QrCode, title: "Share it on WhatsApp or print the QR", body: "Post it in your site group, or pin the QR code on the notice board." },
    { icon: BadgeCheck, title: "Confirm their roles", body: "Once confirmed, their passports show Employer confirmed." },
  ];
  return (
    <section aria-labelledby="team-first-run" className="rounded-2xl border border-border bg-white p-4 shadow-[var(--shadow-xs)] sm:p-6">
      <h2 id="team-first-run" className="type-section text-foreground">
        Bring your crew onto IDENTITI
      </h2>
      <p className="mt-1 text-sm leading-6 text-text-secondary">
        Your workers get a passport that shows where they work, and you get a team you can vouch for.
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="rounded-xl border border-border bg-surface-muted/50 p-3.5">
            <span aria-hidden className="grid size-8 place-items-center rounded-full bg-white text-brand shadow-[var(--shadow-xs)] [&_svg]:size-4">
              <step.icon />
            </span>
            <p className="mt-2.5 text-sm font-semibold text-foreground">
              <span className="sr-only">Step {index + 1}: </span>
              {step.title}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-text-secondary">{step.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-4">{invite}</div>
    </section>
  );
}

export default async function CompanyTeamPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await crewInvitesAvailable())) notFound();
  const { slug } = await params;
  const session = await getAuthContext();
  if (!session.userId) redirect(`/auth/sign-in?next=${encodeURIComponent(`/companies/${slug}/team`)}`);

  const org = await getOrganisationBySlug(slug);
  if (org.meta.error) return <QueryNotice configured={org.meta.configured} error={org.meta.error} variant="page" />;
  if (!org.data) notFound();
  const organisation = org.data;
  const publicHref = brandPublicHref(organisation.passportKind, organisation.slug);

  const supabase = await createServerSupabase();
  if (!supabase) redirect(publicHref);
  const viewerRole = asOrgRole((await supabase.rpc("trust_org_role", { org_id: organisation.id })).data);
  if (!viewerRole || !canManageMembers(viewerRole)) redirect(publicHref);

  const now = requestClock();
  const demo = isDemoRecordId(organisation.id);
  const team = await loadCrewTeam(organisation.id, session.userId, now);
  const activeOwners = team.roster.members.filter((entry) => entry.orgRole === "owner").length;
  const context: MemberContext = { viewerRole, activeOwners, now };
  const members = team.roster.members.flatMap((entry) => memberView(entry, context) ?? []);
  const waiting = team.roster.waiting.flatMap((entry) => memberView(entry, context) ?? []);
  const pending = team.roster.pending.flatMap((entry) => pendingView(entry, viewerRole) ?? []);
  const links = team.invites.map(linkView);
  const openLinks = links.filter((link) => link.state === "open").length;
  const verifyHref = `/companies/${organisation.slug}/edit#${COMPANY_EDIT_ANCHORS.catalogue}`;
  const firstRun = !team.failed && !demo && team.roster.counts.members <= 1 && links.length === 0 && pending.length === 0;

  const inviteButton = demo ? null : (
    <InviteCrewDialog
      organisationId={organisation.id}
      organisationName={organisation.name}
      viewerRole={viewerRole}
      triggerClassName="w-full sm:w-auto"
    />
  );

  return (
    <div className="content-wrap space-y-6 sm:space-y-8">
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <OrgMonogram
            name={organisation.name}
            src={organisation.logoPath}
            size={56}
            className="rounded-xl border border-border shadow-[var(--shadow-xs)]"
          />
          <div className="min-w-0">
            <p className="type-micro break-words text-brand">{organisation.name}</p>
            <h1 className="type-page mt-0.5 text-foreground">Team</h1>
            <p className="mt-1 max-w-xl text-sm leading-6 text-text-secondary">
              Invite your crew by WhatsApp or QR code, then confirm their roles.
            </p>
            {demo ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="demo">Demo</Badge>
                <span className="text-xs text-muted-foreground">Demonstration organisations cannot invite people.</span>
              </div>
            ) : null}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:shrink-0">
          {inviteButton}
          <Button asChild variant="outline" size="touch" className="w-full sm:w-auto">
            <Link href={publicHref}>View public page</Link>
          </Button>
        </div>
      </header>

      {team.failed ? (
        <QueryNotice
          configured
          error="We couldn't load your team just now. Refresh the page to try again."
          variant="inline"
          title="Couldn't load your team"
        />
      ) : (
        <>
          <StatGroup aria-label="Team at a glance">
            <Stat icon={<Users aria-hidden />} label="Members" value={team.roster.counts.members} />
            <Stat
              icon={<Hourglass aria-hidden />}
              label="Waiting for you"
              value={team.roster.counts.waiting}
              hint={team.canConfirm ? "Roles to confirm" : "Self declared for now"}
            />
            <Stat icon={<BadgeCheck aria-hidden />} label="Employer confirmed" value={team.roster.counts.confirmed} />
            <Stat icon={<Link2 aria-hidden />} label="Open invite links" value={openLinks} />
          </StatGroup>

          {!team.canConfirm && !demo ? (
            <section
              aria-labelledby="team-verify"
              className="flex gap-3 rounded-2xl border border-warning/25 bg-[#fbf3e8] p-4 sm:p-5"
            >
              <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
              <div className="min-w-0">
                <h2 id="team-verify" className="type-card text-foreground">
                  Confirming roles needs a verified business
                </h2>
                <p className="mt-1 text-sm leading-6 text-text-secondary">
                  People can join now; their roles show as self declared. Once the Tatva team has checked {organisation.name}
                  {"'"}s GST or KYC, you can confirm them here.
                </p>
                <Link
                  href={verifyHref}
                  className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline sm:min-h-0"
                >
                  List a business credential
                </Link>
              </div>
            </section>
          ) : null}

          {firstRun ? <FirstRun invite={inviteButton} /> : null}

          <TeamRoster
            organisationName={organisation.name}
            canConfirm={team.canConfirm}
            waiting={waiting}
            members={members}
            counts={{
              all: team.roster.counts.members,
              confirmed: team.roster.counts.confirmed,
              notConfirmed: team.roster.counts.notConfirmed,
              staff: team.roster.counts.staff,
            }}
            verifyHref={verifyHref}
          />

          <InviteLinksList
            organisationId={organisation.id}
            organisationName={organisation.name}
            viewerRole={viewerRole}
            links={demo ? [] : links}
            pending={pending}
          />
        </>
      )}
    </div>
  );
}
