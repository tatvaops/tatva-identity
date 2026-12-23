import { isDemoRecordId } from "@/lib/domain/demo";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";

export const NOTIFICATION_FILTERS = ["all", "unread", "message", "network", "opportunity", "alert", "verification", "work"] as const;

export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];

export function parseNotificationFilter(raw?: string | null): NotificationFilter {
  return (NOTIFICATION_FILTERS as readonly string[]).includes(raw ?? "") ? (raw as NotificationFilter) : "all";
}

export type NotificationBucket = "message" | "network" | "opportunity" | "verification" | "work" | "update";

/** A bucket, or "alert": job and gig alerts keep a filter of their own, apart from Applications. */
export type NotificationGroup = NotificationBucket | "alert";

/** Written only by the database when a new opening matches a member's saved alert. */
const ALERT_KINDS: ReadonlySet<string> = new Set(["opening_alert"]);

/** A job or gig alert (new opening that matches a saved alert, or the daily overflow notice). */
export function isAlertKind(kind: string): boolean {
  return ALERT_KINDS.has(kind);
}

function bucket(kind: string): NotificationBucket {
  // Checked before the patterns below: an alert is about openings, never an application.
  if (isAlertKind(kind)) return "opportunity";
  if (/message/i.test(kind)) return "message";
  if (/connect|follow|network|endors|recommend|org_invite/i.test(kind)) return "network";
  if (/job|gig|hire|quote|opportunit|application/i.test(kind)) return "opportunity";
  if (/verif|passport|kyc|identity/i.test(kind)) return "verification";
  if (/project|work|shift|ledger|comment|reaction/i.test(kind)) return "work";
  return "update";
}

/** The broad group a notification kind belongs to (its icon). Job alerts sit with opportunities here. */
export function notificationBucket(kind: string): NotificationBucket {
  return bucket(kind);
}

/** The filter a notification kind belongs to: its bucket, with job alerts in their own. */
export function notificationGroup(kind: string): NotificationGroup {
  return isAlertKind(kind) ? "alert" : bucket(kind);
}

/** Words for each group, for screen readers and labels. Never the raw kind. */
export const NOTIFICATION_BUCKET_LABEL: Readonly<Record<NotificationBucket, string>> = {
  message: "Message",
  network: "Network",
  opportunity: "Opportunity",
  verification: "Verification",
  work: "Work",
  update: "Update",
};

export const NOTIFICATION_GROUP_LABEL: Readonly<Record<NotificationGroup, string>> = {
  ...NOTIFICATION_BUCKET_LABEL,
  alert: "Job alert",
};

export function notificationMatches(
  item: { kind: string; readAt: string | null },
  filter: NotificationFilter,
) {
  if (filter === "all") return true;
  if (filter === "unread") return !item.readAt;
  return notificationGroup(item.kind) === filter;
}

/* ------------------------------------------------------------------------------------------ */
/* Actionable rows (feature messaging-actionable-notifications)                              */
/*                                                                                            */
/* Everything below is worked out from rows the loader read: the notification itself, the    */
/* member who caused it (notifications.actor_profile_id, as public_profiles shows them), and  */
/* the viewer's own open requests, follows and project answers. Nothing is guessed: when a    */
/* read failed, the row keeps its plain link and offers no button.                           */
/* ------------------------------------------------------------------------------------------ */

/** A notification as stored, with the member who caused it when one was recorded. */
export type NotificationRecord = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
  /** notifications.actor_profile_id. Null for older rows, operator messages and deleted accounts. */
  actorId: string | null;
};

/** The few public_profiles columns a row needs. */
export type NotificationActorProfile = {
  id: string;
  handle: string;
  fullName: string | null;
  avatarPath: string | null;
  occupationMode: string | null;
};

/** The member a row is about, as the viewer may see them. */
export type NotificationActor = {
  id: string;
  /** The member's name, or "A new member" for an account that has not entered one yet. */
  name: string;
  /** False for an account without a name of its own: no initials are drawn for it. */
  named: boolean;
  avatarPath: string | null;
  /** Their public page. */
  href: string;
  /** A demonstration profile: labelled wherever it appears. */
  demo: boolean;
};

export type HeadlinePart = { text: string; strong?: boolean };

/**
 * What can be done from the row itself.
 * - respond-connection: an open request from this person to the viewer (Accept / Ignore).
 * - connected: a request row whose person is now a connection.
 * - follow: a follower row; `following` says whether the viewer already follows them back.
 * - link: the row leads somewhere to act (Review, Reply, Write...); the label names it.
 */
