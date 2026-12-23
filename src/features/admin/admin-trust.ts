/**
 * Pure rules for operator trust decisions. Server actions in src/lib/admin use
 * these to validate input; the database enforces the same rules again in
 * supabase/migrations/20261206160000_operator_console_trust.sql.
 */

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export const EVIDENCE_NOTE_MIN = 10;
export const EVIDENCE_NOTE_MAX = 1000;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/**
 * An evidence note says what the operator checked and against what. It is kept
 * in the operator-only audit log, never on a public page.
 */
export function parseEvidenceNote(raw: unknown): Parsed<string> {
  const value = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (value.length < EVIDENCE_NOTE_MIN) {
    return { ok: false, error: `Write an evidence note (at least ${EVIDENCE_NOTE_MIN} characters): what you checked and against which record.` };
  }
  if (value.length > EVIDENCE_NOTE_MAX) {
    return { ok: false, error: `Keep the evidence note under ${EVIDENCE_NOTE_MAX} characters.` };
  }
  return { ok: true, value };
}

/** Optional free text with a length cap; empty becomes null. */
export function parseOptionalText(raw: unknown, max: number, label: string): Parsed<string | null> {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: true, value: null };
  if (value.length > max) return { ok: false, error: `${label} must be ${max} characters or fewer.` };
  return { ok: true, value };
}

/**
 * Optional public website typed into an operator form. Empty clears it. A bare
 * domain ("www.acme.in") gets https:// in front, the way members' free-text
 * websites are linked on public pages; any other scheme (http, mailto,
 * javascript) and anything that is not a host name is refused.
 */
export function parseOptionalWebsite(raw: unknown): Parsed<string | null> {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: true, value: null };
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (hasScheme && !/^https:\/\//i.test(value)) return { ok: false, error: "Website must start with https://." };
  if (/\s/.test(value)) return { ok: false, error: "Enter a valid https website." };
  try {
    const url = new URL(hasScheme ? value : `https://${value}`);
    const validHost = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname);
    if (url.protocol !== "https:" || url.username || url.password || !validHost) {
      return { ok: false, error: "Enter a valid https website." };
    }
    return { ok: true, value: url.toString() };
  } catch {
    return { ok: false, error: "Enter a valid https website." };
  }
}

/**
 * Parse an optional number typed into an operator form. Empty is null; anything
 * else must be a finite number inside the bounds (and whole when `integer`).
 */
export function parseBoundedNumber(
  raw: unknown,
  options: { min: number; max: number; integer?: boolean; label: string },
): Parsed<number | null> {
  const text = typeof raw === "string" ? raw.trim() : typeof raw === "number" ? String(raw) : "";
  if (!text) return { ok: true, value: null };
  if (!/^-?\d+(\.\d+)?$/.test(text)) return { ok: false, error: `${options.label} must be a number.` };
  const value = Number(text);
  if (!Number.isFinite(value) || value < options.min || value > options.max) {
    return { ok: false, error: `${options.label} must be between ${options.min} and ${options.max}.` };
  }
  if (options.integer && !Number.isInteger(value)) return { ok: false, error: `${options.label} must be a whole number.` };
  return { ok: true, value };
}

/** The only request kinds that map to a real passport flag an operator can set. */
export const PROFILE_CHECK_FLAGS = {
  identity: "identity_verified",
  employment: "employment_verified",
  trade: "trade_verified",
} as const;

export type ProfileCheck = keyof typeof PROFILE_CHECK_FLAGS;

export function isProfileCheck(value: unknown): value is ProfileCheck {
  return value === "identity" || value === "employment" || value === "trade";
}

export function profileFlagForKind(kind: string): (typeof PROFILE_CHECK_FLAGS)[ProfileCheck] | null {
  return isProfileCheck(kind) ? PROFILE_CHECK_FLAGS[kind] : null;
}

export function verificationKindLabel(kind: string): string {
  const labels: Record<string, string> = {
    identity: "Identity",
    employment: "Employment",
    trade: "Trade",
    skill: "Skill",
    credential: "Credential",
    project: "Project",
    tatva: "Tatva",
    gst: "GST check",
    kyc: "KYC check",
  };
  return labels[kind] ?? "Verification";
}

