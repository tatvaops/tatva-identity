"use client";

/**
 * Feature: messaging-thread-timeline
 * Day separators, grouped consecutive bubbles, a "new messages" divider for
 * messages that were unread when the thread opened, exact timestamps on hover,
 * and safe clickable links. Only real message rows are shown: no typing or
 * read-receipt indicators are invented.
 */
import { useMemo } from "react";
import {
  buildTimeline,
  clockTime,
  exactTimestamp,
  linkifyParts,
  type UnreadBoundary,
} from "@/lib/domain/messaging-ui-timeline";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { enquiryDisplayBody } from "@/lib/domain/enquiry";
import type { MessageRow } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

export function MessageTimeline({
  messages,
  selfId,
  peerName,
  unread,
  kind,
}: Readonly<{
  messages: MessageRow[];
  selfId: string;
  peerName?: string | null;
  /**
   * Unread boundary captured when the thread opened. Opening a thread marks it
   * read, so the divider must not be derived from the refreshed rows. Omit to
   * derive it from the rows as given.
   */
  unread?: UnreadBoundary | null;
  /** The conversation's kind: an enquiry thread leaves off the contact form's stored label (enquiryDisplayBody). */
  kind?: string | null;
}>) {
  const hydrated = useHydrated();
  const items = useMemo(
    () => buildTimeline(messages, selfId, { showDays: hydrated, unread }),
    [messages, selfId, hydrated, unread],
  );
  const them = peerName ?? "They";

  return (
    <ol className="pb-1 pt-4">
      {items.map((item) => {
        if (item.type === "day") return <DayPill key={item.key} label={item.label} />;
        if (item.type === "unread") return <UnreadDivider key={item.key} count={item.count} />;
        return (
          <Bubble
            key={item.key}
            message={item.message}
            mine={item.mine}
            firstInGroup={item.firstInGroup}
            lastInGroup={item.lastInGroup}
            sender={item.mine ? "You" : them}
            hydrated={hydrated}
            kind={kind}
          />
        );
      })}
    </ol>
  );
}

/**
 * The day pill sticks to the top while its day scrolls by. It sits on an opaque strip as wide
 * as the thread, and only the strip's lower edge fades (the ::after gradient, which covers the
 * gap above the next bubble), so a bubble passing underneath disappears cleanly instead of
 * showing through half-blurred. The strip's side margins match the scroller's padding
 * (px-3 / sm:px-5). The scroller has no top padding (browsers stop sticky items short of it);
 * the list's pt-4 stands in, and the first pill cancels it so the strip starts flush with the top.
 */
function DayPill({ label }: Readonly<{ label: string }>) {
  return (
    <li className="sticky top-0 z-10 -mx-3 flex justify-center bg-background px-3 pb-2 pt-3 first:-mt-4 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-3 after:bg-gradient-to-b after:from-background after:to-transparent sm:-mx-5 sm:px-5">
      <span className="rounded-full border border-border bg-white px-3 py-1 text-[11px] font-semibold tracking-[0.02em] text-text-secondary shadow-[var(--shadow-xs)]">
        <span className="sr-only">Messages from </span>
        {label}
      </span>
    </li>
  );
}

function UnreadDivider({ count }: Readonly<{ count: number }>) {
  return (
    <li data-unread-divider className="my-3 flex items-center gap-3">
      <span className="h-px flex-1 bg-brand/40" aria-hidden />
      <span className="text-xs font-semibold text-brand">
        {count} new {count === 1 ? "message" : "messages"}
      </span>
      <span className="h-px flex-1 bg-brand/40" aria-hidden />
    </li>
  );
}

/** Grouped bubbles share a straight edge on the sender's side; the last of a group carries the time. */
function bubbleCorners(mine: boolean, firstInGroup: boolean, lastInGroup: boolean) {
  if (mine) return cn(!firstInGroup && "rounded-tr-md", lastInGroup ? "rounded-br-sm" : "rounded-br-md");
  return cn(!firstInGroup && "rounded-tl-md", lastInGroup ? "rounded-bl-sm" : "rounded-bl-md");
}

function Bubble({
  message,
  mine,
  firstInGroup,
  lastInGroup,
  sender,
  hydrated,
  kind,
}: Readonly<{
  message: MessageRow;
  mine: boolean;
  firstInGroup: boolean;
  lastInGroup: boolean;
  sender: string;
  hydrated: boolean;
  kind?: string | null;
}>) {
  // Times depend on the viewer's zone: they appear once it is known, never from the server's.
  const exact = hydrated ? exactTimestamp(message.createdAt) : "";
  return (
    <li className={cn("flex", mine ? "justify-end" : "justify-start", firstInGroup ? "mt-3 first:mt-0" : "mt-0.5")}>
      <div
        title={exact || undefined}
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-6 shadow-[var(--shadow-xs)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300 sm:max-w-[70%]",
          mine ? "bg-brand text-primary-foreground" : "border border-border bg-white text-foreground",
          bubbleCorners(mine, firstInGroup, lastInGroup),
        )}
      >
        <span className="sr-only">
          {sender}
          {exact ? `, ${exact}` : ""}:{" "}
        </span>
        <p className="whitespace-pre-line break-words [overflow-wrap:anywhere]">
          <MessageBody body={message.body} mine={mine} kind={kind} />
        </p>
        {lastInGroup ? (
          <p className={cn("mt-0.5 text-right text-[11px] tabular-nums", mine ? "text-white/75" : "text-muted-foreground")} aria-hidden>
            <time dateTime={message.createdAt}>{hydrated ? clockTime(message.createdAt) : "\u00a0"}</time>
          </p>
        ) : null}
      </div>
    </li>
  );
}

function MessageBody({ body, mine, kind }: Readonly<{ body: string; mine: boolean; kind?: string | null }>) {
  const parts = useMemo(() => linkifyParts(enquiryDisplayBody(body, kind)), [body, kind]);
  return (
    <>
      {parts.map((part, index) =>
        part.type === "text" ? (
          <span key={index}>{part.value}</span>
        ) : (
          <a
            key={index}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className={cn(
              "rounded-sm font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              mine ? "text-white decoration-white/60 hover:decoration-white" : "text-brand decoration-brand/40 hover:decoration-brand",
            )}
          >
            {part.value}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ),
      )}
    </>
  );
}