export type NotificationAction =
  | { type: "respond-connection"; connectionId: string; personId: string; personName: string }
  | { type: "connected" }
  | { type: "follow"; personId: string; personName: string; following: boolean }
  | { type: "link"; label: string }
  | null;

/** A row ready to draw: plain data, safe to pass from a server component to a client one. */
export type InboxNotification = {
  id: string;
  kind: string;
  readAt: string | null;
  createdAt: string;
  actor: NotificationActor | null;
  headline: HeadlinePart[];
  /** The headline as one string, for labels. */
  headlineText: string;
  body: string | null;
  /** The body is someone's own words (a message or a comment). */
  quoted: boolean;
  /** The actor's name for the meta line, when the headline does not already carry it. */
  metaName: string | null;
  /** Where the row leads. Null when the row is not a link. */
  target: string | null;
  action: NotificationAction;
  /** A connection request from the row's person (not a report that they accepted one). */
  isRequest: boolean;
};

export type InboxContext = {
  viewerId: string;
  /** Actors the viewer may see: hidden, removed and blocked people are already left out. */
  actors: ReadonlyMap<string, NotificationActorProfile>;
  /** Open connection requests to the viewer: requester id to connection id. Null when the read failed. */
  incomingRequests: ReadonlyMap<string, string> | null;
  /** People the viewer is connected with. */
  connected: ReadonlySet<string>;
  /** People the viewer follows. Null when the read failed. */
  following: ReadonlySet<string> | null;
  /** Slugs of projects that still wait for the viewer's answer. Null when unknown. */
  pendingMentionSlugs: ReadonlySet<string> | null;
};

/** Same-site relative links only, as notify_profile stores them. Anything else is dropped. */
export function safeInternalHref(href: string | null | undefined): string | null {
  const value = typeof href === "string" ? href.trim() : "";
  if (!value || value.length > 300) return null;
  if (!/^\/(?![/\\])/.test(value) || /[\s\\]/.test(value)) return null;
  return value;
}

