/**
 * The passport card a member saves on their own phone, to show at a site gate
 * with no signal. Pure: shared by the server action that reads the public card,
 * the save button on /passport and the /offline page.
 *
 * Only what a stranger may see goes on it (name, trade, city if public, photo,
 * handle) plus the link a guard's phone opens to check the passport live. No
 * verification state is stored: a saved "verified" could be stale, so the
 * guard scans the code and sees the live check instead.
 */
import { isDemoRecordId } from "@/lib/domain/demo";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import type { PublicProfile } from "@/lib/types/identity";
import { gateResultPath, isGateHandle } from "@/lib/verify-gate/scan";

/** localStorage key of the saved card. Bump the suffix if the shape ever changes. */
export const OFFLINE_CARD_KEY = "identiti.offline-card.v1";
/** localStorage key of the newest known state of the operator switch for the card (see newerCardSwitch). */
export const CARD_SWITCH_KEY = "identiti.offline-card.switch";

const NAME_MAX = 120;
const TEXT_MAX = 160;
const HANDLE_MAX = 64;
const URL_MAX = 512;
/** A 160 px JPEG is about 10 KB; anything far larger is not ours. */
const PHOTO_MAX = 200_000;
const PHOTO_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

/** What the server returns for the member's own public card. */
export type OfflineCardPayload = {
  handle: string;
  name: string;
  /** Headline, else specialisation, else the title category. */
  role: string | null;
  /** Null when the member shows their location to fewer people than everyone. */
  city: string | null;
  /** Public URL of the passport photo, turned into a small data URL on the phone. */
  photoUrl: string | null;
  /** Demonstration records stay labelled. */
  demo: boolean;
  /** Site path the QR code opens: the gate check, or the public passport when the gate check is off. */
  checkPath: string;
};

export type OfflineCardLoad = { ok: true; card: OfflineCardPayload } | { ok: false; message: string };

/** The card as stored on the phone. */
export type OfflineCard = {
  v: 1;
  handle: string;
  name: string;
  role: string | null;
  city: string | null;
  /** Small JPEG data URL, or null (the monogram shows instead). */
  photo: string | null;
  /** Absolute URL encoded in the QR code. */
  checkUrl: string;
  /** ISO 8601 time the card was saved. */
  savedAt: string;
  demo: boolean;
};

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > max || CONTROL_CHARACTERS.test(text)) return null;
  return text;
}

function cleanHandle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const handle = value.trim();
  if (!handle || handle.length > HANDLE_MAX || /[\s/?#\\]/.test(handle) || CONTROL_CHARACTERS.test(handle)) return null;
  return handle;
}

/** The path a guard's phone opens: the gate check when it is on and the handle fits it, else the public passport. */
export function cardCheckPath(handle: string, gateCheck: boolean): string {
  return gateCheck && isGateHandle(handle) ? gateResultPath(handle) : `/passport/${encodeURIComponent(handle)}`;
}

/**
 * The public card of a profile already passed through the public-viewer
 * privacy rules (applyProfilePrivacy with publicViewer()), so a city the member
 * keeps to connections is already null. Null when there is no name or handle.
 */
export function offlineCardPayload(
  profile: Pick<PublicProfile, "id" | "handle" | "fullName" | "headline" | "specialisation" | "professionalTitle" | "city">,
  options: { gateCheck: boolean; photoUrl: string | null },
): OfflineCardPayload | null {
  const name = cleanText(profile.fullName, NAME_MAX);
  const handle = cleanHandle(profile.handle);
  if (!name || !handle) return null;
  const role =
    cleanText(profile.headline, TEXT_MAX) ??
    cleanText(profile.specialisation, TEXT_MAX) ??
    professionalTitleLabel(profile.professionalTitle) ??
    null;
  const photoUrl = typeof options.photoUrl === "string" && /^https?:\/\//i.test(options.photoUrl) ? options.photoUrl : null;
  return {
    handle,
    name,
    role,
    city: cleanText(profile.city, TEXT_MAX),
    photoUrl,
    demo: isDemoRecordId(profile.id),
    checkPath: cardCheckPath(handle, options.gateCheck),
  };
}

export function isSafePhotoDataUrl(value: unknown): value is string {
  return typeof value === "string" && value.length <= PHOTO_MAX && PHOTO_DATA_URL.test(value);
}

/** An http(s) URL whose path is a gate check or public passport. Anything else is never put in a QR code. */
export function isCardCheckUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > URL_MAX) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password || url.search || url.hash) return false;
  return /^\/(?:verify|passport)\/[^/]+$/.test(url.pathname);
}

/** The card to store, or null if what came back cannot be shown safely. */
export function buildOfflineCard(
  payload: OfflineCardPayload,
  options: { origin: string; savedAt: Date; photo: string | null },
): OfflineCard | null {
  let checkUrl: string;
  try {
    checkUrl = new URL(payload.checkPath, options.origin).toString();
  } catch {
    return null;
  }
  const card: OfflineCard = {
    v: 1,
    handle: payload.handle,
    name: payload.name,
    role: payload.role,
    city: payload.city,
    photo: isSafePhotoDataUrl(options.photo) ? options.photo : null,
    checkUrl,
    savedAt: options.savedAt.toISOString(),
    demo: payload.demo,
  };
  return parseOfflineCard(JSON.stringify(card));
}

/** Read a stored card back. Anything malformed or tampered with reads as no card. */
export function parseOfflineCard(raw: string | null | undefined): OfflineCard | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.v !== 1) return null;
  const handle = cleanHandle(record.handle);
  const name = cleanText(record.name, NAME_MAX);
  if (!handle || !name || !isCardCheckUrl(record.checkUrl)) return null;
  if (typeof record.savedAt !== "string" || Number.isNaN(Date.parse(record.savedAt))) return null;
  const optionalText = (field: unknown) => (field === null || field === undefined ? null : cleanText(field, TEXT_MAX));
  return {
    v: 1,
    handle,
    name,
    role: optionalText(record.role),
    city: optionalText(record.city),
    photo: isSafePhotoDataUrl(record.photo) ? record.photo : null,
    checkUrl: record.checkUrl,
    savedAt: new Date(record.savedAt).toISOString(),
    demo: record.demo === true,
  };
}

/** "22 Dec 2026, 3:42 pm" in the phone's own time zone (or the one given). */
export function formatSavedAt(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

/** The QR link without its scheme, for printing under the code. */
export function displayCheckUrl(checkUrl: string): string {
  return checkUrl.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

/**
 * The operator switch for the card, with the server time it was read.
 *
 * /offline may be a copy the service worker saved days ago, carrying the
 * switch as it was then. Every page the member loads afterwards records the
 * switch with its own (later) time, and the offline page follows whichever
 * reading is newest, so switching the card off reaches phones the next time
 * they load any page.
 */
export type CardSwitch = { on: boolean; at: number };

export function parseCardSwitch(raw: string | null | undefined): CardSwitch | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CardSwitch> | null;
    if (!value || typeof value.on !== "boolean" || typeof value.at !== "number" || !Number.isFinite(value.at)) return null;
    return { on: value.on, at: value.at };
  } catch {
    return null;
  }
}

export function newerCardSwitch(current: CardSwitch, stored: CardSwitch | null): CardSwitch {
  return stored && stored.at > current.at ? stored : current;
}

/** True when `next` should replace what is stored. */
export function shouldStoreCardSwitch(stored: CardSwitch | null, next: CardSwitch): boolean {
  return !stored || next.at > stored.at || (next.at === stored.at && next.on !== stored.on);
}