/**
 * Whether the console may approve a request, and why not. Requests for skills,
 * credentials, projects or Tatva have no single passport flag: approving them
 * would change nothing, so the console only lets operators decline them (after
 * acting on the specific record, for example a credential's state).
 */
export function verificationApproval(request: { kind: string; profile_id: string | null }): { approvable: boolean; reason: string | null } {
  if (!request.profile_id) {
    return {
      approvable: false,
      reason: "Organisation requests are not approved here. Record GST or KYC checks with evidence on the organisation page, then decline this request with a note.",
    };
  }
  if (!profileFlagForKind(request.kind)) {
    return {
      approvable: false,
      reason: `${verificationKindLabel(request.kind)} requests have no passport flag to set. Update the specific record (for example a credential's state or a project's verified mark) and then decline this request with a note that says what you did.`,
    };
  }
  return { approvable: true, reason: null };
}

/** Operator-facing text for each refusal the review and organisation-check functions return. */
export function consoleRefusalMessage(reason: string | undefined): string {
  switch (reason) {
    case "not_found":
      return "That record is no longer available.";
    case "not_pending":
      return "This request has already been reviewed. Reload the queue.";
    case "unsupported_kind":
      return "This request type has no passport flag to set. Decline it with a note instead.";
    case "no_profile":
      return "Organisation requests cannot be approved here. Record the check on the organisation page.";
    case "evidence_required":
      return `Write an evidence note (at least ${EVIDENCE_NOTE_MIN} characters) before approving.`;
    case "evidence_too_long":
    case "note_too_long":
      return "The note is too long.";
    case "invalid_gstin":
      return "That GSTIN is not valid. A GSTIN can only be recorded with a GST verification.";
    case "unknown_check":
      return "Choose GST or KYC.";
    case "unchanged":
      return "Nothing to change: the check is already in that state.";
    default:
      return "Could not save that decision. Try again.";
  }
}

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** GSTIN check digit (mod-36 over the first 14 characters). */
export function gstinCheckDigit(first14: string): string {
  let sum = 0;
  for (let index = 0; index < 14; index += 1) {
    const value = GSTIN_CHARS.indexOf(first14[index]);
    const product = value * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36];
}

/**
 * Optional GSTIN entered with a GST check. Stored only in the operator-only
 * verification history, never on the organisation row or a public page.
 */
export function parseGstin(raw: unknown): Parsed<string | null> {
  const value = typeof raw === "string" ? raw.replace(/\s+/g, "").toUpperCase() : "";
  if (!value) return { ok: true, value: null };
  if (!GSTIN_SHAPE.test(value) || gstinCheckDigit(value.slice(0, 14)) !== value[14]) {
    return { ok: false, error: "That GSTIN is not valid. Check the 15 characters, or leave it empty." };
  }
  return { ok: true, value };
}

export type OrganisationCheck = "gst" | "kyc";

export function isOrganisationCheck(value: unknown): value is OrganisationCheck {
  return value === "gst" || value === "kyc";
}

/** Contributor rows the console shows: accepted, or waiting for the person to accept. */
export function contributorState(optedIn: boolean): { label: string; pending: boolean } {
  return optedIn ? { label: "Accepted", pending: false } : { label: "Waiting for the person to accept", pending: true };
}

/**
 * Outcome of one attempt to create a sign-in account from the console. An
 * "already registered" answer is final: the console never adopts or edits an
 * existing account (admin-console-security-04). Any other failure may be
 * retried once with different fields.
 */
export function accountCreationOutcome(attempt: {
  error: { message: string } | null;
  userId: string | null;
}): { status: "created"; id: string } | { status: "exists" } | { status: "retry" } {
  if (!attempt.error && attempt.userId) return { status: "created", id: attempt.userId };
  if (attempt.error && /already|registered|exists/i.test(attempt.error.message)) return { status: "exists" };
  return { status: "retry" };
}
