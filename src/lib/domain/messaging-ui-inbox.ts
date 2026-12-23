/**
 * Pure helpers for the messages inbox, the open thread and the composer.
 * Feature keys: messaging-inbox-filter, messaging-smart-composer, messaging-draft-autosave,
 * messaging-thread-context.
 */
import {
  applicantStatusLabel,
  applicationStatusLabel,
  normalizeApplicationStatus,
  type ApplicationStatus,
} from "@/lib/domain/application-lifecycle";
import { labelFor } from "@/lib/domain/humanize";
import { localClock } from "@/lib/domain/messaging-ui-timeline";

export type InboxConversation = {
  id: string;
  title: string | null;
  kind: string;
  preview: string | null;
  unreadCount: number;
};

export type InboxFilter = "all" | "unread" | `kind:${string}`;

export const KIND_LABELS: Record<string, string> = {
  person: "People",
  organisation: "Organisations",
  job: "Jobs",
  gig: "Gigs",
  enquiry: "Enquiries",
  quote: "Quotes",
};

/** Plural label for a filter chip. A kind the map does not know reads as words, never as a stored key. */
export function kindFilterLabel(kind: string) {
  return labelFor(KIND_LABELS, kind, "Other");
}

/** Singular label for one thread ("Job", "Enquiry") in headers, chips and previews. */
export const THREAD_KIND_LABELS: Readonly<Record<string, string>> = {
  person: "Person",
  organisation: "Organisation",
  job: "Job",
  gig: "Gig",
  enquiry: "Enquiry",
  quote: "Quote",
};

export function threadKindLabel(kind: string | null | undefined): string {
  return labelFor(THREAD_KIND_LABELS, kind, "Conversation");
}

/**
 * The muted prefix before an inbox preview ("Job · Is the role still open?"). A thread with a
 * person needs none: the row already shows who it is.
 */
export function inboxPreviewPrefix(kind: string): string | null {
  return kind === "person" ? null : threadKindLabel(kind);
}

/** Threads that are about something other than the person: a listing or an organisation. */
export type ContextKind = "job" | "gig" | "organisation" | "enquiry";

export function isContextKind(kind: string | null | undefined): kind is ContextKind {
  return kind === "job" || kind === "gig" || kind === "organisation" || kind === "enquiry";
}

/** Whether a job or gig still takes applications. */
export type ListingState = "open" | "closed" | "filled";

/** What a thread is about, read from the conversation's own links (job_id, gig_id, organisation_id). */
export type ThreadContext = {
  kind: ContextKind;
  /** "Job", "Gig", "Organisation" or "Enquiry". */
  label: string;
  /** The listing title or the organisation name. */
  title: string;
  /** The page it is about, only when the viewer can open it. */
  href: string | null;
  /** The listing or organisation id, for the demonstration label. */
  recordId: string | null;
  /** For a job or gig: the organisation that posted it, when the viewer can see it. */
  organisationName: string | null;
  /** The organisation's logo, when one is on file. */
  logoPath: string | null;
  /** Jobs and gigs only. */
  listing: ListingState | null;
};

export type ConversationLink = {
  id: string;
  kind: string;
  /** The title stored on the conversation when it began (the listing title or organisation name). */
  title: string | null;
  jobId: string | null;
  gigId: string | null;
  organisationId: string | null;
};

export type ListingFacts = {
  id: string;
  title: string | null;
  organisationId: string | null;
  closedAt: string | null;
  seats?: number | null;
};

export type OrganisationFacts = { id: string; name: string; href: string; logoPath: string | null };

export type ContextFacts = {
  jobs: ReadonlyMap<string, ListingFacts>;
  gigs: ReadonlyMap<string, ListingFacts>;
  organisations: ReadonlyMap<string, OrganisationFacts>;
};

