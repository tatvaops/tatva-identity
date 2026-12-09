"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ArrowLeft, Search, SendHorizontal } from "lucide-react";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/states/empty-state";
import { sendMessage } from "@/lib/actions/network";
import { markMessagesRead, startOrGetPersonConversation } from "@/lib/actions/messaging";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { ConversationSummary, MessageRow, PublicProfile } from "@/lib/types/identity";

const KIND_COPY: Record<string, { label: string; body: string }> = {
  person: {
    label: "Person",
    body: "This thread is attached to a professional identity.",
  },
  organisation: {
    label: "Organisation",
    body: "This thread is attached to a business identity.",
  },
  job: {
    label: "Job",
    body: "This conversation is about a longer-term role. Application state lives on the job page.",
  },
  gig: {
    label: "Gig",
    body: "This conversation is about immediate work. Shift details live on the gig page.",
  },
  enquiry: {
    label: "Vendor request",
    body: "This is a contact or vendor request on IDENTITI. A Vertex quote is a separate path and is not connected here.",
  },
  quote: {
    label: "Quote",
    body: "Quote fulfilment lives in Vertex. This thread is only the IDENTITI conversation around it.",
  },
};

/** Media query matching the single-pane (phone / small tablet) layout. */
const SINGLE_PANE = "(max-width: 1023.98px)";

function relativeTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatDistanceToNow(date, { addSuffix: true });
}

