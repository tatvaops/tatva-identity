"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type MouseEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { ChevronDown, Inbox, MessageSquarePlus, Search, X } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { isOpenChatRoute } from "@/components/layout/shell-nav";
import { SkeletonPulse } from "@/components/states/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { EnquiryThreadCard } from "@/features/enquiries/enquiry-thread-card";
import { enquiryReach, enquiryStatusLabel, STATUS_BADGE } from "@/features/enquiries/enquiry-format";
import { markMessagesRead, startOrGetPersonConversation } from "@/lib/actions/messaging";
import type { EnquiryListRow } from "@/lib/data/enquiries";
import { buyerSidePeerName, undeliverableNotice } from "@/lib/domain/conversation-identity";
import { isDemoRecordId } from "@/lib/domain/demo";
import { ENQUIRIES_PATH, enquiryDisplayBody } from "@/lib/domain/enquiry";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import {
  draftPreview,
  filterConversations,
  inboxContextChip,
  inboxFacets,
  inboxPreviewPrefix,
  inboxTimeLabel,
  type InboxFilter,
  type ThreadContext,
  type ThreadDetail,
} from "@/lib/domain/messaging-ui-inbox";
import { unreadBoundary, type UnreadBoundary } from "@/lib/domain/messaging-ui-timeline";
import { InboxFilterBar, InboxNoMatches } from "@/features/messaging/inbox-filter";
import { MessageComposer } from "@/features/messaging/message-composer";
import { MessageTimeline } from "@/features/messaging/message-timeline";
import { BlockedNotice, ThreadAvatar, ThreadContextCard, ThreadHeader } from "@/features/messaging/thread-header";
import { useConversationDrafts } from "@/features/messaging/thread-drafts";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { SINGLE_PANE_QUERY, useImmersiveDocument, useVisualViewportFit } from "@/features/messaging/use-immersive-thread";
import { cn } from "@/lib/utils";
import type { ConversationSummary, MessageRow, PublicProfile } from "@/lib/types/identity";

/** Phones: an open conversation fills the screen, with the composer kept above the keyboard. */
const IMMERSIVE_FEATURE = "messaging-immersive-thread";
/** Who the other person is, what the thread is about, and the ⋯ menu. Off: the plain kind banner. */
const CONTEXT_FEATURE = "messaging-thread-context";

/**
 * Below lg an open thread is its own full screen above the site header and bottom bar, sized to
 * the part of the screen the keyboard leaves visible (see useVisualViewportFit). The notch and
 * home-indicator insets are padded here, on the layer, so they never fight the header's or the
 * composer's own padding; the bottom inset is dropped while the keyboard is up.
 */
const IMMERSIVE_LAYER =
  "max-lg:fixed max-lg:inset-x-0 max-lg:top-0 max-lg:z-50 max-lg:h-[var(--chat-vh,100dvh)] max-lg:translate-y-[var(--chat-top,0px)] max-lg:pt-[env(safe-area-inset-top)] max-lg:pl-[env(safe-area-inset-left)] max-lg:pr-[env(safe-area-inset-right)] max-lg:not-data-[keyboard=open]:pb-[env(safe-area-inset-bottom)]";

/** The banner under the thread header while messaging-thread-context is off. Person threads need none. */
const LEGACY_KIND_BODY: Record<string, string> = {
  organisation: "This thread is attached to a business identity.",
  job: "This conversation is about a longer-term role. Application state lives on the job page.",
  gig: "This conversation is about immediate work. Shift details live on the gig page.",
  enquiry: "This is an enquiry sent on IDENTITI. It is not a quote or a booking.",
  quote: "Quote fulfilment lives in Vertex. This thread is only the IDENTITI conversation around it.",
};

function relativeTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : formatDistanceToNow(date, { addSuffix: true });
}

function isPlainLeftClick(event: MouseEvent) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function isSinglePane() {
  return window.matchMedia(SINGLE_PANE_QUERY).matches;
}

