import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleCheck, Clock, Link2Off, LogIn, PencilLine, ShieldOff, UserCheck, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { PhotoFrame } from "@/components/identity/media-photo";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { StatusPage } from "@/components/ui/status-page";
import { ConfirmAnswerForm } from "@/features/confirmations/confirm-answer-form";
import { getAuthContext } from "@/lib/data/query";
import {
  listConfirmerOrganisations,
  openConfirmation,
  workConfirmationsLive,
  type ConfirmRequester,
  type OpenedConfirmation,
} from "@/lib/data/work-confirmations";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import {
  CONFIRMATION_LINK_DAYS,
  confirmationPath,
  experienceMeta,
  isConfirmationToken,
  itemQuestion,
  kindWord,
  photoLabel,
  RELATIONSHIP_LINE,
  type ConfirmationItem,
} from "@/lib/domain/work-confirmation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirm work",
  robots: NOINDEX_ROBOTS,
};

type PageProps = { params: Promise<{ token: string }> };

type Opened = Exclude<OpenedConfirmation, { state: "not_found" | "unavailable" | "error" }>;

const ACTION = "h-11 px-5 sm:h-10";

function RequesterCard({ requester, eyebrow }: { requester: ConfirmRequester; eyebrow?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-3 text-left shadow-[var(--shadow-card)] sm:p-4">
      <InitialsAvatar
        initials={initialsFromName(requester.name)}
        hue={hueFromId(requester.id)}
        size={48}
        src={requester.avatarPath}
      />
      <div className="min-w-0 flex-1">
        {eyebrow ? <p className="text-xs font-medium text-muted-foreground">{eyebrow}</p> : null}
        <p className="type-card break-words text-foreground">{requester.name}</p>
        {requester.headline ? <p className="line-clamp-2 text-xs leading-5 text-text-secondary">{requester.headline}</p> : null}
      </div>
      <Button asChild variant="outline" size="sm" className="h-11 shrink-0 px-3 sm:h-8">
        <Link href={requester.href}>
          <UserRound aria-hidden />
          <span>
            Passport<span className="sr-only"> of {requester.name}</span>
          </span>
        </Link>
      </Button>
    </div>
  );
}

function ItemCard({ item }: { item: ConfirmationItem }) {
  if (item.kind === "experience") {
    const meta = experienceMeta(item.experience);
    return (
      <div className="rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
        <p className="type-micro text-muted-foreground">Role, as they wrote it</p>
        <p className="type-card mt-1.5 break-words text-foreground">{item.experience.title}</p>
        {item.experience.organisationName ? (
          <p className="mt-0.5 text-sm break-words text-text-secondary">{item.experience.organisationName}</p>
        ) : null}
        {meta ? <p className="mt-1 text-xs leading-5 text-muted-foreground">{meta}</p> : null}
      </div>
    );
  }
  const { photo } = item;
  const details = [photo.workCategory && photo.caption ? photo.workCategory : null, photo.location].filter(Boolean).join(" · ");
  return (
    <figure className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)]">
      <PhotoFrame src={photo.imageUrl} alt={photoLabel(photo)} className="aspect-[4/3] w-full" />
      <figcaption className="p-4 sm:p-5">
        <p className="type-micro text-muted-foreground">Work photo, as they posted it</p>
        <p className="mt-1.5 text-sm font-semibold break-words text-foreground">{photoLabel(photo)}</p>
        {details ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{details}</p> : null}
      </figcaption>
    </figure>
  );
}

function Home({ label = "Go to IDENTITI", href = "/" }: { label?: string; href?: string }) {
  return (
    <Button asChild variant="outline" className={ACTION}>
      <Link href={href}>{label}</Link>
    </Button>
  );
}

function SignedOut({ opened, path }: { opened: Opened; path: string }) {
  const first = opened.requester.firstName;
  return (
    <StatusPage
      icon={UserCheck}
      eyebrow="Work confirmation"
      title={`${first} asked you to confirm their work`}
      description={
        <>
          Sign in to see the {kindWord(opened.kind)} {first} is asking about, then confirm or decline it. It takes a minute. New to
          IDENTITI? Your first sign-in creates your profile.
        </>
      }
      actions={
        <Button asChild className={ACTION}>
          <Link href={`/auth/sign-in?next=${encodeURIComponent(path)}`}>
            <LogIn aria-hidden />
            Sign in to answer
          </Link>
        </Button>
      }
      footer={`Only the person ${first} sent this link to should answer. It works until ${opened.expiresDay}.`}
    >
      <RequesterCard requester={opened.requester} />
    </StatusPage>
  );
}

async function OpenLink({ opened, token, viewerId, viewerName, path }: {
  opened: Opened;
  token: string;
  viewerId: string;
  viewerName: string | null;
  path: string;
}) {
  const first = opened.requester.firstName;
  if (!viewerName) {
    return (
      <StatusPage
        icon={PencilLine}
        title="Add your name first"
        description={`Your answer shows with your name, so ${first} and others know who confirmed. It takes a moment.`}
        actions={
          <Button asChild className={ACTION}>
            <Link href={`/onboarding?next=${encodeURIComponent(path)}`}>Add your name</Link>
          </Button>
        }
      />
    );
  }
  if (!opened.item) return <Unavailable />;
  const organisations = await listConfirmerOrganisations(viewerId);
  return (
    <div className="space-y-5 sm:space-y-6">
      <RequesterCard requester={opened.requester} eyebrow={`Asked you on ${opened.createdDay}`} />
      <div>
        <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">Can you confirm this?</p>
        <h1 className="type-display mt-2 text-[1.75rem] leading-tight break-words text-foreground sm:text-[2.25rem]">
          {itemQuestion(opened.item, opened.requester.name)}
        </h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          Answer only if you saw this work yourself. The link works until {opened.expiresDay}, and one answer closes it.
        </p>
      </div>
      <ItemCard item={opened.item} />
      <ConfirmAnswerForm
        token={token}
        kind={opened.kind}
        requesterFirstName={first}
        viewerName={viewerName}
        organisations={organisations}
      />
    </div>
  );
}

