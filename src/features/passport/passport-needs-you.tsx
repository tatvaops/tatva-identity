"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { CalendarClock, FolderKanban, PenLine, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { InitialsAvatar } from "@/components/identity/visuals";
import { EditorLink } from "@/features/passport/passport-me-client";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { PassportEntryEditor } from "@/features/profile/profile-edit";
import { respondToProjectMention } from "@/lib/actions/organisation";
import { dismissRecommendationRequest } from "@/lib/actions/growth";
import type { NeedsYouItem } from "@/features/passport/passport-me-model";
import { passportEditHref } from "@/lib/domain/passport-links";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { postedAgo } from "@/lib/domain/posted-ago";
import { cn } from "@/lib/utils";

/**
 * "Needs you": the few things only this member can answer, in one tray under their identity.
 * Projects that named them (Accept / Decline), people who asked them for a recommendation
 * (Write / Dismiss) and credentials past or near their expiry date (Update dates). Three rows
 * show, then "Show N more". Renders nothing when nothing waits.
 */

export type { NeedsYouItem };

const PREVIEW = 3;

const ACTION = "h-11 flex-1 sm:h-9 sm:flex-none";

function keyOf(item: NeedsYouItem) {
  return `${item.kind}:${item.id}`;
}

export function PassportNeedsYou({
  items,
  requestsFailed = false,
}: Readonly<{
  items: NeedsYouItem[];
  /** Recommendation requests could not be read: a quiet line says so instead of an empty tray. */
  requestsFailed?: boolean;
}>) {
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const live = items.filter((item) => !done.has(keyOf(item)));
  if (items.length === 0 && !requestsFailed) return null;

  const finish = (item: NeedsYouItem) => setDone((previous) => new Set(previous).add(keyOf(item)));
  const shown = showAll ? live : live.slice(0, PREVIEW);
  const more = live.length - shown.length;

  return (
    <section
      aria-labelledby="needs-you-heading"
      className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-xs)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
    >
      <div className="flex items-center gap-2 px-3.5 pt-3 pb-2.5 sm:px-4">
        <h2 id="needs-you-heading" className="type-card">
          Needs you
        </h2>
        {live.length > 0 ? (
          <Badge variant="brand" className="tabular-nums">
            {live.length}
            <span className="sr-only"> {live.length === 1 ? "item" : "items"}</span>
          </Badge>
        ) : null}
      </div>
      {live.length > 0 ? (
        <ul className="divide-y divide-border border-t border-border">
          {shown.map((item) => (
            <li key={keyOf(item)}>
              {item.kind === "mention" ? <MentionRow item={item} onDone={() => finish(item)} /> : null}
              {item.kind === "request" ? <RequestRow item={item} onDone={() => finish(item)} /> : null}
              {item.kind === "renewal" ? <RenewalRow item={item} /> : null}
            </li>
          ))}
        </ul>
      ) : items.length > 0 ? (
        <p className="border-t border-border px-3.5 py-3 text-sm text-muted-foreground sm:px-4" role="status">
          All caught up.
        </p>
      ) : null}
      {more > 0 || (showAll && live.length > PREVIEW) ? (
        <div className="border-t border-border px-2 py-1 sm:px-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-11 px-2 text-brand sm:h-9"
            aria-expanded={showAll}
            onClick={() => setShowAll((value) => !value)}
          >
            {showAll ? "Show fewer" : `Show ${more} more`}
          </Button>
        </div>
      ) : null}
      {requestsFailed ? (
        <p className="border-t border-border px-3.5 py-2.5 text-xs leading-5 text-muted-foreground sm:px-4" role="status">
          Recommendation requests could not be loaded just now. Refresh to try again.
        </p>
      ) : null}
    </section>
  );
}

function Row({
  icon,
  title,
  meta,
  actions,
  error,
}: Readonly<{
  icon: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  actions: ReactNode;
  error?: string | null;
}>) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2.5 px-3.5 py-3 sm:flex-nowrap sm:items-center sm:px-4">
      <div className="flex min-w-0 flex-1 basis-60 items-start gap-3">
        {icon}
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-5 font-medium break-words text-foreground">{title}</p>
          {meta ? <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{meta}</p> : null}
          {error ? (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex w-full gap-2 sm:w-auto sm:shrink-0">{actions}</div>
    </div>
  );
}

function IconTile({ tone, children }: Readonly<{ tone: "brand" | "warning" | "danger"; children: ReactNode }>) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-[1.125rem]",
        tone === "brand" && "bg-secondary text-brand",
        tone === "warning" && "bg-[#fbf3e8] text-warning",
        tone === "danger" && "bg-[#fdecef] text-destructive",
      )}
    >
      {children}
    </span>
  );
}