function cleanLine(value: string | null | undefined, max = 120): string | null {
  if (typeof value !== "string") return null;
  const line = value.replace(/\s+/g, " ").trim();
  if (!line) return null;
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

function listingState(listing: ListingFacts, kind: "job" | "gig"): ListingState {
  if (listing.closedAt) return "closed";
  if (kind === "gig" && listing.seats === 0) return "filled";
  return "open";
}

const LISTING_PATHS = { job: "/jobs", gig: "/gigs" } as const;

function listingContext(kind: "job" | "gig", link: ConversationLink, facts: ContextFacts): ThreadContext | null {
  const listingId = kind === "job" ? link.jobId : link.gigId;
  const listings = kind === "job" ? facts.jobs : facts.gigs;
  const listing = listingId ? listings.get(listingId) : undefined;
  const title = cleanLine(listing?.title) ?? cleanLine(link.title);
  if (!title) return null;
  if (!listing || !listingId) {
    // Not readable any more (hidden or removed): the stored title only, with nothing to open.
    return { kind, label: threadKindLabel(kind), title, href: null, recordId: null, organisationName: null, logoPath: null, listing: null };
  }
  const organisation = listing.organisationId ? facts.organisations.get(listing.organisationId) : undefined;
  return {
    kind,
    label: threadKindLabel(kind),
    title,
    href: `${LISTING_PATHS[kind]}/${listingId}`,
    recordId: listingId,
    organisationName: cleanLine(organisation?.name),
    logoPath: organisation?.logoPath ?? null,
    listing: listingState(listing, kind),
  };
}

function organisationContext(kind: "organisation" | "enquiry", link: ConversationLink, facts: ContextFacts): ThreadContext | null {
  const organisation = link.organisationId ? facts.organisations.get(link.organisationId) : undefined;
  const title = cleanLine(organisation?.name) ?? cleanLine(link.title);
  if (!title) return null;
  return {
    kind,
    label: threadKindLabel(kind),
    title,
    href: organisation?.href ?? null,
    recordId: organisation?.id ?? null,
    organisationName: null,
    logoPath: organisation?.logoPath ?? null,
    listing: null,
  };
}

/**
 * The context of one thread from rows the viewer could read. A listing or organisation the
 * viewer cannot read (hidden, removed) keeps the title stored on the conversation but gets no
 * link, organisation or state. Person threads, and threads with nothing to name, get null.
 */
export function buildThreadContext(link: ConversationLink, facts: ContextFacts): ThreadContext | null {
  if (link.kind === "job" || link.kind === "gig") return listingContext(link.kind, link, facts);
  if (link.kind === "organisation" || link.kind === "enquiry") return organisationContext(link.kind, link, facts);
  return null;
}

/**
 * Inbox chip naming what a thread is about: "Job · Junior site engineer". Person threads get
 * none, and neither does a row whose name already is that title.
 */
export function inboxContextChip(rowTitle: string | null, context: Pick<ThreadContext, "label" | "title"> | null | undefined) {
  if (!context) return null;
  if (normalise(rowTitle) === normalise(context.title)) return null;
  return `${context.label} · ${context.title}`;
}

/** The facts the thread header may name about the other person, from their public profile. */
export type PeerTrustFacts = {
  headline: string | null;
  identityVerified: boolean;
  employmentVerified: boolean;
  tradeVerified: boolean;
};

export type PeerTrustLine = { role: string | null; verified: string | null };

/** One completed check for the header, the one that matters most on a trades network first. */
export function peerVerifiedLabel(facts: PeerTrustFacts): string | null {
  if (facts.tradeVerified) return "Trade verified";
  if (facts.identityVerified) return "Identity verified";
  if (facts.employmentVerified) return "Employment verified";
  return null;
}

/** "Structural welder · Trade verified": the headline and one completed check, or null when neither exists. */
export function peerTrustLine(facts: PeerTrustFacts | null | undefined): PeerTrustLine | null {
  if (!facts) return null;
  const role = cleanLine(facts.headline, 90);
  const verified = peerVerifiedLabel(facts);
  return role || verified ? { role, verified } : null;
}

export type StageTone = "brand" | "success" | "neutral";

/** Colour meanings: brand while an application moves, success once selected, neutral for the rest. */
export function applicationStageTone(status: string): StageTone {
  const current = normalizeApplicationStatus(status);
  if (current === "accepted") return "success";
  if (current === "shortlisted" || current === "interview") return "brand";
  return "neutral";
}

export type ThreadApplication = {
  /** Who is reading: the person who applied, or the hiring team. */
  viewer: "applicant" | "employer";
  status: ApplicationStatus;
  /** Worded for whoever is reading ("Not taken forward" for the applicant, "Rejected" for the team). */
  label: string;
  tone: StageTone;
};

/**
 * The application behind a job or gig thread, from the rows the viewer could read. Row rules
 * decide the role: the other person's application is readable only by the hiring team, and
 * one's own only by the applicant. Nothing readable gives null, never a guessed stage.
 */
export function threadApplication(
  rows: ReadonlyArray<{ profileId: string; status: string }>,
  viewerId: string,
  peerId: string | null,
): ThreadApplication | null {
  const theirs = peerId ? rows.find((row) => row.profileId === peerId) : undefined;
  if (theirs) {
    return {
      viewer: "employer",
      status: normalizeApplicationStatus(theirs.status),
      label: applicationStatusLabel(theirs.status),
      tone: applicationStageTone(theirs.status),
    };
  }
  const own = rows.find((row) => row.profileId === viewerId);
  if (!own) return null;
  return {
    viewer: "applicant",
    status: normalizeApplicationStatus(own.status),
    label: applicantStatusLabel(own.status),
    tone: applicationStageTone(own.status),
  };
}

/** The one link on a thread's context card: the hiring team reviews applicants, everyone else opens the page. */
export function threadContextAction(
  context: Pick<ThreadContext, "kind" | "href">,
  application: Pick<ThreadApplication, "viewer"> | null,
): { href: string; label: string } | null {
  if (!context.href) return null;
  if (context.kind === "job" || context.kind === "gig") {
    if (application?.viewer === "employer") return { href: `${context.href}/applications`, label: "Applicants" };
    return { href: context.href, label: context.kind === "job" ? "View job" : "View gig" };
  }
  return { href: context.href, label: "View page" };
}

/** Everything the open thread shows beyond its messages (switch messaging-thread-context). */
export type ThreadDetail = {
  conversationId: string;
  trust: PeerTrustLine | null;
  application: ThreadApplication | null;
  /** The viewer has blocked the other person. */
  blocked: boolean;
};

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Inbox stamp in the viewer's zone: the time today ("9:05 am", as in the thread and in
 * notifications), "Yesterday", a weekday within the week, else a short date. Depends on the
 * zone and the clock, so call it after hydration only.
 */
