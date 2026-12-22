import { passportEditHref, passportSectionHref } from "@/lib/domain/passport-links";
import { passportNextActions, type PassportNextAction } from "@/lib/domain/passport-next";
import { calculatePassportStrength } from "@/lib/domain/passport-strength";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";

/*
 * The member's Today panel (feature profile-member-home): pure rules for the greeting, the
 * passport block and the "Waiting for you" rows. Every number here is counted from rows the
 * loader read (src/lib/data/member-today.ts); nothing is estimated.
 */

/* ------------------------------------------------------------------ Greeting */

const HONORIFICS = new Set(["mr", "mrs", "ms", "miss", "dr", "er", "prof", "shri", "sri", "smt", "kumari"]);

/**
 * The name to greet someone by: the first word of their name that is not a title ("Dr.") or a
 * lone initial ("K."). Null for an account that has no name yet.
 */
export function greetingName(fullName: string | null | undefined): string | null {
  if (!isNamedProfile(fullName)) return null;
  const words = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  const first = words.find((word) => {
    const bare = word.replace(/[.,]+$/, "").toLowerCase();
    return [...bare].length > 1 && !HONORIFICS.has(bare);
  });
  return (first ?? words[0] ?? "").replace(/[,]+$/, "") || null;
}

/* ------------------------------------------------------------------ Passport */

export type PassportCounts = {
  skillCount: number;
  projectCount: number;
  experienceCount: number;
  /** Public credentials, as the passport counts them. */
  credentialCount: number;
  educationCount: number;
};

export type BuildStepId = "photo" | "role" | "skill";

export type BuildStep = {
  id: BuildStepId;
  title: string;
  why: string;
  /** Opens the edit window itself, not a page that only mentions it. */
  href: string;
  done: boolean;
};

/** The three basics of a new passport, in the order they are best added. */
export function buildPassportSteps(input: { hasPhoto: boolean; experienceCount: number; skillCount: number }): BuildStep[] {
  return [
    {
      id: "photo",
      title: "Add your photo",
      why: "A clear photo of your face lets site teams and clients know it is you.",
      href: passportEditHref("photo"),
      done: input.hasPhoto,
    },
    {
      id: "role",
      title: "Add your first role",
      why: "Where you work or worked, and what you did there.",
      href: passportEditHref("experience"),
      done: input.experienceCount > 0,
    },
    {
      id: "skill",
      title: "Add your first skill",
      why: "The trade or skill people search for when they need someone.",
      href: passportEditHref("skill"),
      done: input.skillCount > 0,
    },
  ];
}

export type TodayPassport = {
  /** Share of scored passport sections that hold something, 0 to 100 (calculatePassportStrength). */
  completeness: number;
  /** Scored sections that hold something, and how many sections are scored. */
  filled: number;
  scored: number;
  /** Photo, first role and first skill. Set while any of the three is missing, else null. */
  steps: BuildStep[] | null;
  /** Nothing on the passport yet: no photo, role, skill, project or credential. */
  brandNew: boolean;
  /** Up to three edits, each opening its edit window. Empty while the build steps show. */
  next: PassportNextAction[];
};

/** Sections calculatePassportStrength leaves out of the percentage. */
const UNSCORED = new Set(["education", "references"]);

export function todayPassport(input: {
  profile: {
    fullName: string;
    avatarPath: string | null;
    headline: string | null;
    city: string | null;
    identityVerified: boolean;
    employmentVerified: boolean;
  };
  counts: PassportCounts;
}): TodayPassport {
  const { profile, counts } = input;
  const strength = calculatePassportStrength({
    identityVerified: profile.identityVerified,
    employmentVerified: profile.employmentVerified,
    skillCount: counts.skillCount,
    publicCredentialCount: counts.credentialCount,
    projectCount: counts.projectCount,
    // References are not scored, and this panel shows only the scored share.
    recommendationCount: 0,
    hasName: isNamedProfile(profile.fullName),
    hasPhoto: Boolean(profile.avatarPath),
    hasHeadline: Boolean(profile.headline),
    hasLocation: Boolean(profile.city),
    experienceCount: counts.experienceCount,
    educationCount: counts.educationCount,
  });
  const scoredParts = strength.components.filter((part) => !UNSCORED.has(part.id));
  const steps = buildPassportSteps({
    hasPhoto: Boolean(profile.avatarPath),
    experienceCount: counts.experienceCount,
    skillCount: counts.skillCount,
  });
  const building = steps.some((step) => !step.done);
  return {
    completeness: Math.max(0, Math.min(100, Math.round(strength.completeness))),
    filled: scoredParts.filter((part) => part.complete).length,
    scored: scoredParts.length,
    steps: building ? steps : null,
    brandNew: steps.every((step) => !step.done) && counts.projectCount === 0 && counts.credentialCount === 0,
    next: building
      ? []
      : passportNextActions({
          profile,
          skillCount: counts.skillCount,
          projectCount: counts.projectCount,
          experienceCount: counts.experienceCount,
          credentialCount: counts.credentialCount,
          educationCount: counts.educationCount,
        }).slice(0, 3),
  };
}