export function MessagesView({
  conversations,
  activeId,
  messages,
  selfId,
  people = [],
  peopleQuery = "",
  startError = null,
  contexts = null,
  detail = null,
  messagesFailed = false,
  peopleFailed = false,
  enquiry = null,
  enquiries = null,
}: Readonly<{
  conversations: ConversationSummary[];
  activeId: string | null;
  messages: MessageRow[];
  selfId: string;
  people?: PublicProfile[];
  peopleQuery?: string;
  startError?: string | null;
  /** What each thread is about, by conversation id (switch messaging-thread-context). */
  contexts?: Readonly<Record<string, ThreadContext>> | null;
  /** Header facts for the open thread (switch messaging-thread-context). */
  detail?: ThreadDetail | null;
  /** The open thread's messages could not be read: say so instead of showing an empty thread. */
  messagesFailed?: boolean;
  /** The people search failed: say so instead of "no matches". */
  peopleFailed?: boolean;
  /** The request behind the open thread (switch company-enquiries, once its table exists). */
  enquiry?: EnquiryListRow | null;
  /** The link to the member's requests, with how many wait for their reply (null: not known). Absent: no link. */
  enquiries?: Readonly<{ newCount: number | null }> | null;
}>) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const searchKey = search.toString();
  const filterOn = useFeature("messaging-inbox-filter");
  const smartComposerOn = useFeature("messaging-smart-composer");
  const draftsOn = useFeature("messaging-draft-autosave");
  const timelineOn = useFeature("messaging-thread-timeline");
  const immersiveOn = useFeature(IMMERSIVE_FEATURE);
  const contextOn = useFeature(CONTEXT_FEATURE);

  // A failed send belongs to the thread it was written in, and a failed start to the search it
  // came from: neither may show under another conversation (MNF-6).
  const [threadError, setThreadError] = useState<{ thread: string; message: string } | null>(null);
  const [pickerError, setPickerError] = useState<{ query: string; message: string } | null>(null);
  const [pending, start] = useTransition();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [pickerOpen, setPickerOpen] = useState(Boolean(peopleQuery) || Boolean(startError));
  // A conversation tapped in the list opens at once, with its header from the list, while the
  // server reads its messages. It lapses as soon as the address changes.
  const [opening, setOpening] = useState<{ id: string; from: string } | null>(null);
  const pickerId = useId();
  const listPane = useRef<HTMLElement>(null);
  const threadPane = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const landed = useRef<{ thread: string | null; count: number } | null>(null);
  const pinnedToEnd = useRef(true);
  const openedFromList = useRef(false);
  const lastOpened = useRef<string | null>(null);
  const drafts = useConversationDrafts(selfId, draftsOn);
  const hydrated = useHydrated();

  const active = activeId ? conversations.find((c) => c.id === activeId) ?? null : null;
  const currentId = active?.id ?? null;
  // On phones the list and the thread are separate screens: the thread opens only when
  // a conversation was explicitly chosen (?c=…). Desktop always shows both panes. The
  // address is read the way the shell reads it, so both agree on when a chat is open.
  const requestedId = isOpenChatRoute(pathname, search) ? (search.get("c") ?? "").trim() : null;
  const requestedKnown = requestedId !== null && conversations.some((c) => c.id === requestedId);
  const threadRequested = requestedKnown && currentId !== null;

  const openingId = opening?.from === searchKey ? opening.id : null;
  const opened = openingId ? conversations.find((c) => c.id === openingId) ?? null : null;
  const shown = opened ?? active;
  const shownId = shown?.id ?? null;
  const loadingThread = shownId !== null && shownId !== currentId;
  const threadShown = threadRequested || opened !== null;
  const immersive = immersiveOn && threadShown && shown !== null;

  // The "new messages" divider is fixed when a thread opens: opening it marks the
  // messages read and refreshes the rows, which must not wipe the marker. It is
  // dropped when the conversation changes or the person sends a reply.
  const [unreadMark, setUnreadMark] = useState<{ thread: string | null; boundary: UnreadBoundary | null }>(() => ({
    thread: currentId,
    boundary: unreadBoundary(messages, selfId),
  }));
  if (unreadMark.thread !== currentId) {
    setUnreadMark({ thread: currentId, boundary: unreadBoundary(messages, selfId) });
  }
  const unread = unreadMark.thread === currentId ? unreadMark.boundary : null;

  const threadContexts = contextOn ? contexts : null;
  const contextSearch = useMemo(() => {
    if (!threadContexts) return undefined;
    const text: Record<string, string> = {};
    for (const [id, context] of Object.entries(threadContexts)) {
      text[id] = [context.title, context.organisationName].filter(Boolean).join(" ");
    }
    return text;
  }, [threadContexts]);
  const facets = useMemo(() => inboxFacets(conversations), [conversations]);
  const visible = useMemo(
    () => (filterOn ? filterConversations(conversations, { query, filter, context: contextSearch }) : conversations),
    [conversations, filterOn, query, filter, contextSearch],
  );

  useVisualViewportFit(threadPane, immersive);
  useImmersiveDocument(immersive);

  // A conversation id the member cannot see (left, removed, mistyped): back to the inbox, so
  // the address no longer asks the shell for an open chat that is not there.
  useEffect(() => {
    if (requestedId !== null && !requestedKnown) router.replace("/messages");
  }, [requestedId, requestedKnown, router]);

  useEffect(() => {
    if (!currentId) return;
    // Do not mark the default thread as read when a phone is only showing the list.
    if (!threadRequested && isSinglePane()) return;
    void markMessagesRead(currentId);
  }, [currentId, threadRequested]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const previous = landed.current;
    landed.current = { thread: currentId, count: messages.length };
    const newMessage = previous !== null && previous.thread === currentId && previous.count !== messages.length;
    // Opening a thread lands on the "new messages" divider when there is one. The same
    // landing is repeated once the time zone is known, because day separators (and a
    // restored draft in the composer) change the height after the first paint.
    const divider = newMessage ? null : el.querySelector<HTMLElement>("[data-unread-divider]");
    el.scrollTop = divider ? Math.max(0, divider.offsetTop - el.clientHeight / 3) : el.scrollHeight;
    pinnedToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  }, [currentId, messages.length, hydrated]);

  // Reading the latest message stays that way when the thread gets shorter: the keyboard
  // opening, the composer growing to a few lines, or a phone turning.
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const onScroll = () => {
      pinnedToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    };
    const observer = new ResizeObserver(() => {
      if (pinnedToEnd.current) el.scrollTop = el.scrollHeight;
    });
    el.addEventListener("scroll", onScroll, { passive: true });
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [shownId]);

  // On a phone, opening a thread moves focus to its name, so a screen reader says where the
  // person is; going back returns focus to the row it was opened from.
  const wasShown = useRef(threadShown);
  useEffect(() => {
    const before = wasShown.current;
    wasShown.current = threadShown;
    if (before === threadShown) return;
    if (!threadShown) openedFromList.current = false;
    if (!isSinglePane()) return;
    if (threadShown) {
      heading.current?.focus({ preventScroll: true });
    } else if (lastOpened.current) {
      listPane.current?.querySelector<HTMLElement>(`[data-conversation="${CSS.escape(lastOpened.current)}"]`)?.focus();
    }
  }, [threadShown]);

  const openFromList = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (!isPlainLeftClick(event)) return;
    lastOpened.current = id;
    if (id === currentId && threadRequested) return;
    openedFromList.current = isSinglePane();
    setOpening({ id, from: searchKey });
  };

  const back = () => {
    if (openingId) {
      // Still on the list's address: cancel the open in flight and stay on the list.
      setOpening(null);
      router.replace(searchKey ? `/messages?${searchKey}` : "/messages", { scroll: false });
    } else if (openedFromList.current) {
      // The list is the previous history entry, so the phone's own back gesture agrees with this button.
      router.back();
    } else {
      router.push("/messages");
    }
  };

  const unreadTotal = conversations.reduce((sum, c) => sum + (c.unreadCount > 0 ? 1 : 0), 0);
  const shownContext = threadContexts && shownId ? threadContexts[shownId] ?? null : null;
  const shownDetail = contextOn && detail?.conversationId === shownId ? detail : null;
  const blockedPeer = shownDetail?.blocked && shown?.peerId ? shown.peerId : null;
  const sendError = threadError?.thread === shownId ? threadError.message : null;
  const legacyBanner =
    !contextOn && shown && Object.prototype.hasOwnProperty.call(LEGACY_KIND_BODY, shown.kind) ? LEGACY_KIND_BODY[shown.kind] : null;
  const pickerMessage = pickerError?.query === peopleQuery ? pickerError.message : null;
  // A buyer talks to the business: the owner's own headline and checks are not its line.
  const buyerSide = shown?.viewerSide === "buyer";
  // A buyer's header already is the business: its name, logo tile and a link to its page, so the
  // context card would only name it again. The card stays for the organisation's side, which sees
  // which of its pages the thread came from; for a demonstration organisation, whose Demo label
  // only the card carries; and when the header could not link to the page the card links to.
  const cardRepeatsHeader =
    buyerSide &&
    shownContext !== null &&
    !isDemoRecordId(shownContext.recordId) &&
    (shownContext.href === null || shownContext.href === shown?.peerHref);
  const cardContext = cardRepeatsHeader ? null : shownContext;
  const shownEnquiry = enquiry && !loadingThread && enquiry.conversationId === shownId ? enquiry : null;
  // Nobody at the organisation is in this thread, so a message written here would reach no one.
  const undeliverable = buyerSide && shown?.undeliverable === true;
  // Block acts on the person, never on the business a buyer's heading shows.
  const peerLabel = buyerSide
    ? buyerSidePeerName(shown?.peerName, shown?.organisation?.name ?? shown?.title)
    : (shown?.title ?? "this person");

  const picker = (
    <CardPicker
      people={people}
      peopleQuery={peopleQuery}
      peopleFailed={peopleFailed}
      pending={pending}
      start={start}
      error={pickerMessage}
      onError={(message) => setPickerError(message ? { query: peopleQuery, message } : null)}
    />
  );

  let body: ReactNode;
  if (loadingThread) {
    body = <ThreadSkeleton />;
  } else if (messagesFailed) {
    body = <ThreadLoadFailed onRetry={() => router.refresh()} />;
  } else if (messages.length === 0 && shown) {
    body = <ThreadEmpty conversation={shown} context={shownContext} canWrite={!blockedPeer && !undeliverable} />;
  } else if (timelineOn) {
    body = <MessageTimeline messages={messages} selfId={selfId} peerName={shown?.title} unread={unread} kind={shown?.kind} />;
  } else {
    body = <LegacyBubbles messages={messages} selfId={selfId} peerName={shown?.title} kind={shown?.kind} />;
  }

  let composer: ReactNode = null;
  if (shown && loadingThread) {
    composer = <ComposerPlaceholder />;
  } else if (shown && blockedPeer) {
    composer = <BlockedNotice peerId={blockedPeer} peerName={peerLabel} />;
  } else if (shown && undeliverable) {
    composer = <UndeliverableNotice name={shown.organisation?.name ?? shown.title} href={shown.organisation?.href ?? shown.peerHref} />;
  } else if (shown) {
    const thread = shown.id;
    composer = (
      <MessageComposer
        key={thread}
        conversationId={thread}
        selfId={selfId}
        peerName={shown.kind === "person" ? shown.title : null}
        smart={smartComposerOn}
        drafts={draftsOn}
        onError={(message) => setThreadError(message ? { thread, message } : null)}
        onSent={() => {
          setUnreadMark({ thread, boundary: null });
          router.refresh();
        }}
      />
    );
  }

  let paneHeight = "max-lg:h-auto";
  if (threadShown && !immersiveOn) {
    paneHeight =
      "h-[calc(100dvh-10.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] min-h-[22rem] md:h-[calc(100dvh-11.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]";
  }

  return (
    <div>
      <div className={cn("mb-3 min-w-0 sm:mb-4", threadShown && "max-lg:sr-only")}>
        <div className="flex min-w-0 items-center justify-between gap-3">
          <h1 className="type-display text-[1.625rem] text-foreground sm:text-[2rem]">Messages</h1>
          {/* Removed, not only hidden from sight, while a thread fills the screen below lg: no focus under it. */}
          {enquiries ? <EnquiriesLink newCount={enquiries.newCount} className={threadShown ? "max-lg:hidden" : undefined} /> : null}
        </div>
        {/* Counted from the rows below; a quiet inbox gets no line at all. */}
        {unreadTotal > 0 ? (
          <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
            <span className="font-semibold tabular-nums text-foreground">{unreadTotal}</span>{" "}
            {unreadTotal === 1 ? "conversation" : "conversations"} with unread messages
          </p>
        ) : null}
      </div>

      {startError ? (
        <p className="mb-3 text-sm leading-6 text-destructive" role="alert">
          {startError}
        </p>
      ) : null}

      {conversations.length === 0 ? (
        <StartPanel picker={picker} />
      ) : (
        <div
          className={cn(
            "-mx-4 grid grid-cols-[minmax(0,1fr)] overflow-hidden border-y border-border bg-white md:mx-0 md:rounded-xl md:border-x md:shadow-[var(--shadow-card)] lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]",
            paneHeight,
            "lg:h-[calc(100dvh-11rem)] lg:min-h-[32rem]",
          )}
        >
          <aside
            ref={listPane}
            className={cn("min-h-0 min-w-0 flex-col border-border lg:flex lg:border-r", threadShown ? "hidden" : "flex")}
            aria-label="Conversations"
          >
            {filterOn ? (
              <div className="shrink-0 border-b border-border p-3">
                <InboxFilterBar
                  query={query}
                  onQueryChange={setQuery}
                  filter={filter}
                  onFilterChange={setFilter}
                  facets={facets}
                  shown={visible.length}
                  total={conversations.length}
                  action={
                    <Button
                      type="button"
                      size="icon"
                      variant={pickerOpen ? "secondary" : "outline"}
                      className="size-11 shrink-0 sm:size-10"
                      aria-expanded={pickerOpen}
                      aria-controls={pickerId}
                      aria-label={pickerOpen ? "Close new message" : "New message"}
                      title="New message"
                      onClick={() => setPickerOpen((open) => !open)}
                    >
                      {pickerOpen ? <X aria-hidden /> : <MessageSquarePlus aria-hidden />}
                    </Button>
                  }
                />
                {pickerOpen ? (
                  <div
                    id={pickerId}
                    className="mt-3 rounded-xl border border-border bg-surface-muted/60 p-2.5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
                  >
                    <p className="type-micro mb-2 px-0.5">New message</p>
                    {picker}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="border-b border-border p-3">{picker}</div>
            )}
            <ul className="min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto overscroll-contain">
              {visible.map((c) => {
                const isActive = c.id === shownId;
                const context = threadContexts?.[c.id] ?? null;
                return (
                  <InboxRow
                    key={c.id}
                    conversation={c}
                    active={isActive}
                    draft={draftsOn && !isActive ? drafts.get(c.id) : undefined}
                    context={context}
                    chip={inboxContextChip(c.title, context) ?? c.subtitle ?? null}
                    hydrated={hydrated}
                    onOpen={(event) => openFromList(event, c.id)}
                  />
                );
              })}
              {visible.length === 0 ? (
                <li>
                  <InboxNoMatches
                    onClear={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                  />
                </li>
              ) : null}
            </ul>
          </aside>

          <section
            ref={threadPane}
            className={cn(
              "min-h-0 min-w-0 flex-col bg-white",
              threadShown ? "flex" : "hidden lg:flex",
              immersive && IMMERSIVE_LAYER,
            )}
            aria-label={shown?.title ? `Conversation with ${shown.title}` : "Conversation"}
          >
            {shown ? (
              <ThreadHeader
                conversationId={shown.id}
                title={shown.title ?? "Conversation"}
                kind={shown.kind}
                peerId={shown.peerId}
                peerAvatar={shown.peerAvatar}
                peerHref={shown.peerHref}
                context={shownContext}
                contextCard={cardContext !== null}
                trust={buyerSide ? null : shownDetail?.trust ?? null}
                blocked={blockedPeer !== null}
                rich={contextOn}
                onBack={back}
                headingRef={heading}
                person={buyerSide ? { name: peerLabel, href: shown.peerProfileHref ?? null } : null}
                square={shown.avatarShape === "square"}
              />
            ) : null}
            {cardContext ? (
              <ThreadContextCard context={cardContext} application={shownDetail?.application ?? null} />
            ) : null}
            {shownEnquiry ? <ThreadEnquiry key={shownEnquiry.id} enquiry={shownEnquiry} /> : null}
            {legacyBanner && !shownEnquiry ? (
              <p className="shrink-0 border-b border-border bg-surface-muted px-4 py-2 text-xs leading-5 text-muted-foreground">
                {legacyBanner}
              </p>
            ) : null}
            {/* No top padding here: the sticky day pills would stop short of it. The content pads itself. */}
            <div
              ref={scroller}
              className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background px-3 pb-4 sm:px-5"
              role="log"
              aria-live="polite"
              aria-busy={loadingThread || undefined}
              aria-label="Messages"
            >
              {body}
            </div>
            {sendError ? (
              <p className="shrink-0 border-t border-border bg-white px-4 py-2 text-[13px] leading-5 text-destructive" role="alert">
                {sendError}
              </p>
            ) : null}
            {composer}
          </section>
        </div>
      )}
    </div>
  );
}

/** The last message or the draft, after the kind on threads that are about something. */
function RowPreview({
  conversation: c,
  draft,
  prefix,
}: Readonly<{ conversation: ConversationSummary; draft: string | undefined; prefix: string | null }>) {
  if (draft) {
    return (
      <>
        <span className="font-medium text-brand">Draft · </span>
        {draftPreview(draft)}
      </>
    );
  }
  if (!c.preview) return prefix ? <span className="text-muted-foreground">{prefix}</span> : null;
  return (
    <>
      {prefix ? <span className="text-muted-foreground">{prefix} · </span> : null}
      {c.preview}
    </>
  );
}

/** One inbox row: who, when, what it is about (job, gig and vendor threads), and the last message or draft. */
function InboxRow({
  conversation: c,
  active,
  draft,
  context,
  chip,
  hydrated,
  onOpen,
}: Readonly<{
  conversation: ConversationSummary;
  active: boolean;
  draft: string | undefined;
  context: ThreadContext | null;
  chip: string | null;
  hydrated: boolean;
  onOpen: (event: MouseEvent<HTMLAnchorElement>) => void;
}>) {
  const unread = c.unreadCount > 0;
  const title = c.title ?? "Conversation";
  // A chip already says what the thread is about; otherwise non-person threads lead with their kind.
  const prefix = chip ? null : inboxPreviewPrefix(c.kind);
  const hasPreview = Boolean(draft || c.preview || prefix);
  return (
    <li>
      <Link
        href={`/messages?c=${c.id}`}
        onClick={onOpen}
        data-conversation={c.id}
        aria-current={active ? "true" : undefined}
        className={cn(
          "relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-brand/[0.045] focus-visible:bg-brand/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none",
          active && "lg:bg-secondary/60 lg:before:absolute lg:before:inset-y-0 lg:before:left-0 lg:before:w-[3px] lg:before:bg-brand",
        )}
      >
        <ConversationAvatar conversation={c} title={title} context={context} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className={cn("truncate text-[15px] leading-5 text-foreground", unread ? "font-semibold" : "font-medium")}>
                {title}
              </span>
              <DemoBadge id={c.peerId} />
            </div>
            <time
              dateTime={c.updatedAt}
              title={hydrated ? relativeTime(c.updatedAt) : undefined}
              className={cn("shrink-0 text-xs tabular-nums", unread ? "font-semibold text-brand" : "text-muted-foreground")}
            >
              {/* The viewer's zone and clock: only once they are known, never the server's. */}
              {hydrated ? inboxTimeLabel(c.updatedAt) : null}
            </time>
          </div>
          {chip ? (
            <div className="mt-1 flex min-w-0 items-center gap-1.5">
              <Badge variant="neutral">
                <span className="min-w-0 truncate">{chip}</span>
              </Badge>
              {/* A demonstration listing or organisation is labelled too, unless the row already says Demo. */}
              {isDemoRecordId(c.peerId) ? null : <DemoBadge id={context?.recordId} />}
            </div>
          ) : null}
          {hasPreview || unread ? (
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <p className={cn("min-w-0 truncate text-[13px] leading-5", unread ? "text-foreground" : "text-muted-foreground")}>
                <RowPreview conversation={c} draft={draft} prefix={prefix} />
              </p>
              {unread ? (
                <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                  {c.unreadCount}
                  <span className="sr-only"> unread</span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </Link>
    </li>
  );
}

/** A business's square tile for the buyer's side of an organisation thread; otherwise the usual face. */
function ConversationAvatar({
  conversation: c,
  title,
  context,
  size,
}: Readonly<{ conversation: ConversationSummary; title: string; context: ThreadContext | null; size: number }>) {
  if (c.avatarShape === "square") {
    return <InitialsAvatar initials={orgInitials(title)} hue={0} size={size} src={c.peerAvatar ?? context?.logoPath} shape="square" />;
  }
  return (
    <ThreadAvatar
      title={title}
      kind={c.kind}
      fallbackId={c.id}
      peerId={c.peerId}
      peerAvatar={c.peerAvatar}
      context={context}
      size={size}
    />
  );
}

/**
 * The request behind the open thread. From lg up the whole card shows; on a phone one row
 * (status and what was asked) opens it, so the conversation keeps the screen. Opened, the row
 * shows the whole request and the card adds only what the row does not. It starts open only
 * while Call or WhatsApp is the next step: a new request the viewer received, with a number
 * to call or message (enquiryReach). A request answered in Messages starts closed: the thread
 * itself is the next step.
 */
function ThreadEnquiry({ enquiry }: Readonly<{ enquiry: EnquiryListRow }>) {
  const [open, setOpen] = useState(enquiry.status === "new" && enquiryReach(enquiry) !== null);
  const panelId = useId();
  return (
    <div className="shrink-0 border-b border-border bg-white px-3 py-1.5 sm:px-4 lg:py-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        <Badge variant={STATUS_BADGE[enquiry.status]}>{enquiryStatusLabel(enquiry)}</Badge>
        <span className={cn("min-w-0 flex-1 text-[13px] font-medium text-foreground", open ? "break-words" : "truncate")}>
          {enquiry.need}
        </span>
        <span className="sr-only">{open ? "Hide request details" : "Show request details"}</span>
        <ChevronDown
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", open && "rotate-180")}
          aria-hidden
        />
      </button>
      <div id={panelId} className={cn(open ? "block pb-1.5" : "hidden", "lg:block lg:pb-0")}>
        <EnquiryThreadCard enquiry={enquiry} compactOnPhone />
      </div>
    </div>
  );
}

/** Stands in for the composer when nobody at the organisation can read the thread. */
function UndeliverableNotice({ name, href }: Readonly<{ name: string | null; href: string | null }>) {
  return (
    <div className="shrink-0 border-t border-border bg-surface-muted px-4 py-3" role="status">
      <p className="text-[13px] leading-5 text-text-secondary">{undeliverableNotice(name)}</p>
      {href ? (
        <Button asChild size="touch" variant="outline" className="mt-2 sm:h-9">
          <Link href={href}>Open their page</Link>
        </Button>
      ) : null}
    </div>
  );
}

/** Requests the member sent or received, with how many still wait for their reply. */
function EnquiriesLink({ newCount, className }: Readonly<{ newCount: number | null; className?: string }>) {
  const waiting = typeof newCount === "number" && newCount > 0 ? newCount : null;
  return (
    <Button asChild size="touch" variant="outline" className={cn("shrink-0 gap-1.5 sm:h-9", className)}>
      <Link href={ENQUIRIES_PATH}>
        <Inbox aria-hidden />
        Enquiries
        {waiting ? (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
            {waiting > 99 ? "99+" : waiting}
            <span className="sr-only"> waiting for your reply</span>
          </span>
        ) : null}
      </Link>
    </Button>
  );
}

/** Shown while a tapped conversation's messages are on their way. */
function ThreadSkeleton() {
  return (
    <div className="space-y-2.5 pt-4" aria-hidden>
      <SkeletonPulse className="h-10 w-3/5 rounded-2xl sm:w-2/5" />
      <SkeletonPulse className="ml-auto h-10 w-1/2 rounded-2xl sm:w-1/3" />
      <SkeletonPulse className="h-16 w-2/3 rounded-2xl sm:w-1/2" />
    </div>
  );
}

/** Keeps the composer's place while a tapped conversation loads, so nothing jumps. */
function ComposerPlaceholder() {
  return (
    <div className="shrink-0 border-t border-border bg-white p-2.5 sm:p-3" aria-hidden>
      <div className="flex items-end gap-2">
        <div className="h-11 min-w-0 flex-1 rounded-2xl border border-input bg-surface-muted" />
        <div className="size-11 shrink-0 rounded-full bg-surface-muted" />
      </div>
    </div>
  );
}

function ThreadLoadFailed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div className="mx-auto mt-10 max-w-xs text-center" role="status">
      <p className="text-sm font-medium text-foreground">Couldn&apos;t load these messages</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">Check your connection and try again.</p>
      <Button type="button" variant="outline" size="touch" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/** A real thread with no messages in it yet. */
function ThreadEmpty({
  conversation,
  context,
  canWrite,
}: Readonly<{ conversation: ConversationSummary; context: ThreadContext | null; canWrite: boolean }>) {
  const title = conversation.title ?? "Conversation";
  return (
    <div className="mx-auto flex max-w-xs flex-col items-center pt-10 text-center">
      <ConversationAvatar conversation={conversation} title={title} context={context} size={56} />
      <p className="mt-3 text-[15px] font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        {canWrite ? "No messages yet. Write the first note below." : "No messages yet."}
      </p>
    </div>
  );
}

/** First impression when the inbox is empty: one composed panel rather than a bare form. */
function StartPanel({ picker }: Readonly<{ picker: ReactNode }>) {
  return (
    <div className="surface-card overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="p-4 sm:p-6">
        <p className="type-micro text-brand">Start a conversation</p>
        <h2 className="type-section mt-1.5 text-foreground">Message a professional on the network</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-text-secondary">
          Search by name, trade or skill. Only published public passports are listed.
        </p>
        <div className="mt-4">{picker}</div>
      </div>
      <div className="border-t border-border bg-surface-muted/60 p-4 sm:p-6 lg:border-l lg:border-t-0">
        <p className="text-sm font-semibold text-foreground">Other ways a thread begins</p>
        <ul className="mt-3 space-y-3 text-sm leading-6 text-text-secondary">
          <li className="flex gap-2.5">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
            <span>
              Tap <span className="font-medium text-foreground">Message</span> on a person or organisation passport.
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
            <span>Hiring teams can open a thread with people who applied to their job or gig.</span>
          </li>
          <li className="flex gap-2.5">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
            <span>Requests sent to a company, brand or professional arrive here as their own threads.</span>
          </li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="touch" variant="outline" asChild>
            <Link href="/people">Browse professionals</Link>
          </Button>
          <Button size="touch" variant="ghost" asChild>
            <Link href="/network">My network</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Original bubble list, used while messaging-thread-timeline is switched off. */
function LegacyBubbles({
  messages,
  selfId,
  peerName,
  kind,
}: Readonly<{ messages: MessageRow[]; selfId: string; peerName?: string | null; kind?: string | null }>) {
  // Relative times depend on the clock: printed only after hydration, so the server's
  // "less than a minute ago" can never disagree with the browser's (MNF-7).
  const hydrated = useHydrated();
  return (
    <ol className="space-y-2.5 pt-4">
      {messages.map((m) => {
        const mine = m.senderId === selfId;
        return (
          <li key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "max-w-[85%] rounded-lg px-3.5 py-2 text-[15px] leading-6 sm:max-w-[70%]",
                mine ? "rounded-br-sm bg-foreground text-primary-foreground" : "rounded-bl-sm border border-border bg-white text-foreground",
              )}
            >
              <span className="sr-only">{mine ? "You: " : `${peerName ?? "They"}: `}</span>
              <p className="whitespace-pre-line break-words">{enquiryDisplayBody(m.body, kind)}</p>
              <p className={cn("mt-0.5 text-right text-[11px]", mine ? "text-white/70" : "text-muted-foreground")}>
                {hydrated ? relativeTime(m.createdAt) : "\u00a0"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** What the people search found, or why it shows nobody. */
function PickerResults({
  people,
  peopleQuery,
  peopleFailed,
  pending,
  onMessage,
}: Readonly<{
  people: PublicProfile[];
  peopleQuery: string;
  peopleFailed: boolean;
  pending: boolean;
  onMessage: (person: PublicProfile) => void;
}>) {
  if (people.length === 0) {
    if (!peopleQuery) return null;
    return (
      <p className="mt-2 text-sm text-muted-foreground">
        {peopleFailed ? "Search is unavailable right now. Try again in a moment." : "No public profiles match that search."}
      </p>
    );
  }
  return (
    <ul className="mt-3 space-y-1">
      {people.map((person) => (
        <li key={person.id} className="flex items-center justify-between gap-3 rounded-md px-1 py-1">
          <span className="flex min-w-0 items-center gap-2.5">
            <InitialsAvatar initials={initialsFromName(person.fullName)} hue={hueFromId(person.id)} size={32} src={person.avatarPath} />
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-medium text-foreground">{person.fullName}</span>
                <DemoBadge id={person.id} />
              </span>
              {person.headline ? <span className="block truncate text-xs text-muted-foreground">{person.headline}</span> : null}
            </span>
          </span>
          <Button
            type="button"
            size="touch"
            className="shrink-0 sm:h-8 sm:px-3 sm:text-xs"
            disabled={pending}
            aria-label={`Message ${person.fullName}`}
            onClick={() => onMessage(person)}
          >
            Message
          </Button>
        </li>
      ))}
    </ul>
  );
}

function CardPicker({
  people,
  peopleQuery,
  peopleFailed,
  pending,
  start,
  error,
  onError,
}: Readonly<{
  people: PublicProfile[];
  peopleQuery: string;
  peopleFailed: boolean;
  pending: boolean;
  start: ReturnType<typeof useTransition>[1];
  error: string | null;
  onError: (value: string | null) => void;
}>) {
  const router = useRouter();
  const message = (person: PublicProfile) =>
    start(async () => {
      onError(null);
      const result = await startOrGetPersonConversation(person.id);
      if (!result.ok) onError(result.error);
      else if (result.id) router.push(`/messages?c=${result.id}`);
    });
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
      <PickerResults people={people} peopleQuery={peopleQuery} peopleFailed={peopleFailed} pending={pending} onMessage={message} />
      {error ? (
        <p className="mt-2 text-sm leading-6 text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
