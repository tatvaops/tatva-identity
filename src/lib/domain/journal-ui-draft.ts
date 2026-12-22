/**
 * Client-side helpers for the site-journal reading and writing UI:
 * the weekly-entry draft kept in localStorage, word counts and the
 * week navigator. Nothing here talks to the server.
 */

export const ENTRY_DRAFT_FIELDS = [
  "week_number",
  "entry_type",
  "title",
  "content",
  "risk_level",
  "tags",
  "location_city",
  "location_region",
] as const;

export type EntryDraftField = (typeof ENTRY_DRAFT_FIELDS)[number];

export type EntryDraftMedia = { type: "image" | "video"; url: string; caption?: string };

export type EntryDraft = {
  fields: Partial<Record<EntryDraftField, string>>;
  media: EntryDraftMedia[];
  savedAt: number;
};

/** Drafts older than this are ignored and cleared. */
export const ENTRY_DRAFT_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30;

/**
 * Storage key for a draft. Pass the signed-in member's id so a draft written
 * on a shared computer is never offered to the next account. The key without
 * a member id is the old, unscoped form and must not be read or written.
 */
export function entryDraftKey(slug: string, userId?: string | null) {
  return userId ? `identiti:journal-entry-draft:${userId}:${slug}` : `identiti:journal-entry-draft:${slug}`;
}

/** Fields that only carry a default value do not make a draft worth keeping. */
const MEANINGFUL_FIELDS: EntryDraftField[] = ["title", "content", "tags", "location_city", "location_region"];

export function isDraftMeaningful(draft: Pick<EntryDraft, "fields" | "media">) {
  if (draft.media.length > 0) return true;
  return MEANINGFUL_FIELDS.some((field) => (draft.fields[field] ?? "").trim().length > 0);
}

function isMedia(value: unknown): value is EntryDraftMedia {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    (item.type === "image" || item.type === "video") &&
    typeof item.url === "string" &&
    item.url.length > 0 &&
    (item.caption === undefined || typeof item.caption === "string")
  );
}

/** Parse a stored draft; anything malformed, empty or stale returns null. */
export function parseEntryDraft(raw: string | null | undefined, now = Date.now()): EntryDraft | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const savedAt = typeof record.savedAt === "number" && Number.isFinite(record.savedAt) ? record.savedAt : null;
  if (savedAt === null || now - savedAt > ENTRY_DRAFT_MAX_AGE_MS) return null;
  const rawFields = record.fields && typeof record.fields === "object" ? (record.fields as Record<string, unknown>) : {};
  const fields: EntryDraft["fields"] = {};
  for (const field of ENTRY_DRAFT_FIELDS) {
    const fieldValue = rawFields[field];
    if (typeof fieldValue === "string") fields[field] = fieldValue.slice(0, 20000);
  }
  const media = Array.isArray(record.media) ? record.media.filter(isMedia).slice(0, 12) : [];
  const draft = { fields, media, savedAt };
  return isDraftMeaningful(draft) ? draft : null;
}

export function serializeEntryDraft(draft: EntryDraft) {
  return JSON.stringify(draft);
}

/** Words separated by whitespace; punctuation-only runs do not count. */
export function countWords(text: string) {
  const words = text.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  return words.length;
}

/** Rough reading time at 220 words a minute, never below one minute for non-empty text. */
export function readingMinutes(words: number) {
  if (!Number.isFinite(words) || words <= 0) return 0;
  return Math.max(1, Math.round(words / 220));
}

export type NavigatorEntry = {
  id: string;
  weekNumber: number;
  title: string;
  riskLevel: "low" | "medium" | "high";
};

export type NavigatorSummary = {
  total: number;
  highRisk: number;
  firstWeek: number | null;
  lastWeek: number | null;
};

export function summarizeEntries(entries: NavigatorEntry[]): NavigatorSummary {
  if (entries.length === 0) return { total: 0, highRisk: 0, firstWeek: null, lastWeek: null };
  const weeks = entries.map((entry) => entry.weekNumber).filter((week) => Number.isFinite(week));
  return {
    total: entries.length,
    highRisk: entries.filter((entry) => entry.riskLevel === "high").length,
    firstWeek: weeks.length ? Math.min(...weeks) : null,
    lastWeek: weeks.length ? Math.max(...weeks) : null,
  };
}

export function entryAnchorId(entryId: string) {
  return `entry-${entryId}`;
}
