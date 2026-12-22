"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, CheckCheck, EyeOff, Hourglass } from "lucide-react";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { fieldBase } from "@/components/ui/input";
import { confirmCrewRole } from "@/lib/actions/crew-invites";
import { changeOrganisationMemberRole, removeOrganisationMember } from "@/lib/actions/organisation";
import type { CrewRosterFilter, CrewRoleState } from "@/lib/domain/crew-invites";
import { orgRoleLabel, type OrgRole } from "@/lib/domain/org-permissions";
import { cn } from "@/lib/utils";

/**
 * The Team page's people: who is waiting for a confirmation, and everyone on
 * the team with their access, their role at this organisation and what it
 * shows on their passport. Every label (dates included) arrives ready-made
 * from the server; this component only runs the actions.
 */

export type TeamRoleView = {
  experienceId: string;
  title: string;
  /** "2024-03-01" exactly as stored: the confirmation checks it has not changed. */
  startDate: string | null;
  /** "Mar 2024" */
  startLabel: string | null;
  ended: boolean;
  /** "Jan 2026" */
  endLabel: string | null;
  confirmed: boolean;
  /** "Employer confirmed · Dec 2026" */
  confirmedLabel: string | null;
};

export type TeamMemberView = {
  membershipId: string;
  profileId: string;
  name: string;
  handleLabel: string | null;
  /** Their public passport, or null without a public handle. */
  href: string | null;
  avatarPath: string | null;
  hue: number;
  initials: string;
  orgRole: OrgRole;
  /** "Employee", "Contract professional" … */
  kindLabel: string;
  /** "Joined 5 Jan" */
  joinedLabel: string | null;
  isViewer: boolean;
  isStaff: boolean;
  isPrivate: boolean;
  isDemo: boolean;
  role: TeamRoleView | null;
  roleState: CrewRoleState;
  /** Access levels this viewer may switch them to (the current one included). */
  roleOptions: OrgRole[];
  /** Why this viewer may not remove them, or null when they may. */
  removeRefusal: string | null;
};

type Counts = { all: number; confirmed: number; notConfirmed: number; staff: number };

const SELECT = cn(fieldBase, "h-11 w-auto px-2.5 text-sm sm:h-9");

const FILTERS: { id: CrewRosterFilter; label: string; count: keyof Counts }[] = [
  { id: "all", label: "All", count: "all" },
  { id: "confirmed", label: "Employer confirmed", count: "confirmed" },
  { id: "not_confirmed", label: "Not confirmed", count: "notConfirmed" },
  { id: "staff", label: "Owners, admins & recruiters", count: "staff" },
];

function matches(member: TeamMemberView, filter: CrewRosterFilter) {
  switch (filter) {
    case "confirmed":
      return member.roleState === "confirmed";
    case "not_confirmed":
      return member.roleState !== "confirmed";
    case "staff":
      return member.isStaff;
    default:
      return true;
  }
}

function RoleChip({ member }: { member: TeamMemberView }) {
  const role = member.role;
  if (!role) {
    return (
      <Badge variant="outline">
        No role here on their passport
      </Badge>
    );
  }
  if (role.confirmed) {
    return (
      <Badge variant="verified">
        <BadgeCheck aria-hidden />
        {role.confirmedLabel ?? "Employer confirmed"}
      </Badge>
    );
  }
  if (role.ended) return <Badge variant="muted">{role.endLabel ? `Ended ${role.endLabel}` : "Ended"}</Badge>;
  return <Badge variant="neutral">Self declared</Badge>;
}

