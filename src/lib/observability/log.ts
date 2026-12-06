/**
 * Structured, privacy-safe server logging.
 *
 * One JSON object per line on stdout / stderr, which is what Vercel's log
 * viewer and log drains index. Use it wherever a failure would otherwise be
 * swallowed, so operators can tell an OTP provider outage from a database
 * outage from a rate-limit burst without anyone's data ending up in the logs.
 *
 *   logEvent("warn", "otp.send_failed", { provider: "tatva-vision", status: 502 });
 *   logEvent("error", "db.query_failed", { loader: "listJobs", ...errorFields(error) });
 *
 * Rules enforced here, not left to call sites:
 *  - values under sensitive keys (otp, code, token, secret, password, key,
 *    authorization, cookie, session, hash, signature) are replaced;
 *  - phone numbers, e-mail addresses, JWTs and long hex / base64 secrets inside
 *    any string value are masked;
 *  - strings are truncated, and only flat scalar fields are accepted.
 *
 * Event names are dot-separated lowercase (`area.what_happened`). Never pass
 * message bodies, document names, search queries or other user content.
 */

export type LogLevel = "info" | "warn" | "error";
export type LogFields = Record<string, string | number | boolean | null | undefined>;

const SENSITIVE_KEY = /otp|passcode|password|secret|token|authorization|cookie|session|signature|hash|api[_-]?key|private[_-]?key|^key$|^code$/i;
const MAX_VALUE_LENGTH = 300;

const JWT = /\beyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,}\b/g;
const EMAIL = /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g;
// Indian mobile numbers with or without a country prefix, and any other long digit run.
const PHONE = /(?<![\w-])\+?\d[\d\s-]{8,}\d(?![\w-])/g;
const LONG_SECRET = /\b(?:[a-f0-9]{32,}|[A-Za-z0-9+/_-]{40,}={0,2})\b/g;

/** Mask anything in free text that could identify a person or act as a credential. */
export function redactText(value: string): string {
  const masked = value
    .replace(JWT, "[jwt]")
    .replace(EMAIL, "[email]")
    .replace(LONG_SECRET, "[secret]")
    .replace(PHONE, (match) => {
      const digits = match.replace(/\D/g, "");
      return digits.length >= 10 ? `[phone ••${digits.slice(-2)}]` : match;
    });
  return masked.length > MAX_VALUE_LENGTH ? `${masked.slice(0, MAX_VALUE_LENGTH)}…` : masked;
}

export function redactFields(fields: LogFields = {}): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (SENSITIVE_KEY.test(key)) {
      out[key] = value === null || value === "" ? null : "[redacted]";
      continue;
    }
    out[key] = typeof value === "string" ? redactText(value) : value;
  }
  return out;
}

/** Safe description of a thrown value or a Supabase / Postgres error object. */
export function errorFields(error: unknown): LogFields {
  if (error === null || error === undefined) return {};
  if (typeof error === "string") return { error_message: error };
  if (typeof error !== "object") return { error_message: String(error) };
  const source = error as { name?: unknown; code?: unknown; message?: unknown; status?: unknown };
  return {
    error_name: typeof source.name === "string" ? source.name : undefined,
    error_code: typeof source.code === "string" || typeof source.code === "number" ? String(source.code) : undefined,
    error_status: typeof source.status === "number" ? source.status : undefined,
    error_message: typeof source.message === "string" ? source.message : undefined,
  };
}

/** Build the log line without writing it. Exposed for tests. */
export function formatLogLine(level: LogLevel, event: string, fields?: LogFields, now: Date = new Date()): string {
  return JSON.stringify({ ts: now.toISOString(), level, event, ...redactFields(fields) });
}

export function logEvent(level: LogLevel, event: string, fields?: LogFields): void {
  const line = formatLogLine(level, event, fields);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