/* ------------------------------------------------------------- Waiting for you */

export type WaitingKind =
  | "connections"
  | "messages"
  | "recommendations"
  | "mentions"
  | "invites"
  | "applicants"
  | "applications"
  | "check-results"
  | "checks";

/** One named thing in a row's detail line. `id` is the record behind it, for the Demo label. */
export type WaitingItem = { id: string | null; label: string };

export type WaitingRow = {
  kind: WaitingKind;
  title: string;
  /** The first few names or titles behind the count. */
  items: WaitingItem[];
  /** How many more are counted but not named. */
  more: number;
  /** Where the item is answered. */
  href: string;
  /** Notifications that this row stands for, marked read when the member opens it. */
  markRead: string[];
};

export type TodayPerson = { id: string; name: string };

export type TodayNotice = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  createdAt: string;
};

export type TodayCheck = { id: string; kind: string; status: string; createdAt: string };

export type UnreadConversations = {
  /** Conversations with at least one unread message from someone else. */
  conversations: number;
  messages: number;
  /** The latest senders, newest first. */
  people: TodayPerson[];
  /** Set when exactly one conversation is unread: the row opens it directly. */
  conversationId: string | null;
};

export type WaitingInput = {
  connectionRequests: TodayPerson[];
  recommendationRequests: TodayPerson[];
  unread: UnreadConversations | null;
  mentions: { projectId: string; projectName: string; organisationName: string | null }[];
  invites: { organisationId: string; name: string }[];
  /** Unread application and verification notifications, newest first. */
  notices: TodayNotice[];
  checks: TodayCheck[];
  /** People the member blocked: never put in front of them as something to answer. */
  blockedIds?: readonly string[];
};

/**
 * Lists the loaders cut off at. A count that reaches one is shown as "20+", because the rows
 * past it were never read.
 */
export const WAITING_CAPS = {
  /** listIncomingRecommendationRequests reads 20. */
  recommendationRequests: 20,
  /** listPendingProjectMentions returns 20. */
  mentions: 20,
  /** loadTodayNotices in src/lib/data/member-today.ts reads 30. */
  notices: 30,
} as const;

/** Names shown in a row before "and N more". */
const SHOWN = 2;

export const CHECK_LABEL: Readonly<Record<string, string>> = {
  identity: "Identity check",
  employment: "Employment check",
  trade: "Trade check",
  skill: "Skill check",
  credential: "Credential check",
  project: "Project check",
};

export function countLabel(count: number, cap?: number): string {
  return cap !== undefined && count >= cap ? `${cap}+` : String(count);
}

function counted(count: number, one: string, many: string, cap?: number): string {
  return `${countLabel(count, cap)} ${count === 1 ? one : many}`;
}

function named(items: WaitingItem[], total = items.length): Pick<WaitingRow, "items" | "more"> {
  const shown = items.slice(0, SHOWN);
  return { items: shown, more: Math.max(0, total - shown.length) };
}