export function inboxTimeLabel(value: string, now: Date = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return localClock(date);
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return date.toLocaleDateString("en-GB", { weekday: "short" });
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "2-digit" }),
  });
}

/** Lower-case, accent-free text for forgiving matching. */
export function normalise(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function matchesQuery(fields: Array<string | null | undefined>, query: string) {
  const terms = normalise(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = fields.map(normalise).join(" ");
  return terms.every((term) => haystack.includes(term));
}

export function filterConversations<C extends InboxConversation>(
  conversations: readonly C[],
  {
    query = "",
    filter = "all",
    context,
  }: {
    query?: string;
    filter?: InboxFilter;
    /** Extra text a thread can be found by, per conversation id (the job title, the organisation). */
    context?: Readonly<Record<string, string | null | undefined>>;
  },
): C[] {
  return conversations.filter((c) => {
    if (filter === "unread" && c.unreadCount <= 0) return false;
    if (filter.startsWith("kind:") && c.kind !== filter.slice(5)) return false;
    const extra = context && Object.prototype.hasOwnProperty.call(context, c.id) ? context[c.id] : null;
    return matchesQuery([c.title, c.preview, kindFilterLabel(c.kind), extra], query);
  });
}

export type InboxFacet = { filter: InboxFilter; label: string; count: number };

/** Filter chips with real counts. Kind chips only appear when the inbox mixes kinds. */
export function inboxFacets(conversations: readonly InboxConversation[]): InboxFacet[] {
  const facets: InboxFacet[] = [
    { filter: "all", label: "All", count: conversations.length },
    { filter: "unread", label: "Unread", count: conversations.filter((c) => c.unreadCount > 0).length },
  ];
  const byKind = new Map<string, number>();
  for (const c of conversations) byKind.set(c.kind, (byKind.get(c.kind) ?? 0) + 1);
  if (byKind.size > 1) {
    const order = Object.keys(KIND_LABELS);
    const kinds = [...byKind.keys()].sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
    });
    for (const kind of kinds) facets.push({ filter: `kind:${kind}`, label: kindFilterLabel(kind), count: byKind.get(kind) ?? 0 });
  }
  return facets;
}

