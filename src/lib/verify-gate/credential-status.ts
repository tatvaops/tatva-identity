/**
 * Credential validity for the site gate check, computed from the real expiry
 * date against "today" in India (Asia/Kolkata). Pure: callers pass the clock.
 *
 * A credential is valid through the whole of its expiry date and expired from
 * the following day, which is how a dated card is read at a gate.
 */

export const GATE_TIME_ZONE = "Asia/Kolkata";

/** Within this many days of expiry the status reads "Expires in N days". */
export const EXPIRING_SOON_DAYS = 60;

export type CredentialValidity =
  | { kind: "no_expiry" }
  | { kind: "valid"; expiresOn: string; daysLeft: number }
  | { kind: "expiring"; expiresOn: string; daysLeft: number }
  | { kind: "expired"; expiresOn: string; daysAgo: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(now: Date) {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: GATE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => formatted.find((part) => part.type === type)?.value ?? "";
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/** Calendar date in India for an instant, as YYYY-MM-DD. */
export function istDateKey(now: Date): string {
  const p = parts(now);
  return `${p.year}-${p.month}-${p.day}`;
}

function dayNumber(key: string): number | null {
  const match = DATE_KEY.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const time = Date.UTC(year, month - 1, day);
  const check = new Date(time);
  // Reject impossible dates such as 2026-02-31 instead of rolling them over.
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return Math.round(time / 86_400_000);
}

/**
 * The expiry as a calendar date. A plain date (the database column type) is
 * used as written; a full timestamp is read as its date in India. Anything
 * unreadable is treated as "no expiry recorded" rather than guessed.
 */
export function expiryDateKey(expiry: string | null | undefined): string | null {
  const value = (expiry ?? "").trim();
  if (!value) return null;
  if (DATE_KEY.test(value)) return dayNumber(value) === null ? null : value;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  return istDateKey(new Date(time));
}

export function credentialValidity(expiry: string | null | undefined, now: Date): CredentialValidity {
  const expiresOn = expiryDateKey(expiry);
  if (!expiresOn) return { kind: "no_expiry" };
  const expiryDay = dayNumber(expiresOn);
  const today = dayNumber(istDateKey(now));
  if (expiryDay === null || today === null) return { kind: "no_expiry" };
  const daysLeft = expiryDay - today;
  if (daysLeft < 0) return { kind: "expired", expiresOn, daysAgo: -daysLeft };
  if (daysLeft <= EXPIRING_SOON_DAYS) return { kind: "expiring", expiresOn, daysLeft };
  return { kind: "valid", expiresOn, daysLeft };
}

/** Short status: Valid / Expires in N days / Expired / No expiry recorded. */
export function credentialValidityLabel(validity: CredentialValidity): string {
  switch (validity.kind) {
    case "no_expiry":
      return "No expiry recorded";
    case "valid":
      return "Valid";
    case "expiring":
      if (validity.daysLeft === 0) return "Expires today";
      return validity.daysLeft === 1 ? "Expires in 1 day" : `Expires in ${validity.daysLeft} days`;
    case "expired":
      return "Expired";
  }
}

/** "12 Mar 2027" for a YYYY-MM-DD key. */
export function formatDateKey(key: string): string {
  const match = DATE_KEY.exec(key);
  if (!match) return key;
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] ?? match[2]} ${match[1]}`;
}

/** Supporting line under the status, built only from the recorded date. */
export function credentialValidityDetail(validity: CredentialValidity): string | null {
  switch (validity.kind) {
    case "no_expiry":
      return null;
    case "valid":
      return `Valid until ${formatDateKey(validity.expiresOn)}`;
    case "expiring":
      return `Expiry date ${formatDateKey(validity.expiresOn)}`;
    case "expired":
      return `Expired on ${formatDateKey(validity.expiresOn)}`;
  }
}

/** "14 Dec 2026, 15:42 IST": 24-hour so it cannot be misread at a glance. */
export function formatCheckedAt(now: Date): string {
  const p = parts(now);
  return `${Number(p.day)} ${MONTHS[Number(p.month) - 1] ?? p.month} ${p.year}, ${p.hour}:${p.minute} IST`;
}
