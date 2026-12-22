import Link from "next/link";
import {
  BadgeCheck,
  CircleAlert,
  Clock,
  DoorOpen,
  Eye,
  Link2Off,
  LogIn,
  ShieldCheck,
  UserRoundCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { CoverBand, OrgMonogram } from "@/components/identity/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusPage } from "@/components/ui/status-page";
import { CopyLinkButton } from "@/features/crew/invite-share-step";
import { JoinInviteForm, type JoinViewer } from "@/features/crew/join-invite-form";
import type { CrewInvitePreview } from "@/lib/data/crew";
import { crewJoinCopy, crewJoinPromises, istDayMonth, memberKindLabel, possessive } from "@/lib/domain/crew-invites";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { organisationTypeLabel } from "@/lib/domain/org-config";

/**
 * /join/<token>: what a team invite shows, for every state of the link and
 * of the person looking at it. Everything on the card is the organisation's
 * own record (its real cover, logo and business checks); invalid and
 * unavailable links name no organisation at all.
 */

const ACTION = "h-12 w-full px-5 text-[15px] sm:h-11";

type Organisation = NonNullable<CrewInvitePreview["organisation"]>;

function Home() {
  return (
    <Button asChild variant="outline" className="h-11 px-5 sm:h-10">
      <Link href="/">Go to IDENTITI</Link>
    </Button>
  );
}

function CheckChips({ organisation }: { organisation: Organisation }) {
  if (!organisation.gstVerified && !organisation.kycVerified) {
    return (
      <Badge variant="neutral" size="md">
        Not yet verified by the Tatva team
      </Badge>
    );
  }
  return (
    <>
      {organisation.gstVerified ? (
        <Badge variant="verified" size="md">
          <BadgeCheck aria-hidden />
          GST verified
        </Badge>
      ) : null}
      {organisation.kycVerified ? (
        <Badge variant="verified" size="md">
          <ShieldCheck aria-hidden />
          KYC verified
        </Badge>
      ) : null}
    </>
  );
}

/** The company card: real cover and logo, name, type and city, real checks, and the role offered. */
function OrganisationCard({
  organisation,
  roleTitle,
  memberKind,
  children,
}: {
  organisation: Organisation;
  roleTitle: string | null;
  memberKind: string | null;
  children?: ReactNode;
}) {
  const meta = [organisation.type ? organisationTypeLabel(organisation.type) : null, organisation.city].filter(Boolean).join(" · ");
  return (
    <section
      aria-labelledby="join-organisation-name"
      className="overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-card)]"
    >
      <CoverBand tone="office" src={organisation.coverPath} className="h-28" />
      <div className="relative px-4 pb-5 sm:px-6 sm:pb-6">
        <OrgMonogram
          name={organisation.name}
          src={organisation.logoPath}
          size={64}
          className="-mt-8 rounded-xl border border-border shadow-[var(--shadow-sm)] ring-4 ring-white"
        />
        <h1 id="join-organisation-name" className="type-section mt-3 break-words text-foreground">
          {organisation.name}
        </h1>
        {meta ? <p className="mt-0.5 text-sm text-text-secondary">{meta}</p> : null}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <CheckChips organisation={organisation} />
        </div>
        {roleTitle ? (
          <div className="mt-5 rounded-xl border border-border bg-surface-muted/60 px-4 py-3.5">
            <p className="type-micro text-muted-foreground">Invites you to join as</p>
            <p className="mt-1 text-2xl leading-tight font-semibold tracking-[-0.02em] break-words text-foreground">{roleTitle}</p>
            <p className="mt-1 text-sm text-text-secondary">{memberKindLabel(memberKind)}</p>
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}

const PROMISE_ICONS: LucideIcon[] = [Users, UserRoundCheck, BadgeCheck, DoorOpen];

function Promises({ organisation, roleTitle }: { organisation: Organisation; roleTitle: string }) {
  const canConfirm = organisation.gstVerified || organisation.kycVerified;
  const lines = crewJoinPromises({ organisationName: organisation.name, roleTitle, canConfirm });
  return (
    <section aria-labelledby="join-promises" className="mt-5">
      <h2 id="join-promises" className="type-card text-foreground">
        When you join
      </h2>
      <ul className="mt-3 space-y-3">
        {lines.map((line, index) => {
          const Icon = PROMISE_ICONS[index] ?? Users;
          return (
            <li key={line} className="flex gap-3 text-sm leading-6 text-text-secondary">
              <span
                aria-hidden
                className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-brand [&_svg]:size-3.5"
              >
                <Icon />
              </span>
              <span>{line}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex gap-2 rounded-lg border border-border bg-surface-muted/60 px-3 py-2.5 text-xs leading-5 text-text-secondary">
        <Eye aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span>
          {organisation.name} sees your IDENTITI name and passport. Joining does not share your phone number.
        </span>
      </p>
    </section>
  );
}

export function JoinInvite({
  preview,
  path,
  token,
  viewer,
  years,
}: {
  /** Null when the invite could not be read (the page says so instead of guessing). */
  preview: CrewInvitePreview | null;
  /** "/join/<token>", for the sign-in return path and the copy button. */
  path: string;
  token: string;
  viewer: JoinViewer | null;
  /** Start years for the join form, computed on the server. */
  years: number[];
}) {
  if (!preview) {
    return (
      <StatusPage
        icon={CircleAlert}
        tone="alert"
        title="We couldn't open this invite"
        description="Something went wrong on our side. Wait a moment, then open the link again."
        actions={
          <Button asChild className="h-11 px-5 sm:h-10">
            <Link href={path}>Try again</Link>
          </Button>
        }
      />
    );
  }

  if (preview.status === "rate_limited") {
    return (
      <StatusPage
        icon={Clock}
        tone="alert"
        title="Too many attempts"
        description="Wait a minute and try again."
        actions={
          <Button asChild className="h-11 px-5 sm:h-10">
            <Link href={path}>Try again</Link>
          </Button>
        }
      />
    );
  }

  const organisation = preview.organisation;
  if (preview.status === "invalid" || preview.status === "unavailable" || !organisation) {
    const copy = crewJoinCopy(preview.status === "unavailable" ? "unavailable" : "invalid");
    return <StatusPage icon={Link2Off} title={copy.title} description={copy.body} actions={<Home />} />;
  }

  const publicHref = brandPublicHref(organisation.passportKind, organisation.slug);
  const canConfirm = organisation.gstVerified || organisation.kycVerified;

  if (preview.status !== "ok") {
    const copy = crewJoinCopy(preview.status, { organisationName: organisation.name, canConfirm });
    return (
      <div className="space-y-5">
        <OrganisationCard organisation={organisation} roleTitle={null} memberKind={null} />
        <div role="status" className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)] sm:p-5">
          <p className="type-card text-foreground">{copy.title}</p>
          <p className="mt-1 text-sm leading-6 text-text-secondary">{copy.body}</p>
          <Button asChild variant="outline" className="mt-4 h-11 w-full sm:h-10 sm:w-auto">
            <Link href={publicHref}>View {organisation.name}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const roleTitle = preview.roleTitle ?? "Team member";
  const expires = istDayMonth(preview.expiresAt);

  if (preview.viewerState === "staff") {
    const copy = crewJoinCopy("staff");
    return (
      <div className="space-y-5">
        <OrganisationCard organisation={organisation} roleTitle={roleTitle} memberKind={preview.memberKind} />
        <div className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)] sm:p-5">
          <p className="type-card text-foreground">{copy.title}</p>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            {copy.body}
            {expires ? ` It works until ${expires}.` : ""}
          </p>
          <div className="mt-4 grid gap-2 sm:flex">
            <CopyLinkButton path={path} className="h-11 sm:h-10" />
            <Button asChild variant="outline" className="h-11 sm:h-10">
              <Link href={`/companies/${organisation.slug}/team`}>Back to Team</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (preview.viewerState === "member") {
    const copy = crewJoinCopy("already_member", { organisationName: organisation.name, canConfirm });
    return (
      <div className="space-y-5">
        <OrganisationCard organisation={organisation} roleTitle={null} memberKind={null} />
        <div role="status" className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-xs)] sm:p-5">
          <p className="type-card text-foreground">{copy.title}</p>
          <p className="mt-1 text-sm leading-6 text-text-secondary">{copy.body} Opening this link did not use it up.</p>
          <div className="mt-4 grid gap-2 sm:flex">
            <Button asChild className="h-11 sm:h-10">
              <Link href={publicHref}>View {organisation.name}</Link>
            </Button>
            <Button asChild variant="outline" className="h-11 sm:h-10">
              <Link href="/settings#organisation">Where you work</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (preview.viewerState === "signed_out" || !viewer) {
    return (
      <div className="space-y-5">
        <OrganisationCard organisation={organisation} roleTitle={roleTitle} memberKind={preview.memberKind}>
          <Promises organisation={organisation} roleTitle={roleTitle} />
          <div className="mt-6 space-y-3">
            <Button asChild className={ACTION}>
              <Link href={`/auth/sign-in?next=${encodeURIComponent(path)}`}>
                <LogIn aria-hidden />
                Continue with WhatsApp
              </Link>
            </Button>
            <p className="text-center text-xs leading-5 text-muted-foreground">
              New to IDENTITI? Signing in creates your free passport.
              {expires ? ` This invite works until ${expires}.` : ""}{" "}
              <Link href="/trust" className="font-medium text-brand underline-offset-4 hover:underline">
                How labels work
              </Link>
            </p>
          </div>
        </OrganisationCard>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <OrganisationCard organisation={organisation} roleTitle={roleTitle} memberKind={preview.memberKind}>
        <Promises organisation={organisation} roleTitle={roleTitle} />
        {preview.viewerState === "pending" ? (
          <p className="mt-4 rounded-lg border border-brand/15 bg-secondary px-3 py-2.5 text-sm leading-6 text-brand">
            You already have an invitation from {organisation.name}. Joining accepts it and keeps the access it gives you.
          </p>
        ) : null}
        <JoinInviteForm
          token={token}
          organisation={{ name: organisation.name, possessive: possessive(organisation.name), href: publicHref, canConfirm }}
          viewer={viewer}
          years={years}
        />
      </OrganisationCard>
    </div>
  );
}