function Yours({ opened }: { opened: Opened }) {
  const status: Record<string, string> = {
    pending: `Waiting for an answer until ${opened.expiresDay}.`,
    expired: "This link has expired. Make a new one from your passport.",
    confirmed: "This link has been answered: the work was confirmed.",
    declined: "This link has been answered: the person could not confirm it.",
    lapsed: "You edited this after making the link, so it no longer works.",
  };
  const section = opened.kind === "experience" ? "employment" : "evidence";
  return (
    <StatusPage
      icon={Link2Off}
      eyebrow="Your link"
      title="This is your own link"
      description={
        <>
          Send it to the person who saw the work. They sign in and answer here. {opened.linkStatus ? status[opened.linkStatus] : null}
        </>
      }
      actions={
        <Button asChild className={ACTION}>
          <Link href={`/passport?section=${section}`}>Back to your passport</Link>
        </Button>
      }
    >
      {opened.item ? <ItemCard item={opened.item} /> : null}
    </StatusPage>
  );
}

function AnsweredByYou({ opened }: { opened: Opened }) {
  const first = opened.requester.firstName;
  const answer = opened.answer;
  const confirmed = answer?.status === "confirmed";
  const detail = answer
    ? [answer.role, answer.relationship ? RELATIONSHIP_LINE[answer.relationship] : null, answer.answeredDay].filter(Boolean).join(" · ")
    : null;
  return (
    <StatusPage
      icon={CircleCheck}
      eyebrow="Answered"
      title={confirmed ? "You confirmed this" : "You answered this link"}
      description={
        confirmed
          ? `${first} decides whether your confirmation shows on their passport. You can withdraw it from your own passport at any time.`
          : `You said you could not confirm it. ${first} sees your answer; nothing shows on their passport.`
      }
      actions={
        <>
          <Button asChild className={ACTION}>
            <Link href={opened.requester.href}>View {first}&rsquo;s passport</Link>
          </Button>
          <Home label="Your passport" href="/passport?section=references" />
        </>
      }
      footer={detail ? `Your answer: ${detail}` : undefined}
    >
      {opened.item ? <ItemCard item={opened.item} /> : null}
    </StatusPage>
  );
}

function Unavailable() {
  return (
    <StatusPage
      icon={ShieldOff}
      title="This passport is not available"
      description="The person who sent this link cannot be shown right now, so the link cannot be answered."
      actions={<Home />}
    />
  );
}

function ClosedLink({ opened }: { opened: Opened }) {
  const first = opened.requester.firstName;
  const copy: Record<string, { icon: typeof Clock; title: string; body: ReactNode }> = {
    answered: {
      icon: CircleCheck,
      title: "This link has been answered",
      body: `Each link can be answered once. If you also saw this work, ask ${first} for a link of your own.`,
    },
    expired: {
      icon: Clock,
      title: "This link has expired",
      body: `Links work for ${CONFIRMATION_LINK_DAYS} days. Ask ${first} for a new one if you can still confirm the work.`,
    },
    lapsed: {
      icon: PencilLine,
      title: `${first} changed this after asking`,
      body: `So this link no longer works. Ask ${first} for a new link if you can confirm the work as it reads now.`,
    },
    blocked: {
      icon: ShieldOff,
      title: "You cannot answer this link",
      body: "This link is not available to you.",
    },
  };
  const state = copy[opened.state] ?? copy.blocked;
  return (
    <StatusPage
      icon={state.icon}
      title={state.title}
      description={state.body}
      actions={
        opened.state === "blocked" ? (
          <Home />
        ) : (
          <>
            <Button asChild className={ACTION}>
              <Link href={opened.requester.href}>View {first}&rsquo;s passport</Link>
            </Button>
            <Home />
          </>
        )
      }
    />
  );
}

/**
 * /confirm/[token]: one person answers one request. The token is hashed before
 * it reaches the database; signed-out visitors see who asked, never the item.
 */
export default async function ConfirmPage({ params }: PageProps) {
  if (!(await workConfirmationsLive())) notFound();
  const { token } = await params;
  if (!isConfirmationToken(token)) notFound();
  const path = confirmationPath(token);
  const [opened, ctx] = await Promise.all([openConfirmation(token), getAuthContext()]);

  if (opened.state === "not_found") notFound();
  if (opened.state === "unavailable") return <Unavailable />;
  if (opened.state === "error") {
    return (
      <StatusPage
        icon={Clock}
        tone="alert"
        title="This link could not be opened"
        description="Something went wrong on our side. Try again in a moment."
        actions={
          <Button asChild className={ACTION}>
            <Link href={path}>Try again</Link>
          </Button>
        }
      />
    );
  }

  switch (opened.state) {
    case "open":
      if (!opened.signedIn || !ctx.userId) return <SignedOut opened={opened} path={path} />;
      return (
        <OpenLink
          opened={opened}
          token={token}
          viewerId={ctx.userId}
          viewerName={ctx.profile && isNamedProfile(ctx.profile.fullName) ? ctx.profile.fullName.trim() : null}
          path={path}
        />
      );
    case "yours":
      return <Yours opened={opened} />;
    case "answered_by_you":
      return <AnsweredByYou opened={opened} />;
    default:
      return <ClosedLink opened={opened} />;
  }
}
