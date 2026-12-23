"use client";

/**
 * The open conversation's header, plus (switch messaging-thread-context):
 * - who the other person is: their headline and one completed check, from their public profile;
 * - a ⋯ menu with View passport, Report… and Block… (both ask first) or Unblock;
 * - a pinned card naming the job, gig or organisation the thread is about, with the
 *   application stage on job and gig threads;
 * - the notice that stands in for the composer once the viewer has blocked the person.
 * Nothing here is invented: every line comes from a row the viewer can read, or is left out.
 */
import { useId, useRef, useState, useTransition, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, Ban, Briefcase, Flag, HardHat, UserRound } from "lucide-react";
import { toast } from "sonner";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Textarea } from "@/components/ui/textarea";
import { OverflowMenu, type OverflowMenuAction } from "@/features/feed/overflow-menu";
import { reportEntity, toggleBlock } from "@/lib/actions/network";
import {
  threadContextAction,
  threadKindLabel,
  type PeerTrustLine,
  type ThreadApplication,
  type ThreadContext,
} from "@/lib/domain/messaging-ui-inbox";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { normaliseReportReason, REPORT_REASON_MAX, REPORT_REASON_MIN } from "@/lib/domain/reports";
import { cn } from "@/lib/utils";

/** "Asha" from "Asha Rao", for menu labels; the full name when it is one word. */
function shortName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

/** Organisation threads with no person on the other side show the organisation's tile. */
function isOrganisationFace(kind: string, peerId: string | null) {
  return !peerId && (kind === "organisation" || kind === "enquiry");
}

export function ThreadAvatar({
  title,
  kind,
  fallbackId,
  peerId,
  peerAvatar,
  context,
  size = 40,
  square = false,
}: Readonly<{
  title: string;
  kind: string;
  /** Tints the initials when there is no person: the conversation id. */
  fallbackId: string;
  peerId: string | null;
  peerAvatar: string | null;
  context?: ThreadContext | null;
  size?: number;
  /** A business face for a buyer, even though a person sits behind it: the logo in a square tile. */
  square?: boolean;
}>) {
  if (square) {
    return <InitialsAvatar initials={orgInitials(title)} hue={0} size={size} src={peerAvatar ?? context?.logoPath} shape="square" />;
  }
  if (isOrganisationFace(kind, peerId)) {
    return <InitialsAvatar initials={orgInitials(context?.title ?? title)} hue={0} size={size} src={context?.logoPath} shape="square" />;
  }
  return <InitialsAvatar initials={initialsFromName(title)} hue={hueFromId(peerId ?? fallbackId)} size={size} src={peerAvatar} />;
}

/**
 * The line under the name: headline and one completed check, else the thread kind (never
 * "Person", and not when the context card under the header already names it).
 */
function SubLine({ kind, trust, showKind }: Readonly<{ kind: string; trust: PeerTrustLine | null; showKind: boolean }>) {
  if (trust) {
    return (
      <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[12.5px] leading-4 text-muted-foreground">
        {trust.role ? <span className="truncate">{trust.role}</span> : null}
        {trust.role && trust.verified ? (
          <span aria-hidden className="shrink-0">
            ·
          </span>
        ) : null}
        {trust.verified ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-verify">
            <BadgeCheck className="size-3.5" aria-hidden />
            {trust.verified}
          </span>
        ) : null}
      </p>
    );
  }
  if (!showKind || kind === "person") return null;
  return <p className="mt-0.5 truncate text-[12.5px] leading-4 text-muted-foreground">{threadKindLabel(kind)}</p>;
}

