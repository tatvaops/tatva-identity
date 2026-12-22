/**
 * Shared guards for member actions: per-person rate limits, duplicate handling
 * and notification de-duplication. Kept out of the "use server" modules so the
 * rules are plain functions with unit tests.
 */

import { CREW_LIMITS } from "@/lib/domain/crew-invites";
import { ENQUIRY_LIMITS } from "@/lib/domain/enquiry";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Per-person limits for actions that write content or notify someone else.
 * Keys are prefixed with the action and the person's id by the caller (the
 * person's IP for the two crew limits marked per IP).
 */
export const ACTION_LIMITS = {
  follow: { max: 60, windowMs: MINUTE },
  react: { max: 60, windowMs: MINUTE },
  save: { max: 120, windowMs: MINUTE },
  blockOrMute: { max: 30, windowMs: MINUTE },
  endorse: { max: 30, windowMs: MINUTE },
  recommend: { max: 10, windowMs: HOUR },
  recommendRequest: { max: 10, windowMs: HOUR },
  connectHourly: { max: 60, windowMs: HOUR },
  conversationStart: { max: 20, windowMs: MINUTE },
  profileWrite: { max: 30, windowMs: MINUTE },
  view: { max: 60, windowMs: MINUTE },
  // Work confirmations by link: making, renewing or withdrawing a link, and answering one.
  confirmAsk: { max: 20, windowMs: HOUR },
  confirmAnswer: { max: 30, windowMs: HOUR },
  // Crew invites (join links). The numbers live with the crew rules in src/lib/domain/crew-invites.ts
  // (client-safe, and pinned by its tests); they are listed here so every action limit reads in one place.
  crewInvite: CREW_LIMITS.invite,
  crewRevoke: CREW_LIMITS.revoke,
  crewJoin: CREW_LIMITS.join,
  /** Per IP. */
  crewJoinIp: CREW_LIMITS.joinIp,
  crewConfirm: CREW_LIMITS.confirm,
  /** Per IP: opening a join link signed out. */
  crewPreview: CREW_LIMITS.preview,
  // Job and gig alerts: saves, pauses and deletes together.
  openingAlert: { max: 20, windowMs: HOUR },
  // Requests from a page (sendEnquiry, closeEnquiry). The numbers live in src/lib/domain/enquiry.ts.
  enquirySend: ENQUIRY_LIMITS.send,
  enquiryDaily: ENQUIRY_LIMITS.daily,
  /** Per person and target. */
  enquiryPerTarget: ENQUIRY_LIMITS.perTarget,
  enquiryClose: ENQUIRY_LIMITS.close,
} as const satisfies Record<string, { max: number; windowMs: number }>;

export type ActionLimitName = keyof typeof ACTION_LIMITS;

/**
 * How long the same person-to-person notification is suppressed after it was
 * sent once (follow, unfollow, follow again; like, unlike, like again).
 */
export const NOTIFY_ONCE_WINDOW_MS = 24 * HOUR;

export function notifyOnceKey(kind: string, actorId: string, targetId: string) {
  return `notify-once:${kind}:${actorId}:${targetId}`;
}

/**
 * True the first time within NOTIFY_ONCE_WINDOW_MS for this actor, kind and
 * target; false afterwards, so toggling an action off and on again does not
 * re-notify. Uses the shared rate-limit store (Redis when configured).
 */
export async function firstNotificationInWindow(
  kind: string,
  actorId: string,
  targetId: string,
  limiter: (opts: { key: string; max: number; windowMs: number }) => Promise<{ ok: boolean }> = defaultLimiter,
) {
  const result = await limiter({ key: notifyOnceKey(kind, actorId, targetId), max: 1, windowMs: NOTIFY_ONCE_WINDOW_MS });
  return result.ok;
}

async function defaultLimiter(opts: { key: string; max: number; windowMs: number }) {
  const { rateLimit } = await import("@/lib/auth/rate-limit");
  return rateLimit(opts);
}

/** Postgres unique violation, as surfaced by PostgREST / supabase-js. */
export function isUniqueViolation(error: { code?: string | null; message?: string | null } | null | undefined) {
  if (!error) return false;
  if (error.code === "23505") return true;
  return /duplicate key value violates unique constraint/i.test(error.message ?? "");
}

/**
 * Whether staff may open a listing conversation with this person: they must
 * have an application on that very listing that they have not withdrawn.
 */
export function applicationAllowsMessaging(application: { status?: string | null } | null | undefined) {
  if (!application) return false;
  return application.status !== "withdrawn";
}