function PersonLine({ member, detail }: { member: TeamMemberView; detail: string | null }) {
  const name = (
    <>
      {member.name}
      {member.isViewer ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
    </>
  );
  return (
    <div className="flex min-w-0 items-start gap-3">
      <InitialsAvatar initials={member.initials} hue={member.hue} size={40} src={member.avatarPath} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold break-words text-foreground">
          {member.href ? (
            <Link href={member.href} className="underline-offset-4 hover:underline focus-visible:underline">
              {name}
            </Link>
          ) : (
            name
          )}
        </p>
        {detail ? <p className="mt-0.5 text-xs leading-5 break-words text-text-secondary">{detail}</p> : null}
      </div>
    </div>
  );
}

function roleDetail(member: TeamMemberView) {
  const role = member.role;
  const since = role && !role.ended && role.startLabel ? `Since ${role.startLabel}` : null;
  const parts = [role?.title ?? null, since, member.joinedLabel];
  return parts.filter(Boolean).join(" · ") || null;
}

/** Confirm (or withdraw) one role: exactly the title and start date on screen. */
function ConfirmRoleButton({
  member,
  organisationName,
  withdraw = false,
  className,
}: {
  member: TeamMemberView;
  organisationName: string;
  withdraw?: boolean;
  className?: string;
}) {
  const role = member.role;
  if (!role) return null;
  const since = role.startLabel ? ` since ${role.startLabel}` : "";
  return (
    <ConfirmAction
      title={withdraw ? "Withdraw your confirmation?" : `Confirm ${member.name}'s role?`}
      body={
        withdraw
          ? `"${role.title}" on ${member.name}'s passport goes back to self declared. They are told.`
          : `Confirm that ${member.name} works with ${organisationName} as "${role.title}"${since}. Their passport shows it as Employer confirmed, and they are told. You can withdraw it later.`
      }
      confirmLabel={withdraw ? "Withdraw" : "Confirm role"}
      pendingLabel={withdraw ? "Withdrawing…" : "Confirming…"}
      destructive={withdraw}
      successToast={withdraw ? "Confirmation withdrawn" : "Role confirmed"}
      refreshOnSuccess
      onConfirm={async () => {
        const result = await confirmCrewRole({
          experienceId: role.experienceId,
          confirm: !withdraw,
          expectedTitle: role.title,
          expectedStart: role.startDate,
        });
        return result.ok ? null : result.error;
      }}
    >
      <Button type="button" variant={withdraw ? "ghost" : "default"} size="touch" className={className}>
        {withdraw ? null : <CheckCheck aria-hidden />}
        {withdraw ? "Withdraw confirmation" : "Confirm role"}
      </Button>
    </ConfirmAction>
  );
}

function RemoveButton({ member, organisationName, label = "Remove" }: { member: TeamMemberView; organisationName: string; label?: string }) {
  if (member.isViewer || member.removeRefusal !== null) return null;
  return (
    <ConfirmAction
      title={`Remove ${member.name} from ${organisationName}?`}
      body={`They lose access to the team and leave the team page. Their open role at ${organisationName} is ended on their passport today.`}
      confirmLabel="Remove"
      pendingLabel="Removing…"
      destructive
      successToast="Removed from the team"
      refreshOnSuccess
      onConfirm={async () => {
        const result = await removeOrganisationMember({ membershipId: member.membershipId });
        return result.ok ? null : result.error;
      }}
    >
      <Button type="button" variant="ghost" size="touch" className="text-text-secondary">
        {label}
      </Button>
    </ConfirmAction>
  );
}

/** Access level picker. Shows the new level at once and snaps back if the change is refused. */
function AccessControl({
  member,
  disabled,
  onChange,
}: {
  member: TeamMemberView;
  disabled: boolean;
  onChange: (role: OrgRole) => Promise<boolean>;
}) {
  const id = useId();
  const [value, setValue] = useState<OrgRole>(member.orgRole);
  if (member.roleOptions.length <= 1) {
    return <span className="text-xs font-medium text-text-secondary">{orgRoleLabel(member.orgRole)}</span>;
  }
  return (
    <>
      <label htmlFor={id} className="sr-only">
        Access for {member.name}
      </label>
      <select
        id={id}
        className={SELECT}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const next = event.currentTarget.value as OrgRole;
          setValue(next);
          void onChange(next).then((ok) => {
            if (!ok) setValue(member.orgRole);
          });
        }}
      >
        {member.roleOptions.map((role) => (
          <option key={role} value={role}>
            {orgRoleLabel(role)}
          </option>
        ))}
      </select>
    </>
  );
}