export function ThreadHeader({
  conversationId,
  title,
  kind,
  peerId,
  peerAvatar,
  peerHref,
  context,
  trust,
  blocked,
  rich,
  onBack,
  headingRef,
  className,
  person = null,
  square = false,
  contextCard = true,
}: Readonly<{
  conversationId: string;
  title: string;
  kind: string;
  peerId: string | null;
  peerAvatar: string | null;
  peerHref: string | null;
  /**
   * The person Block, Report and View passport act on when the heading shows a business
   * (a buyer's view of an enquiry thread). Null: the heading is the person.
   */
  person?: Readonly<{ name: string; href: string | null }> | null;
  /** Draw the heading's avatar as a business tile (see ThreadAvatar). */
  square?: boolean;
  context: ThreadContext | null;
  /** The context card is drawn under the header and names the kind, so the line under the name leaves it out. */
  contextCard?: boolean;
  /** Headline and completed check (switch messaging-thread-context), when the profile is readable. */
  trust: PeerTrustLine | null;
  blocked: boolean;
  /** Switch messaging-thread-context: the name links to the passport and actions sit in a ⋯ menu. */
  rich: boolean;
  onBack: () => void;
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
}>) {
  const identity = (
    <>
      <ThreadAvatar
        title={title}
        kind={kind}
        fallbackId={conversationId}
        peerId={peerId}
        peerAvatar={peerAvatar}
        context={context}
        square={square}
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="truncate text-[15px] font-semibold leading-5 tracking-[-0.01em] text-foreground outline-none"
          >
            {title}
          </h2>
          <DemoBadge id={peerId} />
        </div>
        <SubLine kind={kind} trust={rich ? trust : null} showKind={!(rich && context && contextCard)} />
      </div>
    </>
  );

  let trailing: ReactNode = null;
  if (rich && peerId) {
    trailing = (
      <ThreadMenu
        peerId={peerId}
        peerName={person?.name ?? title}
        peerHref={person ? person.href : peerHref}
        blocked={blocked}
      />
    );
  } else if (!rich && peerHref) {
    trailing = (
      <Button size="touch" variant="outline" className="mr-1.5 shrink-0 sm:mr-0 sm:h-8 sm:px-3 sm:text-[13px]" asChild>
        <Link href={peerHref}>Profile</Link>
      </Button>
    );
  }

  return (
    <header
      className={cn(
        "flex min-h-14 shrink-0 items-center gap-1 border-b border-border bg-white px-1.5 py-1.5 sm:gap-2 sm:px-3 sm:py-2",
        className,
      )}
    >
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="size-11 shrink-0 rounded-full text-foreground lg:hidden [&_svg]:size-5"
        onClick={onBack}
        aria-label="Back to conversations"
      >
        <ArrowLeft aria-hidden />
      </Button>
      {rich && peerHref ? (
        <Link
          href={peerHref}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 outline-none transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:gap-3 lg:pl-0"
          aria-label={`${title}: view passport`}
        >
          {identity}
        </Link>
      ) : (
        <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 py-1 pl-1 pr-2 sm:gap-3 lg:pl-0">{identity}</div>
      )}
      {trailing}
    </header>
  );
}

type OpenDialog = "report" | "block" | null;