const APPLICANTS_HREF = /^\/(?:jobs|gigs)\/[^/?#\s]+\/applications(?:[?#].*)?$/;
const MY_APPLICATIONS_HREF = /^\/applications(?:[/?#].*)?$/;
const MESSAGES_HREF = /^\/messages(?:[/?#].*)?$/;
const PERSON_PAGE_HREF = /^\/(?:professionals|gig-workers)\/[^/?#\s]+$/;
const PROJECT_HREF = /^\/projects\/([^/?#\s]+)(?:[?#].*)?$/;
const OWN_PASSPORT_HREF = /^\/passport(?:[?#].*)?$/;
const JOB_ALERTS_HREF = /^\/jobs\/alerts(?:[?#].*)?$/;
const LISTING_HREF = /^\/(?:jobs|gigs)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The project a mention row points at, or null. */
export function projectSlugFromHref(href: string | null | undefined): string | null {
  const safe = safeInternalHref(href);
  return (safe && PROJECT_HREF.exec(safe)?.[1]) || null;
}

/** Kinds where the recorded actor is a member acting for themselves. */
const PERSON_KINDS = new Set([
  "connection",
  "follow",
  "message",
  "enquiry",
  "application",
  "comment",
  "reaction",
  "recommendation",
  "recommendation_request",
  "mention",
  "org_invite",
  "invite",
  "endorsement",
  "journal",
]);

/**
 * Whether a row may show the member who caused it. Operations messages (verification, admin,
 * operator, and projects operations named someone on) are sent by an operator on behalf of the
 * team, so no operator's face goes on them. Nor does a recruiter's on an applicant's status
 * update: the organisation answers, not one person in it.
 */
export function notificationShowsActor(kind: string, href: string | null | undefined): boolean {
  if (!PERSON_KINDS.has(kind)) return false;
  if (kind === "application") return APPLICANTS_HREF.test(safeInternalHref(href) ?? "");
  return true;
}

const UNNAMED_ACTOR = "A new member";

export function notificationActor(profile: NotificationActorProfile): NotificationActor {
  const named = isNamedProfile(profile.fullName);
  return {
    id: profile.id,
    name: named ? (profile.fullName ?? "").replace(/\s+/g, " ").trim() : UNNAMED_ACTOR,
    named,
    avatarPath: profile.avatarPath,
    href: personPublicHref(profile.handle, profile.occupationMode),
    demo: isDemoRecordId(profile.id),
  };
}

/**
 * The titles the app writes, said as what the person did. Keyed by kind, then by the title in
 * lower case. A title that is not here is shown as it is.
 */
const ACTOR_PHRASES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  connection: {
    "connection request": "wants to connect",
    "connection accepted": "accepted your connection request",
  },
  follow: { "new follower": "started following you" },
  message: { "new message": "sent you a message" },
  enquiry: { "new contact": "wrote to your organisation", "vendor request": "sent your organisation a vendor request" },
  application: { "new job application": "applied to your job", "new gig application": "applied to your gig" },
  comment: { "new comment on your post": "commented on your post" },
  reaction: { "someone reacted to your post": "reacted to your post" },
  recommendation: { "new recommendation": "wrote you a recommendation" },
  recommendation_request: { "recommendation requested": "asked you for a recommendation" },
  mention: { "you were named on a project": "named you on a project" },
  org_invite: { "organisation invitation": "invited you to join an organisation" },
  endorsement: { "a skill was endorsed": "endorsed one of your skills" },
};

function normalizeTitle(title: string) {
  let text = title.toLowerCase().replace(/\s+/g, " ").trim();
  while (text.endsWith(".") || text.endsWith("!")) text = text.slice(0, -1).trimEnd();
  return text;
}

/**
 * The headline: the person's name in bold, then what they did. Falls back to the stored title
 * (with the name in bold where the title already names them) when the title is not one the
 * app writes. `carriesName` says whether the name is in it, so the meta line need not repeat it.
 */
export function composeHeadline(
  kind: string,
  title: string,
  actor: Pick<NotificationActor, "name" | "named"> | null,
): { parts: HeadlinePart[]; carriesName: boolean } {
  const text = title.replace(/\s+/g, " ").trim();
  if (!actor) return { parts: [{ text }], carriesName: false };
  const phrase = ACTOR_PHRASES[kind]?.[normalizeTitle(text)];
  if (phrase) return { parts: [{ text: actor.name, strong: true }, { text: ` ${phrase}` }], carriesName: true };
  if (actor.named) {
    const at = text.toLowerCase().indexOf(actor.name.toLowerCase());
    if (at >= 0) {
      const parts: HeadlinePart[] = [
        { text: text.slice(0, at) },
        { text: text.slice(at, at + actor.name.length), strong: true },
        { text: text.slice(at + actor.name.length) },
      ].filter((part) => part.text.length > 0);
      return { parts, carriesName: true };
    }
  }
  const someone = /^someone\b/i.exec(text);
  if (someone) return { parts: [{ text: actor.name, strong: true }, { text: text.slice(someone[0].length) }], carriesName: true };
  return { parts: [{ text }], carriesName: false };
}

/** Bodies that only repeat a headline which already names the person. */
const REPEATING_BODIES: Readonly<Record<string, RegExp>> = {
  connection: /^someone asked to connect\.?$/i,
  recommendation_request: /asked you to write a recommendation\.?$/i,
};

export function notificationBody(kind: string, body: string | null | undefined, headlineNamesActor: boolean): string | null {
  const text = typeof body === "string" ? body.replace(/\s+/g, " ").trim() : "";
  if (!text) return null;
  if (headlineNamesActor && REPEATING_BODIES[kind]?.test(text)) return null;
  return text;
}

type ActionInput = {
  kind: string;
  title: string;
  href: string | null;
  actor: NotificationActor | null;
  context: Pick<InboxContext, "incomingRequests" | "connected" | "following" | "pendingMentionSlugs">;
};

/** A connection row that asks for an answer. "Connection accepted" rows report one instead. */
export function isConnectionRequest(kind: string, title: string): boolean {
  return kind === "connection" && !/accept/i.test(title);
}

function connectionAction({ kind, title, actor, context }: ActionInput): NotificationAction {
  if (!actor || !isConnectionRequest(kind, title)) return null;
  const connectionId = context.incomingRequests?.get(actor.id);
  if (connectionId) return { type: "respond-connection", connectionId, personId: actor.id, personName: actor.name };
  return context.connected.has(actor.id) ? { type: "connected" } : null;
}

function followAction({ actor, context }: ActionInput): NotificationAction {
  // Without the viewer's follows (a failed read) there is no honest answer, so no button.
  if (!actor || !context.following) return null;
  return { type: "follow", personId: actor.id, personName: actor.name, following: context.following.has(actor.id) };
}

/** A link verb when the stored link matches the pattern. */
function linkWhen(href: string | null, pattern: RegExp, label: string): NotificationAction {
  return href && pattern.test(href) ? { type: "link", label } : null;
}

/** The title closeEnquiry gives the note to the other person. A closed request has nothing left to answer. */
export const REQUEST_CLOSED_TITLE = "Request closed";

function mentionAction(href: string | null, context: ActionInput["context"]): NotificationAction {
  const slug = projectSlugFromHref(href);
  if (!slug) return null;
  return { type: "link", label: context.pendingMentionSlugs?.has(slug) ? "Respond" : "Open" };
}

/** What the row offers, from the viewer's real state. Null when there is nothing to do in place. */
export function planNotificationAction(input: ActionInput): NotificationAction {
  const href = safeInternalHref(input.href);
  switch (input.kind) {
    case "connection":
      return connectionAction(input);
    case "follow":
      return followAction(input);
    case "message":
      return linkWhen(href, MESSAGES_HREF, "Reply");
    case "enquiry":
      // A new request waits for an answer; a closed one only opens the conversation to read.
      return linkWhen(href, MESSAGES_HREF, normalizeTitle(input.title) === normalizeTitle(REQUEST_CLOSED_TITLE) ? "View" : "Reply");
    case "application":
      return linkWhen(href, APPLICANTS_HREF, "Review") ?? linkWhen(href, MY_APPLICATIONS_HREF, "View");
    case "recommendation_request":
      return linkWhen(href, PERSON_PAGE_HREF, "Write");
    case "mention":
    case "organisation":
      return mentionAction(href, input.context);
    case "verification":
      return linkWhen(href, OWN_PASSPORT_HREF, "View passport");
    case "opening_alert":
      // A new opening opens it; the daily overflow notice opens the alerts page with every match.
      return linkWhen(href, JOB_ALERTS_HREF, "See matches") ?? linkWhen(href, LISTING_HREF, "View");
    default:
      return null;
  }
}

/**
 * Where tapping the row goes. A request or follower row opens the person's page (who is this?);
 * a recommendation request opens their page at the recommendation form; everything else goes
 * where the notification was written to point.
 */
export function notificationTarget(
  kind: string,
  href: string | null,
  actor: NotificationActor | null,
  action: NotificationAction,
): string | null {
  const safe = safeInternalHref(href);
  if ((kind === "connection" || kind === "follow") && actor) return actor.href;
  if (kind === "recommendation_request" && action?.type === "link" && safe) return `${safe}#recommendations`;
  return safe;
}

const QUOTED_KINDS = new Set(["message", "comment"]);

/** Turns stored rows and the viewer's state into rows ready to draw, in the order given. */
export function buildInboxNotifications(records: readonly NotificationRecord[], context: InboxContext): InboxNotification[] {
  return records.map((record) => {
    const profile =
      record.actorId && record.actorId !== context.viewerId && notificationShowsActor(record.kind, record.href)
        ? context.actors.get(record.actorId)
        : undefined;
    const actor = profile ? notificationActor(profile) : null;
    const { parts, carriesName } = composeHeadline(record.kind, record.title, actor);
    const action = planNotificationAction({ kind: record.kind, title: record.title, href: record.href, actor, context });
    return {
      id: record.id,
      kind: record.kind,
      readAt: record.readAt,
      createdAt: record.createdAt,
      actor,
      headline: parts,
      headlineText: parts.map((part) => part.text).join(""),
      body: notificationBody(record.kind, record.body, carriesName),
      quoted: QUOTED_KINDS.has(record.kind),
      metaName: actor && !carriesName ? actor.name : null,
      target: notificationTarget(record.kind, record.href, actor, action),
      action,
      isRequest: isConnectionRequest(record.kind, record.title),
    };
  });
}

/** Actor ids worth looking up: recorded, not the viewer, and on a kind that shows a person. */
export function actorIdsToLoad(records: readonly NotificationRecord[], viewerId: string): string[] {
  const ids = new Set<string>();
  for (const record of records) {
    if (record.actorId && record.actorId !== viewerId && notificationShowsActor(record.kind, record.href)) ids.add(record.actorId);
  }
  return [...ids];
}