const APPLICANTS_HREF = /^\/(?:jobs|gigs)\/[^/?#\s]+\/applications$/;

/**
 * Sorts unread notifications into what the panel shows: status changes on the member's own
 * applications (they link to /applications), new applicants on an opening the member's
 * organisation posted (they link to that opening's applications), and results of checks the
 * member asked for. Anything else stays in /notifications.
 */
export function sortTodayNotices(notices: readonly TodayNotice[]) {
  const applicationUpdates: TodayNotice[] = [];
  const applicants: TodayNotice[] = [];
  const checkResults: TodayNotice[] = [];
  for (const notice of notices) {
    if (notice.kind === "application" && notice.href === "/applications") applicationUpdates.push(notice);
    else if (notice.kind === "application" && notice.href && APPLICANTS_HREF.test(notice.href)) applicants.push(notice);
    else if (notice.kind === "verification") checkResults.push(notice);
  }
  return { applicationUpdates, applicants, checkResults };
}

/** "12 Dec", in India time. Null for a date that cannot be read. */
export function shortDay(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

/** A notification as one line: its body, else its title, without the closing full stop. */
function noticeText(notice: TodayNotice): string {
  return (notice.body?.trim() || notice.title.trim()).replace(/\.+$/, "");
}

function distinct(items: WaitingItem[]): WaitingItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The rows of "Waiting for you", most pressing first: people waiting on an answer, then what
 * changed since the member last looked, then checks still in review. A row with nothing in it
 * is left out, never shown as a zero.
 */
export function buildWaitingRows(input: WaitingInput): WaitingRow[] {
  const blocked = new Set(input.blockedIds ?? []);
  const unblocked = (people: TodayPerson[]) => people.filter((person) => !blocked.has(person.id));
  const asItems = (people: TodayPerson[]) => people.map((person) => ({ id: person.id, label: person.name }));
  const rows: WaitingRow[] = [];

  const requests = unblocked(input.connectionRequests);
  if (requests.length > 0) {
    rows.push({
      kind: "connections",
      title: counted(requests.length, "connection request", "connection requests"),
      ...named(asItems(requests)),
      href: "/network?tab=pending",
      markRead: [],
    });
  }

  const unread = input.unread;
  if (unread && unread.conversations > 0) {
    const senders = asItems(unblocked(unread.people));
    rows.push({
      kind: "messages",
      title: counted(unread.conversations, "unread conversation", "unread conversations"),
      ...(senders.length > 0
        ? { items: senders.slice(0, SHOWN), more: Math.max(0, unread.conversations - Math.min(SHOWN, senders.length)) }
        : { items: [{ id: null, label: counted(unread.messages, "unread message", "unread messages") }], more: 0 }),
      href: unread.conversationId ? `/messages?c=${encodeURIComponent(unread.conversationId)}` : "/messages",
      markRead: [],
    });
  }

  const asked = unblocked(input.recommendationRequests);
  if (asked.length > 0) {
    rows.push({
      kind: "recommendations",
      title: counted(asked.length, "recommendation request", "recommendation requests", WAITING_CAPS.recommendationRequests),
      ...named(asItems(asked)),
      href: passportSectionHref("references"),
      markRead: [],
    });
  }

  if (input.mentions.length > 0) {
    rows.push({
      kind: "mentions",
      title: counted(input.mentions.length, "project to confirm", "projects to confirm", WAITING_CAPS.mentions),
      ...named(
        input.mentions.map((mention) => ({
          id: mention.projectId,
          label: mention.organisationName ? `${mention.projectName} (${mention.organisationName})` : mention.projectName,
        })),
      ),
      href: passportSectionHref("projects"),
      markRead: [],
    });
  }

  if (input.invites.length > 0) {
    rows.push({
      kind: "invites",
      title: counted(input.invites.length, "team invite", "team invites"),
      ...named(input.invites.map((invite) => ({ id: invite.organisationId, label: invite.name }))),
      href: "/network?tab=invites",
      markRead: [],
    });
  }

  const noticesCapped = input.notices.length >= WAITING_CAPS.notices ? WAITING_CAPS.notices : undefined;
  const { applicationUpdates, applicants, checkResults } = sortTodayNotices(input.notices);

  if (applicants.length > 0) {
    // The newest opening with new applicants; its notifications are the ones this row answers.
    const href = applicants[0]!.href!;
    rows.push({
      kind: "applicants",
      title: counted(applicants.length, "new applicant", "new applicants", noticesCapped),
      ...named(distinct(applicants.map((notice) => ({ id: null, label: noticeText(notice) })))),
      href,
      markRead: applicants.filter((notice) => notice.href === href).map((notice) => notice.id),
    });
  }

  if (applicationUpdates.length > 0) {
    rows.push({
      kind: "applications",
      title: counted(applicationUpdates.length, "application update", "application updates", noticesCapped),
      ...named(distinct(applicationUpdates.map((notice) => ({ id: null, label: noticeText(notice) })))),
      href: "/applications",
      markRead: applicationUpdates.map((notice) => notice.id),
    });
  }

  if (checkResults.length > 0) {
    rows.push({
      kind: "check-results",
      title: counted(checkResults.length, "check result", "check results", noticesCapped),
      ...named(distinct(checkResults.map((notice) => ({ id: null, label: notice.title.trim() })))),
      href: passportSectionHref("identity"),
      markRead: checkResults.map((notice) => notice.id),
    });
  }

  const pending = input.checks.filter((check) => check.status === "pending");
  if (pending.length > 0) {
    const label = (check: TodayCheck) => CHECK_LABEL[check.kind] ?? "Check";
    const only = pending.length === 1 ? pending[0]! : null;
    const onlyDay = only ? shortDay(only.createdAt) : null;
    rows.push({
      kind: "checks",
      title: only ? `${label(only)} in review` : `${pending.length} checks in review`,
      ...(only
        ? { items: onlyDay ? [{ id: null, label: `Asked ${onlyDay}` }] : [], more: 0 }
        : named(
            pending.map((check) => {
              const day = shortDay(check.createdAt);
              return { id: null, label: day ? `${label(check)}, asked ${day}` : label(check) };
            }),
          )),
      href: passportSectionHref("identity"),
      markRead: [],
    });
  }

  return rows;
}