export function MessagesView({
  conversations,
  activeId,
  messages,
  selfId,
  people = [],
  peopleQuery = "",
  startError = null,
}: Readonly<{
  conversations: ConversationSummary[];
  activeId: string | null;
  messages: MessageRow[];
  selfId: string;
  people?: PublicProfile[];
  peopleQuery?: string;
  startError?: string | null;
}>) {
  const router = useRouter();
  const search = useSearchParams();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(startError);
  const [pending, start] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);
  const active = activeId ? conversations.find((c) => c.id === activeId) ?? null : null;
  const currentId = active?.id ?? null;
  // On phones the list and the thread are separate screens: the thread opens only when
  // a conversation was explicitly chosen (?c=…). Desktop always shows both panes.
  const threadRequested = Boolean(search.get("c")) && currentId !== null;

  useEffect(() => {
    if (!currentId) return;
    // Do not mark the default thread as read when a phone is only showing the list.
    if (!threadRequested && window.matchMedia(SINGLE_PANE).matches) return;
    void markMessagesRead(currentId);
  }, [currentId, threadRequested]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [currentId, messages.length]);

  const kind = KIND_COPY[active?.kind ?? ""] ?? {
    label: active?.kind ? active.kind.replaceAll("_", " ") : "Conversation",
    body: "Context for this thread appears here when it is linked to a person, organisation, job, gig or project.",
  };
  const unreadTotal = conversations.reduce((sum, c) => sum + (c.unreadCount > 0 ? 1 : 0), 0);

  const picker = (
    <CardPicker people={people} peopleQuery={peopleQuery} pending={pending} start={start} setError={setError} />
  );

  return (
    <div>
      <div className={cn("mb-3.5 flex flex-wrap items-end justify-between gap-2 sm:mb-4", threadRequested && "max-lg:sr-only")}>
        <div>
          <p className="type-micro text-brand">IDENTITI</p>
          <h1 className="type-display type-page mt-1 text-[1.65rem] sm:mt-1.5 sm:text-[2.05rem]">Messages</h1>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary">
            {conversations.length === 0
              ? "Conversations with people and organisations on the network."
              : unreadTotal > 0
                ? `${unreadTotal} ${unreadTotal === 1 ? "conversation has" : "conversations have"} unread messages.`
                : "You are all caught up."}
          </p>
        </div>
      </div>

      {error && !currentId ? (
        <p className="mb-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {conversations.length === 0 ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-white p-3 sm:p-4">{picker}</div>
          <EmptyState
            title="No conversations yet"
            body="Search above, or tap Message on a profile, job, or gig. Threads appear here once you start them."
          />
        </div>
      ) : (
        <div
          className={cn(
            "-mx-3 grid overflow-hidden border-y border-border bg-white md:mx-0 md:rounded-lg md:border-x lg:grid-cols-[minmax(280px,340px)_minmax(0,1fr)]",
            threadRequested
              ? "h-[calc(100dvh-10.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-[22rem] md:h-[calc(100dvh-11.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]"
              : "max-lg:h-auto",
            "lg:h-[calc(100dvh-11rem)] lg:min-h-[32rem]",
          )}
        >
          <aside
            className={cn("min-h-0 flex-col border-border lg:flex lg:border-r", threadRequested ? "hidden" : "flex")}
            aria-label="Conversations"
          >
            <div className="border-b border-border p-3">{picker}</div>
            <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain">
              {conversations.map((c) => {
                const isActive = c.id === currentId;
                const unread = c.unreadCount > 0;
                return (
                  <li key={c.id}>
                    <Link
                      href={`/messages?c=${c.id}`}
                      aria-current={isActive ? "true" : undefined}
                      className={cn(
                        "relative flex w-full gap-2.5 px-3 py-3 text-left hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-3 sm:px-4 sm:py-3.5",
                        isActive && "lg:bg-secondary/60 lg:before:absolute lg:before:inset-y-0 lg:before:left-0 lg:before:w-0.5 lg:before:bg-brand",
                      )}
                    >
                      <InitialsAvatar
                        initials={initialsFromName(c.title ?? "C")}
                        hue={hueFromId(c.id)}
                        size={40}
                        src={c.peerAvatar}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={cn("truncate text-sm", unread ? "font-semibold text-foreground" : "font-medium text-foreground")}>
                            {c.title ?? "Conversation"}
                          </span>
                          <span className={cn("shrink-0 text-[11px]", unread ? "font-semibold text-brand" : "text-muted-foreground")}>
                            {relativeTime(c.updatedAt)}
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className={cn("truncate text-[13px]", unread ? "text-foreground" : "text-muted-foreground")}>
                            <span className="text-muted-foreground">{KIND_COPY[c.kind]?.label ?? c.kind.replaceAll("_", " ")} · </span>
                            {c.preview ?? "No messages yet"}
                          </span>
                          {unread ? (
                            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                              {c.unreadCount}
                              <span className="sr-only"> unread</span>
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </aside>

          <section
            className={cn("min-h-0 min-w-0 flex-col", threadRequested ? "flex" : "hidden lg:flex")}
            aria-label={active?.title ? `Conversation with ${active.title}` : "Conversation"}
          >
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-2 py-2 sm:px-4 sm:py-3">
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-11 shrink-0 lg:hidden"
                  onClick={() => router.push("/messages")}
                  aria-label="Back to conversations"
                >
                  <ArrowLeft aria-hidden />
                </Button>
                <InitialsAvatar
                  initials={initialsFromName(active?.title ?? "C")}
                  hue={hueFromId(currentId ?? "x")}
                  size={36}
                  src={active?.peerAvatar}
                />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-foreground">{active?.title ?? "Conversation"}</h2>
                  <p className="type-micro truncate">{kind.label}</p>
                </div>
              </div>
              {active?.peerHref ? (
                <Button size="sm" variant="outline" className="h-11 shrink-0 sm:h-8" asChild>
                  <a href={active.peerHref}>Profile</a>
                </Button>
              ) : null}
            </header>
            <p className="shrink-0 border-b border-border bg-surface-muted px-4 py-2 text-xs leading-5 text-muted-foreground">
              {kind.body}
            </p>
            <div
              ref={scroller}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background/60 px-3 py-4 sm:px-5"
              role="log"
              aria-live="polite"
              aria-label="Messages"
            >
              {messages.length === 0 ? (
                <div className="mx-auto mt-6 max-w-xs text-center">
                  <p className="text-sm font-medium text-foreground">No messages in this thread yet</p>
                  <p className="mt-1 text-sm text-muted-foreground">Write the first note below.</p>
                </div>
              ) : (
                <ol className="space-y-2.5">
                  {messages.map((m) => {
                    const mine = m.senderId === selfId;
                    return (
                      <li key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                        <div
                          className={cn(
                            "max-w-[85%] rounded-lg px-3.5 py-2 text-[15px] leading-6 sm:max-w-[70%]",
                            mine
                              ? "rounded-br-sm bg-foreground text-primary-foreground"
                              : "rounded-bl-sm border border-border bg-white text-foreground",
                          )}
                        >
                          <span className="sr-only">{mine ? "You: " : `${active?.title ?? "They"}: `}</span>
                          <p className="whitespace-pre-line break-words">{m.body}</p>
                          <p className={cn("mt-0.5 text-right text-[11px]", mine ? "text-white/70" : "text-muted-foreground")}>
                            {relativeTime(m.createdAt)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
            {currentId && (
              <form
                className="flex shrink-0 items-center gap-2 border-t border-border bg-white p-2.5 sm:p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  start(async () => {
                    const result = await sendMessage(currentId, text);
                    if (!result.ok) setError(result.error);
                    else {
                      setText("");
                      setError(null);
                      router.refresh();
                    }
                  });
                }}
              >
                <label className="sr-only" htmlFor="message-body">
                  Message
                </label>
                <Input
                  id="message-body"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write a message"
                  autoComplete="off"
                  enterKeyHint="send"
                  disabled={pending}
                  className="h-11 rounded-md bg-surface-muted px-3.5 text-[15px] focus-visible:bg-white sm:text-sm"
                />
                <Button
                  type="submit"
                  size="icon"
                  className="size-11 shrink-0 rounded-md"
                  disabled={pending || !text.trim()}
                  aria-busy={pending}
                  aria-label={pending ? "Sending" : "Send message"}
                >
                  <SendHorizontal aria-hidden />
                </Button>
              </form>
            )}
            {error && currentId ? (
              <p className="shrink-0 px-4 pb-2 text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}

function CardPicker({
  people,
  peopleQuery,
  pending,
  start,
  setError,
}: Readonly<{
  people: PublicProfile[];
  peopleQuery: string;
  pending: boolean;
  start: ReturnType<typeof useTransition>[1];
  setError: (value: string | null) => void;
}>) {
  const router = useRouter();
  return (
    <div>
      <form className="flex gap-2" action="/messages" method="get" role="search" aria-label="Find someone to message">
        <label className="sr-only" htmlFor="people-search">
          Find a professional
        </label>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="people-search"
            name="q"
            type="search"
            defaultValue={peopleQuery}
            placeholder="Search people to message"
            className="h-11 pl-9 sm:h-10"
          />
        </div>
        <Button type="submit" variant="outline" className="h-11 shrink-0 sm:h-10">
          Search
        </Button>
      </form>
      {people.length > 0 ? (
        <ul className="mt-3 space-y-1">
          {people.map((person) => (
            <li key={person.id} className="flex items-center justify-between gap-3 rounded-md px-1 py-1">
              <span className="flex min-w-0 items-center gap-2.5">
                <InitialsAvatar initials={initialsFromName(person.fullName)} hue={hueFromId(person.id)} size={32} src={person.avatarPath} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{person.fullName}</span>
                  {person.headline ? <span className="block truncate text-xs text-muted-foreground">{person.headline}</span> : null}
                </span>
              </span>
              <Button
                type="button"
                size="sm"
                className="h-11 shrink-0 sm:h-8"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const result = await startOrGetPersonConversation(person.id);
                    if (!result.ok) setError(result.error);
                    else if (result.id) router.push(`/messages?c=${result.id}`);
                  })
                }
              >
                Message
              </Button>
            </li>
          ))}
        </ul>
      ) : peopleQuery ? (
        <p className="mt-2 text-sm text-muted-foreground">No public profiles match that search.</p>
      ) : null}
    </div>
  );
}