function MentionRow({ item, onDone }: Readonly<{ item: Extract<NeedsYouItem, { kind: "mention" }>; onDone: () => void }>) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const organisation = item.organisation ?? "An organisation";

  function accept() {
    setError(null);
    start(async () => {
      try {
        const result = await respondToProjectMention({ contributorId: item.id, accept: true });
        if (!result.ok) {
          setError(result.error ?? "That did not save. Try again.");
          return;
        }
        toast.success("Project added to your passport", { description: item.project.name });
        onDone();
        router.refresh();
      } catch {
        setError("That did not save. Check your connection and try again.");
      }
    });
  }

  return (
    <Row
      icon={
        <IconTile tone="brand">
          <FolderKanban />
        </IconTile>
      }
      title={
        <>
          {organisation} named you on{" "}
          <Link href={item.project.href} className="text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
            {item.project.name}
          </Link>
        </>
      }
      meta={item.detail ?? "Accept to show it on your passport."}
      error={error}
      actions={
        <>
          <Button type="button" size="sm" className={ACTION} disabled={pending} onClick={accept}>
            {pending ? "Saving…" : "Accept"}
          </Button>
          <ConfirmAction
            title={`Remove your name from ${item.project.name}?`}
            body="Your name comes off this project and it will not show on your passport."
            confirmLabel="Remove my name"
            pendingLabel="Removing…"
            destructive
            successToast="Your name was removed from the project"
            refreshOnSuccess
            onConfirm={async () => {
              const result = await respondToProjectMention({ contributorId: item.id, accept: false });
              if (!result.ok) return result.error ?? "That did not save. Try again.";
              onDone();
              return null;
            }}
          >
            <Button type="button" size="sm" variant="outline" className={ACTION} disabled={pending}>
              Decline
            </Button>
          </ConfirmAction>
        </>
      }
    />
  );
}

function RequestRow({ item, onDone }: Readonly<{ item: Extract<NeedsYouItem, { kind: "request" }>; onDone: () => void }>) {
  const hydrated = useHydrated();
  const person = item.person;
  // How long ago depends on the viewer's clock, so it is only written once the page runs in the browser.
  // The app's own wording ("asked 12 hours ago", "asked just now"), never "about".
  const posted = hydrated ? postedAgo(item.createdAt) : null;
  const ago = posted ? `asked ${posted.toLowerCase()}` : null;
  const meta = [person.headline, ago].filter(Boolean).join(" · ");
  return (
    <Row
      icon={
        <Link
          href={person.href}
          className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label={`${person.name} profile`}
        >
          <InitialsAvatar initials={initialsFromName(person.name)} hue={hueFromId(person.id)} size={40} src={person.avatarPath} />
        </Link>
      }
      title={<>{person.name} asked you for a recommendation</>}
      meta={meta || "Write only about work you saw first-hand."}
      actions={
        <>
          <Button asChild size="sm" className={cn(ACTION, "gap-1.5")}>
            <Link href={`${person.href}#recommendations`}>
              <PenLine aria-hidden />
              Write
            </Link>
          </Button>
          <ConfirmAction
            title={`Dismiss ${person.name}'s request?`}
            body={`${person.name} is not told. You can't undo this.`}
            confirmLabel="Dismiss request"
            pendingLabel="Dismissing…"
            successToast="Request dismissed"
            refreshOnSuccess
            onConfirm={async () => {
              const result = await dismissRecommendationRequest(item.id);
              if (!result.ok) return result.error;
              onDone();
              return null;
            }}
          >
            <Button type="button" size="sm" variant="outline" className={ACTION} aria-label={`Dismiss request from ${person.name}`}>
              Dismiss
            </Button>
          </ConfirmAction>
        </>
      }
    />
  );
}

function RenewalRow({ item }: Readonly<{ item: Extract<NeedsYouItem, { kind: "renewal" }> }>) {
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(0);
  return (
    <Row
      icon={<IconTile tone={item.expired ? "danger" : "warning"}>{item.expired ? <TriangleAlert /> : <CalendarClock />}</IconTile>}
      title={
        <>
          {item.name} <span className={cn("font-normal", item.expired ? "text-destructive" : "text-warning")}>· {item.phrase}</span>
        </>
      }
      meta={item.issuer ?? undefined}
      actions={
        item.edit ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className={ACTION}
              aria-haspopup="dialog"
              onClick={() => {
                setOpening((count) => count + 1);
                setOpen(true);
              }}
            >
              Update dates
            </Button>
            {opening > 0 ? <PassportEntryEditor key={opening} entry={item.edit} open={open} onClose={() => setOpen(false)} /> : null}
          </>
        ) : (
          <Button asChild size="sm" variant="outline" className={ACTION}>
            <EditorLink href={passportEditHref("certification")}>Add the renewal</EditorLink>
          </Button>
        )
      }
    />
  );
}
