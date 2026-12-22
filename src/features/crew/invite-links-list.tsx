"use client";

import { useState } from "react";
import { ChevronDown, Link2, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { Progress } from "@/components/ui/misc";
import { InviteCrewDialog, type InvitePreset } from "@/features/crew/invite-crew-dialog";
import { revokeCrewInvite } from "@/lib/actions/crew-invites";
import { removeOrganisationMember } from "@/lib/actions/organisation";
import type { CrewInviteState } from "@/lib/domain/crew-invites";
import type { OrgRole } from "@/lib/domain/org-permissions";

/**
 * The Team page's invite links (open ones first, then closed ones behind a
 * toggle) and the invitations sent by handle that nobody has answered yet.
 * A link's address is never shown again after it is made: only its hash is
 * stored. Labels arrive ready-made from the server.
 */

export type InviteLinkView = {
  id: string;
  /** The private note, or the person's name for a one-person link. */
  label: string | null;
  roleTitle: string;
  kindLabel: string;
  maxUses: number;
  useCount: number;
  state: CrewInviteState;
  /** "Expires 29 Dec", "Full", "Used", "Expired", "Turned off" */
  stateLabel: string;
  /** "3 of 25 joined", "Joined", "Not used yet" */
  progressLabel: string;
  /** "Made 5 Jan by Asha" */
  madeLabel: string | null;
  preset: InvitePreset;
};

export type PendingInvitationView = {
  membershipId: string;
  name: string;
  handleLabel: string | null;
  accessLabel: string;
  /** "Sent 5 Jan" */
  sentLabel: string | null;
  /** Why this viewer may not cancel it, or null when they may. */
  cancelRefusal: string | null;
};

function LinkRow({
  link,
  organisationId,
  organisationName,
  viewerRole,
}: {
  link: InviteLinkView;
  organisationId: string;
  organisationName: string;
  viewerRole: OrgRole;
}) {
  const open = link.state === "open";
  const kind = link.maxUses > 1 ? "Crew link" : "One person";
  return (
    <li className="px-4 py-3.5 sm:px-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-brand [&_svg]:size-4"
        >
          <Link2 />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold break-words text-foreground">{link.roleTitle}</p>
            <Badge variant={open ? "success" : "muted"}>{link.stateLabel}</Badge>
          </div>
          <p className="mt-0.5 text-xs leading-5 break-words text-text-secondary">
            {[kind, link.kindLabel, link.label].filter(Boolean).join(" · ")}
          </p>
          {link.maxUses > 1 ? (
            <Progress
              value={(Math.min(link.useCount, link.maxUses) / link.maxUses) * 100}
              label={`${link.roleTitle}: ${link.progressLabel}`}
              className="mt-2.5 max-w-xs"
            />
          ) : null}
          <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
            {[link.progressLabel, link.madeLabel].filter(Boolean).join(" · ")}
          </p>
          <div className="-ml-2 mt-1.5 flex flex-wrap items-center gap-1">
            {open ? (
              <ConfirmAction
                title="Turn off this link?"
                body="It stops working at once, wherever it was shared. People who already joined stay on the team."
                confirmLabel="Turn off"
                pendingLabel="Turning off…"
                destructive
                successToast="Link turned off"
                refreshOnSuccess
                onConfirm={async () => {
                  const result = await revokeCrewInvite({ inviteId: link.id });
                  return result.ok ? null : result.error;
                }}
              >
                <Button type="button" variant="ghost" size="touch" className="text-destructive hover:text-destructive">
                  Turn off
                </Button>
              </ConfirmAction>
            ) : null}
            <InviteCrewDialog
              organisationId={organisationId}
              organisationName={organisationName}
              viewerRole={viewerRole}
              preset={link.preset}
              trigger="row"
            />
          </div>
        </div>
      </div>
    </li>
  );
}

export function InviteLinksList({
  organisationId,
  organisationName,
  viewerRole,
  links,
  pending,
}: {
  organisationId: string;
  organisationName: string;
  viewerRole: OrgRole;
  links: InviteLinkView[];
  pending: PendingInvitationView[];
}) {
  const [showClosed, setShowClosed] = useState(false);
  const open = links.filter((link) => link.state === "open");
  const closed = links.filter((link) => link.state !== "open");

  return (
    <section id="invites" aria-labelledby="team-invites-title" className="scroll-mt-24">
      <h2 id="team-invites-title" className="type-section text-foreground">
        Invite links
      </h2>
      <p className="mt-1 text-sm leading-6 text-text-secondary">
        A link is shown once, when you make it. To share one again, make a new link like it and turn the old one off.
      </p>

      {open.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border-strong bg-white/70 px-4 py-3 text-sm leading-6 text-text-secondary">
          No open links. Make a crew link to share in your WhatsApp group or print as a QR code for the site.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-xs)]">
          {open.map((link) => (
            <LinkRow
              key={link.id}
              link={link}
              organisationId={organisationId}
              organisationName={organisationName}
              viewerRole={viewerRole}
            />
          ))}
        </ul>
      )}

      {closed.length > 0 ? (
        <div className="mt-3">
          <Button
            type="button"
            variant="ghost"
            size="touch"
            aria-expanded={showClosed}
            aria-controls="team-closed-links"
            onClick={() => setShowClosed((value) => !value)}
            className="-ml-2"
          >
            <ChevronDown aria-hidden className={showClosed ? "rotate-180 transition-transform" : "transition-transform"} />
            {showClosed ? "Hide closed links" : `Show closed links (${closed.length})`}
          </Button>
          {showClosed ? (
            <ul
              id="team-closed-links"
              className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white/80"
            >
              {closed.map((link) => (
                <LinkRow
                  key={link.id}
                  link={link}
                  organisationId={organisationId}
                  organisationName={organisationName}
                  viewerRole={viewerRole}
                />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {pending.length > 0 ? (
        <div className="mt-6">
          <h3 className="type-card text-foreground">Invitations on IDENTITI</h3>
          <p className="mt-0.5 text-sm leading-6 text-text-secondary">Sent by handle. They accept from their notifications.</p>
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-xs)]">
            {pending.map((invitation) => (
              <li key={invitation.membershipId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                <span
                  aria-hidden
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-muted text-text-secondary [&_svg]:size-4"
                >
                  <Mail />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold break-words text-foreground">{invitation.name}</p>
                  <p className="text-xs leading-5 text-text-secondary">
                    {[invitation.handleLabel, invitation.accessLabel, invitation.sentLabel].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {invitation.cancelRefusal === null ? (
                  <ConfirmAction
                    title={`Cancel the invitation to ${invitation.name}?`}
                    body="They can no longer accept it. You can invite them again later."
                    confirmLabel="Cancel invitation"
                    cancelLabel="Keep it"
                    pendingLabel="Cancelling…"
                    destructive
                    successToast="Invitation cancelled"
                    refreshOnSuccess
                    onConfirm={async () => {
                      const result = await removeOrganisationMember({ membershipId: invitation.membershipId });
                      return result.ok ? null : result.error;
                    }}
                  >
                    <Button type="button" variant="ghost" size="touch" className="text-text-secondary">
                      Cancel invitation
                    </Button>
                  </ConfirmAction>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