export function TeamRoster({
  organisationName,
  canConfirm,
  waiting,
  members,
  counts,
  verifyHref,
}: {
  organisationName: string;
  /** The business has a GST or KYC check, so it can confirm roles. */
  canConfirm: boolean;
  waiting: TeamMemberView[];
  members: TeamMemberView[];
  counts: Counts;
  /** Where to list a business credential. */
  verifyHref: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<CrewRosterFilter>("all");
  const [accessError, setAccessError] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const shown = members.filter((member) => matches(member, filter));

  async function changeAccess(member: TeamMemberView, next: OrgRole): Promise<boolean> {
    setAccessError(null);
    setChanging(member.membershipId);
    try {
      const result = await changeOrganisationMemberRole({ membershipId: member.membershipId, orgRole: next });
      if (!result.ok) {
        setAccessError(`${member.name}: ${result.error}`);
        return false;
      }
      toast.success(`${member.name} is now ${orgRoleLabel(next).toLowerCase()}`);
      router.refresh();
      return true;
    } catch {
      setAccessError(`${member.name}: that did not go through. Try again.`);
      return false;
    } finally {
      setChanging(null);
    }
  }

  return (
    <>
      <section id="waiting" aria-labelledby="team-waiting-title" className="scroll-mt-24">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="team-waiting-title" className="type-section text-foreground">
            Waiting for you
          </h2>
          {waiting.length > 0 ? <span className="text-sm text-muted-foreground tabular-nums">{waiting.length}</span> : null}
        </div>
        {canConfirm ? (
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            People who joined and added a role at {organisationName}. Confirm only the people who really work with you.
          </p>
        ) : (
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            Their roles show as self declared. You can confirm them once the Tatva team has verified your business.{" "}
            <Link href={verifyHref} className="font-medium text-brand underline-offset-4 hover:underline">
              List a business credential
            </Link>
          </p>
        )}
        {waiting.length === 0 ? (
          <p className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-border-strong bg-white/70 px-4 py-3 text-sm text-text-secondary">
            <CheckCheck aria-hidden className="size-4 shrink-0 text-success" />
            Nobody is waiting. New joiners show here.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-xs)]">
            {waiting.map((member) => (
              <li key={member.membershipId} className="px-4 py-3.5 sm:px-5">
                <PersonLine member={member} detail={roleDetail(member)} />
                <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-[52px]">
                  {canConfirm ? (
                    <ConfirmRoleButton member={member} organisationName={organisationName} className="flex-1 sm:flex-none" />
                  ) : (
                    <Badge variant="neutral" size="md">
                      <Hourglass aria-hidden />
                      Self declared
                    </Badge>
                  )}
                  <RemoveButton member={member} organisationName={organisationName} label="Not on our team" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="members" aria-labelledby="team-members-title" className="scroll-mt-24">
        <h2 id="team-members-title" className="type-section text-foreground">
          Members
        </h2>
        <div role="group" aria-label="Show members" className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9",
                filter === option.id
                  ? "border-brand/30 bg-secondary text-brand"
                  : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
              )}
            >
              {option.label}
              <span className="tabular-nums text-muted-foreground">{counts[option.count]}</span>
            </button>
          ))}
        </div>
        {accessError ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {accessError}
          </p>
        ) : null}
        {shown.length === 0 ? (
          <p role="status" className="mt-3 rounded-xl border border-dashed border-border-strong bg-white/70 px-4 py-3 text-sm text-text-secondary">
            No one matches this filter.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-xs)]">
            {shown.map((member) => {
              const role = member.role;
              const canConfirmThis = canConfirm && !member.isViewer && role !== null && !role.ended && !role.confirmed;
              const canWithdraw = role !== null && role.confirmed;
              return (
                <li key={member.membershipId} className="px-4 py-3.5 sm:px-5">
                  <PersonLine member={member} detail={[member.handleLabel, roleDetail(member)].filter(Boolean).join(" · ") || null} />
                  <div className="mt-2 flex flex-wrap gap-1.5 sm:pl-[52px]">
                    <RoleChip member={member} />
                    <Badge variant="outline">{member.kindLabel}</Badge>
                    {member.isPrivate ? (
                      <Badge variant="muted">
                        <EyeOff aria-hidden />
                        Not on the public page
                      </Badge>
                    ) : null}
                    {member.isDemo ? <Badge variant="demo">Demo</Badge> : null}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:pl-[52px]">
                    <AccessControl
                      key={member.orgRole}
                      member={member}
                      disabled={changing !== null}
                      onChange={(next) => changeAccess(member, next)}
                    />
                    {canConfirmThis ? <ConfirmRoleButton member={member} organisationName={organisationName} /> : null}
                    {canWithdraw ? <ConfirmRoleButton member={member} organisationName={organisationName} withdraw /> : null}
                    <RemoveButton member={member} organisationName={organisationName} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Only owners change access or manage other owners. A team always keeps at least one owner.
        </p>
      </section>
    </>
  );
}