/** View passport, Report… and Block… (or Unblock) for the person on the other side. */
function ThreadMenu({
  peerId,
  peerName,
  peerHref,
  blocked,
}: Readonly<{ peerId: string; peerName: string; peerHref: string | null; blocked: boolean }>) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reasonId = useId();
  const hintId = useId();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const first = shortName(peerName);

  const open = (next: Exclude<OpenDialog, null>) => {
    setError(null);
    setDialog(next);
  };

  // The dialogs have no trigger of their own, so focus goes back to the ⋯ button when one closes.
  const close = () => {
    setDialog(null);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const confirmBlock = () => {
    setError(null);
    start(async () => {
      const result = await toggleBlock(peerId, false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDialog(null);
      toast.success(`${peerName} is blocked`);
      router.refresh();
    });
  };

  const unblock = () => {
    start(async () => {
      const result = await toggleBlock(peerId, true);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${peerName} is unblocked`);
      router.refresh();
    });
  };

  const reasonLength = normaliseReportReason(reason).length;
  const sendReport = () => {
    setError(null);
    start(async () => {
      const result = await reportEntity("profile", peerId, reason);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDialog(null);
      setReason("");
      toast.success("Report sent to the Tatva team");
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    });
  };

  const actions: OverflowMenuAction[] = [];
  if (peerHref) {
    actions.push({ key: "passport", label: "View passport", icon: UserRound, onSelect: () => router.push(peerHref) });
  }
  actions.push({ key: "report", label: `Report ${first}…`, icon: Flag, disabled: pending, onSelect: () => open("report") });
  if (blocked) {
    actions.push({ key: "unblock", label: `Unblock ${first}`, icon: Ban, disabled: pending, onSelect: unblock });
  } else {
    actions.push({
      key: "block",
      label: `Block ${first}…`,
      icon: Ban,
      destructive: true,
      disabled: pending,
      onSelect: () => open("block"),
    });
  }

  return (
    <>
      <OverflowMenu label={`More actions for the conversation with ${peerName}`} actions={actions} triggerRef={triggerRef} />
      <ConfirmDialog
        open={dialog === "block"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={`Block ${peerName}?`}
        body="They are not told. Any connection between you is removed and new conversations between you are refused. You can unblock them from this menu."
        confirmLabel="Block"
        destructive
        pending={pending}
        pendingLabel="Blocking…"
        error={error}
        onConfirm={confirmBlock}
      />
      <ConfirmDialog
        open={dialog === "report"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={`Report ${peerName}?`}
        body="Reports go to the Tatva team with a link to their passport. Do not include private documents or unverified accusations."
        confirmLabel="Send report"
        pending={pending}
        pendingLabel="Sending…"
        error={error}
        confirmDisabled={reasonLength < REPORT_REASON_MIN || reasonLength > REPORT_REASON_MAX}
        onConfirm={sendReport}
      >
        <div>
          <label htmlFor={reasonId} className="block text-sm font-medium text-foreground">
            What is wrong?
          </label>
          <Textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={REPORT_REASON_MAX}
            rows={3}
            aria-describedby={hintId}
            aria-invalid={Boolean(error) || undefined}
            placeholder="For example: spam, harassment, or pretending to be someone else"
            className="mt-1.5 min-h-24 text-[15px]"
          />
          <p id={hintId} className="mt-1 text-xs leading-5 text-muted-foreground">
            At least {REPORT_REASON_MIN} characters. {Math.max(0, REPORT_REASON_MAX - reason.length)} left.
          </p>
        </div>
      </ConfirmDialog>
    </>
  );
}

function ContextMark({ context }: Readonly<{ context: ThreadContext }>) {
  const listing = context.kind === "job" || context.kind === "gig";
  if (!listing || context.organisationName || context.logoPath) {
    return (
      <InitialsAvatar
        initials={orgInitials(context.organisationName ?? context.title)}
        hue={0}
        size={36}
        src={context.logoPath}
        shape="square"
      />
    );
  }
  const Icon = context.kind === "gig" ? HardHat : Briefcase;
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-white text-brand" aria-hidden>
      <Icon className="size-4" />
    </span>
  );
}

/**
 * What a job, gig or vendor thread is about, pinned under the header: the listing or
 * organisation, whether the listing still takes applications, the application stage (worded
 * for whoever reads it) and one link.
 */
export function ThreadContextCard({
  context,
  application,
}: Readonly<{ context: ThreadContext; application: ThreadApplication | null }>) {
  const action = threadContextAction(context, application);
  const meta = [context.label, context.organisationName].filter(Boolean).join(" · ");
  let state: ReactNode = null;
  if (context.listing === "closed") state = <Badge variant="neutral" className="shrink-0">Closed</Badge>;
  else if (context.listing === "filled") state = <Badge variant="neutral" className="shrink-0">Seats filled</Badge>;
  const whose = application?.viewer === "applicant" ? "Your application" : "Their application";
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border bg-secondary/45 px-3 py-2 sm:px-4">
      <ContextMark context={context} />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[13.5px] font-semibold leading-5 text-foreground">{context.title}</span>
          <DemoBadge id={context.recordId} />
        </p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] leading-5 text-muted-foreground">
          <span className="truncate">{meta}</span>
          {state}
          {application ? (
            <Badge variant={application.tone} className="shrink-0" title={`${whose}: ${application.label}`}>
              <span className="sr-only">{whose}: </span>
              {application.label}
            </Badge>
          ) : null}
        </p>
      </div>
      {action ? (
        <Button variant="outline" size="touch" className="shrink-0 px-3.5 sm:h-8 sm:px-3 sm:text-[13px]" asChild>
          <Link href={action.href}>{action.label}</Link>
        </Button>
      ) : null}
    </div>
  );
}

/** Stands in for the composer once the viewer has blocked the other person. */
export function BlockedNotice({
  peerId,
  peerName,
  className,
}: Readonly<{ peerId: string; peerName: string; className?: string }>) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className={cn("shrink-0 border-t border-border bg-surface-muted px-3 py-2.5 sm:px-4", className)}>
      <div className="flex items-center gap-3">
        <Ban className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p className="min-w-0 flex-1 text-[13px] leading-5 text-text-secondary">
          You blocked <span className="font-medium text-foreground">{peerName}</span>. Unblock them to send messages.
        </p>
        <Button
          type="button"
          variant="outline"
          size="touch"
          className="shrink-0"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={() =>
            start(async () => {
              setError(null);
              const result = await toggleBlock(peerId, true);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              toast.success(`${peerName} is unblocked`);
              router.refresh();
            })
          }
        >
          {pending ? "Unblocking…" : "Unblock"}
        </Button>
      </div>
      {error ? (
        <p className="mt-1.5 text-[13px] leading-5 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
