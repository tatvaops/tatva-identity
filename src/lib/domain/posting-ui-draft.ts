/**
 * Local draft storage for the posting forms. Drafts live only in this
 * browser's localStorage, never on the server. These helpers validate what
 * comes back so a stale or tampered draft cannot put bad values in the form.
 */
import {
  EMPLOYMENT_TYPE_OPTIONS,
  GIG_DURATION_OPTIONS,
  type GigDraft,
  type JobDraft,
} from "@/lib/domain/posting-ui-readiness";

export const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export type StoredDraft<T> = { savedAt: number; values: T };

/**
 * Drafts are private to the person who typed them. Pass the signed-in user id
 * so another account on the same browser is never offered this draft.
 */
export function postingDraftKey(kind: "job" | "gig", id?: string, userId?: string) {
  const owner = userId ? `u-${userId}:` : "";
  return `identiti:posting-draft:v1:${owner}${kind}:${id ?? "new"}`;
}

export function serializeDraft<T>(values: T, now: number): string {
  return JSON.stringify({ savedAt: now, values } satisfies StoredDraft<T>);
}

function readString(record: Record<string, unknown>, key: string, fallback: string) {
  const value = record[key];
  return typeof value === "string" ? value : fallback;
}

export function coerceJobDraft(raw: unknown, fallback: JobDraft): JobDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const type = readString(record, "employmentType", fallback.employmentType);
  return {
    organisationId: readString(record, "organisationId", fallback.organisationId),
    title: readString(record, "title", fallback.title),
    city: readString(record, "city", fallback.city),
    employmentType: EMPLOYMENT_TYPE_OPTIONS.some((option) => option.value === type)
      ? (type as JobDraft["employmentType"])
      : fallback.employmentType,
    experienceLabel: readString(record, "experienceLabel", fallback.experienceLabel),
    salaryLabel: readString(record, "salaryLabel", fallback.salaryLabel),
    skills: readString(record, "skills", fallback.skills),
    description: readString(record, "description", fallback.description),
    responsibilities: readString(record, "responsibilities", fallback.responsibilities),
    requirements: readString(record, "requirements", fallback.requirements),
    easyApply: typeof record.easyApply === "boolean" ? record.easyApply : fallback.easyApply,
  };
}

export function coerceGigDraft(raw: unknown, fallback: GigDraft): GigDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const duration = readString(record, "duration", fallback.duration);
  return {
    organisationId: readString(record, "organisationId", fallback.organisationId),
    title: readString(record, "title", fallback.title),
    siteName: readString(record, "siteName", fallback.siteName),
    trade: readString(record, "trade", fallback.trade),
    shiftLabel: readString(record, "shiftLabel", fallback.shiftLabel),
    payLabel: readString(record, "payLabel", fallback.payLabel),
    startLabel: readString(record, "startLabel", fallback.startLabel),
    seats: readString(record, "seats", fallback.seats),
    duration: GIG_DURATION_OPTIONS.some((option) => option.value === duration)
      ? (duration as GigDraft["duration"])
      : fallback.duration,
    description: readString(record, "description", fallback.description),
    projectId: readString(record, "projectId", fallback.projectId),
    distanceKm: readString(record, "distanceKm", fallback.distanceKm),
  };
}

/**
 * Parses a stored draft. Returns null when it is missing, malformed, too old,
 * or identical to what the form already shows.
 */
export function parseStoredDraft<T>(
  stored: string | null,
  coerce: (raw: unknown) => T | null,
  initial: T,
  now: number,
): StoredDraft<T> | null {
  if (!stored) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const { savedAt, values } = parsed as { savedAt?: unknown; values?: unknown };
  if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
  if (now - savedAt > DRAFT_MAX_AGE_MS || savedAt - now > 60_000) return null;
  const coerced = coerce(values);
  if (!coerced) return null;
  if (sameDraft(coerced, initial)) return null;
  return { savedAt, values: coerced };
}

export function sameDraft<T>(a: T, b: T) {
  return JSON.stringify(a) === JSON.stringify(b);
}