/** Server limit in sendMessage (src/lib/actions/network.ts). */
export const MESSAGE_MAX_LENGTH = 4000;
/** The counter appears once a message gets this long. */
export const MESSAGE_COUNTER_FROM = 3200;

export function composerLimit(text: string) {
  const length = text.trim().length;
  return {
    length,
    remaining: MESSAGE_MAX_LENGTH - length,
    showCounter: length >= MESSAGE_COUNTER_FROM,
    over: length > MESSAGE_MAX_LENGTH,
    canSend: length > 0 && length <= MESSAGE_MAX_LENGTH,
  };
}

/** Drafts are scoped to the signed-in profile so a shared browser never mixes accounts. */
export const DRAFT_PREFIX = "identiti:msg-draft:";
/** Drafts older than this are treated as abandoned. */
export const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function draftKey(selfId: string, conversationId: string) {
  return `${DRAFT_PREFIX}${selfId}:${conversationId}`;
}

export function serialiseDraft(body: string, now = Date.now()) {
  return JSON.stringify({ body, savedAt: now });
}

/** Returns the draft body, or "" for empty, malformed or expired drafts. */
export function parseDraft(raw: string | null | undefined, now = Date.now()): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw) as { body?: unknown; savedAt?: unknown };
    if (typeof parsed.body !== "string" || typeof parsed.savedAt !== "number") return "";
    if (now - parsed.savedAt > DRAFT_TTL_MS) return "";
    return parsed.body.slice(0, MESSAGE_MAX_LENGTH * 2);
  } catch {
    return "";
  }
}

/** Conversation ids (for this profile) that hold a non-empty draft, from storage key/value pairs. */
export function draftedConversationIds(entries: Iterable<[string, string | null]>, selfId: string, now = Date.now()) {
  const prefix = `${DRAFT_PREFIX}${selfId}:`;
  const ids: string[] = [];
  for (const [key, value] of entries) {
    if (!key.startsWith(prefix)) continue;
    if (parseDraft(value, now).trim()) ids.push(key.slice(prefix.length));
  }
  return ids.sort();
}

/** Draft text per conversation id (for this profile), sorted by id. Empty and expired drafts are left out. */
export function draftedConversations(
  entries: Iterable<[string, string | null]>,
  selfId: string,
  now = Date.now(),
): [string, string][] {
  const prefix = `${DRAFT_PREFIX}${selfId}:`;
  const drafts: [string, string][] = [];
  for (const [key, value] of entries) {
    if (!key.startsWith(prefix)) continue;
    const body = parseDraft(value, now);
    if (body.trim()) drafts.push([key.slice(prefix.length), body]);
  }
  return drafts.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/** One-line inbox preview of a draft: whitespace collapsed, trimmed to a sensible length. */
export function draftPreview(body: string, max = 140): string {
  const line = body.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
