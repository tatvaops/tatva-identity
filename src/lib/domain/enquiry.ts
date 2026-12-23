import { z } from "zod";
import { isDemoRecordId } from "@/lib/domain/demo";

/**
 * Enquiries: callback, site-visit and details requests to an organisation or to
 * a professional or gig worker.
 *
 * Plain functions and copy, shared by the request sheet, the server actions,
 * the loaders and the pages. A request is delivered as an ordinary message;
 * once supabase/migrations/20261223100000_enquiries.sql is applied it is also
 * a row with a status (New, Replied, Closed). The database function
 * create_enquiry is the security boundary; everything here only validates
 * early and words things plainly.
 *
 * A request is never a quote or a booking: those belong to Tatva Vertex.
 */

/* ---------------------------------------------------------------- switches */

/** Structured requests, the enquiry list, request cards and open-request state. */
export const ENQUIRIES_FEATURE = "company-enquiries";
/** The public "Usually replies within …" line. Needs the enquiries table too. */
export const REPLY_TIME_FEATURE = "company-reply-time";
/** "Request a callback" on professional and gig-worker pages. Needs ENQUIRIES_FEATURE too. */
export const PERSON_CALLBACK_FEATURE = "posting-pro-callback";
export const ENQUIRIES_TABLE = "enquiries";
export const ENQUIRIES_PATH = "/enquiries";
/** ?enquire=1 reopens the request sheet after sign-in (primary button only). */
export const ENQUIRE_PARAM = "enquire";

/* ------------------------------------------------------------------ limits */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Per-person limits, checked on the server by sendEnquiry and closeEnquiry
 * (src/lib/actions/enquiries.ts) before anything is sent. They live here only:
 * ACTION_LIMITS (src/lib/actions/action-guards.ts) does not list them yet.
 */
export const ENQUIRY_LIMITS = {
  send: { max: 5, windowMs: 10 * MINUTE },
  daily: { max: 30, windowMs: DAY },
  /** Per person and target. */
  perTarget: { max: 3, windowMs: DAY },
  close: { max: 30, windowMs: HOUR },
} as const satisfies Record<string, { max: number; windowMs: number }>;

/* ----------------------------------------------------------------- choices */

export const ENQUIRY_ASKS = ["callback", "site_visit", "details"] as const;
export type EnquiryAsk = (typeof ENQUIRY_ASKS)[number];

export const ENQUIRY_TIMINGS = ["this_week", "this_month", "within_3_months", "flexible"] as const;
export type EnquiryTiming = (typeof ENQUIRY_TIMINGS)[number];

export const ENQUIRY_BUDGETS = ["under_50k", "50k_2l", "2l_10l", "10l_50l", "over_50l"] as const;
export type EnquiryBudget = (typeof ENQUIRY_BUDGETS)[number];

export const ENQUIRY_REPLY_VIA = ["identiti", "call", "whatsapp"] as const;
export type EnquiryReplyVia = (typeof ENQUIRY_REPLY_VIA)[number];

export const ENQUIRY_STATUSES = ["new", "replied", "closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export type EnquiryTargetKind = "organisation" | "profile";
export type EnquiryTarget = Readonly<{ kind: EnquiryTargetKind; id: string }>;

export const ASK_COPY: Readonly<Record<EnquiryAsk, { label: string; prefix: string; noun: string }>> = {
  callback: { label: "Call me back", prefix: "Callback request: ", noun: "callback request" },
  site_visit: { label: "Visit my site", prefix: "Site visit request: ", noun: "site visit request" },
  details: { label: "Send details", prefix: "Details request: ", noun: "request for details" },
};

export const TIMING_LABELS: Readonly<Record<EnquiryTiming, string>> = {
  this_week: "This week",
  this_month: "This month",
  within_3_months: "In 1–3 months",
  flexible: "Flexible",
};

export const BUDGET_LABELS: Readonly<Record<EnquiryBudget, string>> = {
  under_50k: "Under ₹50,000",
  "50k_2l": "₹50,000–2 lakh",
  "2l_10l": "₹2–10 lakh",
  "10l_50l": "₹10–50 lakh",
  over_50l: "Above ₹50 lakh",
};

export const REPLY_VIA_LABELS: Readonly<Record<EnquiryReplyVia, string>> = {
  identiti: "Message on IDENTITI",
  call: "Phone call",
  whatsapp: "WhatsApp",
};

export const STATUS_LABELS: Readonly<Record<EnquiryStatus, string>> = {
  new: "New",
  replied: "Replied",
  closed: "Closed",
};

/** First-line prefixes of request messages, the earlier free-text ones included (operators list them all). */
export const ENQUIRY_MESSAGE_PREFIXES: readonly string[] = [
  ASK_COPY.callback.prefix,
  ASK_COPY.site_visit.prefix,
  ASK_COPY.details.prefix,
  "Vendor request: ",
  "Contact: ",
];

/**
 * A message as the people in the thread read it. The free-text contact form (submitVendorContact)
 * stores "Contact: " or "Vendor request: " in front of the note so Admin → Contacts can list it;
 * the thread already says it is an enquiry, so that label is left off on screen. Enquiry threads
 * only, where the form writes: anywhere else a message starting "Contact: " is the sender's own
 * words. The structured asks ("Callback request: …") keep their label: it says what was asked.
 */
export function enquiryDisplayBody(body: string, kind: string | null | undefined): string {
  return kind === "enquiry" ? body.replace(/^(?:Contact|Vendor request): /, "") : body;
}

export function isEnquiryAsk(value: unknown): value is EnquiryAsk {
  return typeof value === "string" && (ENQUIRY_ASKS as readonly string[]).includes(value);
}

export function isEnquiryStatus(value: unknown): value is EnquiryStatus {
  return typeof value === "string" && (ENQUIRY_STATUSES as readonly string[]).includes(value);
}

export function isEnquiryTiming(value: unknown): value is EnquiryTiming {
  return typeof value === "string" && (ENQUIRY_TIMINGS as readonly string[]).includes(value);
}

export function isEnquiryBudget(value: unknown): value is EnquiryBudget {
  return typeof value === "string" && (ENQUIRY_BUDGETS as readonly string[]).includes(value);
}

export function isEnquiryReplyVia(value: unknown): value is EnquiryReplyVia {
  return typeof value === "string" && (ENQUIRY_REPLY_VIA as readonly string[]).includes(value);
}

/* -------------------------------------------------------------------- copy */

export const NOT_A_QUOTE = "A request is not a quote or a booking. Quotes and hiring happen in Tatva Vertex.";
export const DEMO_REQUESTS_NOTE = "Demo page: requests are not delivered.";
export const REQUESTS_BLOCKED = "Requests are not available with this person.";
export const REQUESTS_RATE_LIMITED = "Too many requests in a short time. Try again in a few minutes.";
export const REQUESTS_DAILY_LIMITED = `You have sent the ${ENQUIRY_LIMITS.daily.max} requests allowed today. Try again tomorrow.`;
export const REQUESTS_TARGET_LIMITED = `You have sent ${ENQUIRY_LIMITS.perTarget.max} requests to this page today. Carry on in Messages, or try again tomorrow.`;
export const REQUEST_FAILED = "Couldn't send that request. Check your connection and try again.";
export const REPLY_TIME_HINT =
  "At least half of the requests sent on IDENTITI in the last 90 days got a first reply within this time. Calls outside IDENTITI are not counted.";

/** Said instead of creating a conversation nobody can read. */
export function noRecipientMessage(name: string) {
  return `No one at ${name} receives requests on IDENTITI yet. Use the phone or email on their page.`;
}

/** "Request sent to Aurum Habitat" */
export function sentToast(name: string) {
  return `Request sent to ${name}`;
}

/* ------------------------------------------------------------------ fields */

export const NEED_MIN = 3;
export const NEED_MAX = 160;
export const CITY_MIN = 2;
export const CITY_MAX = 80;
export const NOTE_MAX = 1000;
/** Room for "+91 98450-12345" and the like; the number itself is checked by normaliseMobile. */
export const PHONE_INPUT_MAX = 24;

const ID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A mobile number as +<country><number>, or null. An Indian mobile (10 digits
 * starting 6 to 9) may come with 0, 91 or +91 in front and with spaces, dots or
 * dashes; an explicit international number (+ or 00) keeps its own country code
 * and needs 8 to 15 digits. Landlines and short numbers give null.
 */
export function normaliseMobile(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > PHONE_INPUT_MAX) return null;
  if (!/^\+?[\d\s().-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, "");
  const international = value.startsWith("+") ? digits : digits.startsWith("00") ? digits.slice(2) : null;
  if (international !== null) {
    if (international.startsWith("91")) return /^91[6-9]\d{9}$/.test(international) ? `+${international}` : null;
    return /^[1-9]\d{7,14}$/.test(international) ? `+${international}` : null;
  }
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}

/** "+91 98450 12345" for an Indian mobile; any other number as stored. */
export function formatMobile(e164: string): string {
  const india = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return india ? `+91 ${india[1]} ${india[2]}` : e164;
}

type CrossFields = Readonly<{ ask: EnquiryAsk; city: string; replyVia: EnquiryReplyVia; phone: string }>;

/** Rules that need more than one field: a site visit needs a place, a call or WhatsApp needs a mobile. */
export function enquiryFieldIssues(value: CrossFields): Array<{ path: "city" | "phone"; message: string }> {
  const issues: Array<{ path: "city" | "phone"; message: string }> = [];
  const city = value.city.trim();
  if (value.ask === "site_visit" && city.length < CITY_MIN) {
    issues.push({ path: "city", message: "Add where the site is, for example Whitefield, Bengaluru." });
  } else if (city.length > 0 && city.length < CITY_MIN) {
    issues.push({ path: "city", message: "Add the town or area." });
  }
  if (value.replyVia !== "identiti" && !normaliseMobile(value.phone)) {
    issues.push({
      path: "phone",
      message: value.phone.trim()
        ? "Enter a 10-digit mobile number, or a number starting with +."
        : value.replyVia === "call"
          ? "Add the mobile number they should call."
          : "Add your WhatsApp number.",
    });
  }
  return issues;
}

const formShape = {
  ask: z.enum(ENQUIRY_ASKS, { message: "Choose what you are asking for." }),
  need: z
    .string()
    .trim()
    .min(NEED_MIN, "Say in a few words what you need.")
    .max(NEED_MAX, `Keep this to ${NEED_MAX} characters.`),
  city: z.string().trim().max(CITY_MAX, `Keep the place to ${CITY_MAX} characters.`),
  timing: z.enum(ENQUIRY_TIMINGS, { message: "Choose when you need it." }),
  budget: z.union([z.enum(ENQUIRY_BUDGETS), z.literal("")]),
  replyVia: z.enum(ENQUIRY_REPLY_VIA, { message: "Choose how they should reach you." }),
  phone: z.string().trim().max(PHONE_INPUT_MAX, "Enter one mobile number."),
  note: z.string().trim().max(NOTE_MAX, "Keep the note to 1,000 characters."),
};

/** The sheet's fields, for the form resolver. */
export const enquiryFormSchema = z.object(formShape).superRefine((value, context) => {
  for (const issue of enquiryFieldIssues(value)) {
    context.addIssue({ code: "custom", path: [issue.path], message: issue.message });
  }
});

export type EnquiryFormValues = z.input<typeof enquiryFormSchema>;

/** What the sheet sends: the fields, the target and the published service, product or person service it came from. */
export const enquiryInputSchema = z
  .object({
    target: z.object({ kind: z.enum(["organisation", "profile"]), id: z.string().regex(ID_SHAPE) }),
    serviceId: z.string().regex(ID_SHAPE).nullish(),
    productId: z.string().regex(ID_SHAPE).nullish(),
    profileServiceId: z.string().regex(ID_SHAPE).nullish(),
    ...formShape,
  })
  .superRefine((value, context) => {
    for (const issue of enquiryFieldIssues(value)) {
      context.addIssue({ code: "custom", path: [issue.path], message: issue.message });
    }
  });

export type EnquiryInput = z.input<typeof enquiryInputSchema>;
export type ParsedEnquiry = z.output<typeof enquiryInputSchema>;

export type ParseResult = { ok: true; value: ParsedEnquiry & { mobile: string | null } } | { ok: false; error: string };

/** Validates what the browser sent. The mobile is normalised, and dropped when the reply is on IDENTITI. */
export function parseEnquiryInput(input: unknown): ParseResult {
  const parsed = enquiryInputSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const first = issue?.path[0];
    const message =
      first === "target" || first === "serviceId" || first === "productId" || first === "profileServiceId"
        ? "That page is no longer available."
        : issue?.message;
    return { ok: false, error: message || "Check the request and try again." };
  }
  const value = parsed.data;
  const mobile = value.replyVia === "identiti" ? null : normaliseMobile(value.phone);
  return { ok: true, value: { ...value, mobile } };
}

/* ---------------------------------------------------------------- messages */

/** One line, with runs of spaces and line breaks folded. */
function oneLine(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export type EnquiryMessageInput = Readonly<{
  ask: EnquiryAsk;
  need: string;
  city?: string | null;
  timing: EnquiryTiming;
  budget?: EnquiryBudget | "" | null;
  replyVia: EnquiryReplyVia;
  /** Normalised (+91…). Only used for a call or WhatsApp. */
  mobile?: string | null;
  note?: string | null;
}>;

function reachLine(replyVia: EnquiryReplyVia, mobile: string | null | undefined) {
  if (replyVia === "identiti" || !mobile) return REPLY_VIA_LABELS[replyVia];
  return `${REPLY_VIA_LABELS[replyVia]} on ${formatMobile(mobile)}`;
}

/**
 * The first message of a request, exactly as the other person reads it:
 * what is asked, where, when, the budget band when given, how to reach the
 * buyer when it is a call or WhatsApp (with the number; a reply in Messages
 * needs no line), the note, and that it is not a quote or a booking.
 */
export function formatEnquiryMessage(input: EnquiryMessageInput): string {
  const lines = [`${ASK_COPY[input.ask].prefix}${oneLine(input.need)}`];
  const city = oneLine(input.city);
  if (city) lines.push(`Where: ${city}`);
  lines.push(`When: ${TIMING_LABELS[input.timing]}`);
  if (input.budget) lines.push(`Budget: ${BUDGET_LABELS[input.budget]}`);
  if (input.replyVia !== "identiti") lines.push(`Reach me by: ${reachLine(input.replyVia, input.mobile)}`);
  const note = (input.note ?? "").trim();
  if (note) lines.push(`Note: ${note}`);
  lines.push("Not a quote or a booking.");
  return lines.join("\n");
}

const PHONE_RUN = /\+?\d[\d\s().-]{6,}\d/g;

/** Hides phone numbers in text shown to anyone but the two people involved (notifications, operator previews). */
export function maskPhones(text: string): string {
  return text.replace(PHONE_RUN, (match) => {
    const digits = match.replace(/\D/g, "").length;
    return digits >= 10 || (match.startsWith("+") && digits >= 8) ? "[number hidden]" : match;
  });
}

function clip(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

/** The notification title: "New callback request · Aurum Habitat". */
export function enquiryNotificationTitle(ask: EnquiryAsk, targetName: string | null): string {
  const noun = ASK_COPY[ask].noun;
  const title = `New ${noun}`;
  return targetName ? `${title} · ${clip(oneLine(targetName), 60)}` : title;
}

/** What a request is about, for a notification: one line, at most 80 characters, never a phone number. */
export function enquiryNeedLine(need: string | null | undefined): string {
  return clip(maskPhones(oneLine(need)), 80);
}

/** The notification body: "Rohan Mehta: Modular kitchen · Whitefield, Bengaluru · This month". Never a phone number. */
export function enquirySummary(input: Readonly<{ senderName: string | null; need: string; city?: string | null; timing: EnquiryTiming }>) {
  const parts = [enquiryNeedLine(input.need), clip(maskPhones(oneLine(input.city)), 60), TIMING_LABELS[input.timing]].filter(Boolean);
  const name = oneLine(input.senderName) || "Someone";
  return `${name}: ${parts.join(" · ")}`;
}

/* --------------------------------------------------------------- reply time */

const HOUR_S = 3600;
const DAY_S = 24 * HOUR_S;

/** "within a day" from a median in seconds; null past a week or without a figure. */
export function replyTimeBucket(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds <= HOUR_S) return "within an hour";
  if (seconds <= 6 * HOUR_S) return "within a few hours";
  if (seconds <= DAY_S) return "within a day";
  if (seconds <= 3 * DAY_S) return "within 3 days";
  if (seconds <= 7 * DAY_S) return "within a week";
  return null;
}

/** "Usually replies within a day", or null. */
export function replyTimeLine(seconds: number | null | undefined): string | null {
  const bucket = replyTimeBucket(seconds);
  return bucket ? `Usually replies ${bucket}` : null;
}

/** "under a minute", "25 min", "3 h", "2 days". */
export function durationLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 60) return "under a minute";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(seconds / HOUR_S);
  if (hours < 48) return `${hours} h`;
  const days = Math.round(seconds / DAY_S);
  return days === 1 ? "1 day" : `${days} days`;
}

/** "Replied in 3 h", or null when either time is missing. */
export function replyDelayLabel(createdAt: string | null | undefined, firstReplyAt: string | null | undefined): string | null {
  if (!createdAt || !firstReplyAt) return null;
  const from = Date.parse(createdAt);
  const to = Date.parse(firstReplyAt);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return `Replied in ${durationLabel(Math.max(0, (to - from) / 1000))}`;
}

export type EnquiryFacets = Readonly<{ all: number; new: number; replied: number; closed: number }>;

/** Real counts by status, from the rows a list holds. */
export function enquiryFacets(rows: ReadonlyArray<{ status: string }>): EnquiryFacets {
  let fresh = 0;
  let replied = 0;
  let closed = 0;
  for (const row of rows) {
    if (row.status === "new") fresh += 1;
    else if (row.status === "replied") replied += 1;
    else if (row.status === "closed") closed += 1;
  }
  return { all: rows.length, new: fresh, replied, closed };
}

/** Requests that count toward a reply time: the window, the fresh-request grace and the minimum sample. */
export const REPLY_WINDOW_DAYS = 90;
export const REPLY_GRACE_DAYS = 7;
export const REPLY_MIN_SAMPLE = 5;

export type ReplySample = Readonly<{
  id: string;
  senderId: string;
  createdAt: string;
  firstReplyAt: string | null;
  closedBy: string | null;
}>;

/**
 * The median seconds to a first reply, by the same rules as the database's
 * enquiry_reply_median: each buyer's first request in the last 90 days;
 * unanswered ones count as no reply once they are 7 days old; ones the buyer
 * closed before any reply do not count; at least 5 must qualify, and at least
 * half must have been answered, or there is no figure.
 */
export function ownerReplyMedian(rows: ReadonlyArray<ReplySample>, now: number = Date.now()): number | null {
  const windowStart = now - REPLY_WINDOW_DAYS * DAY;
  const firsts = new Map<string, { created: number; row: ReplySample }>();
  for (const row of rows) {
    const created = Date.parse(row.createdAt);
    if (!Number.isFinite(created) || created <= windowStart) continue;
    const previous = firsts.get(row.senderId);
    if (!previous || created < previous.created || (created === previous.created && row.id < previous.row.id)) {
      firsts.set(row.senderId, { created, row });
    }
  }
  const samples: number[] = [];
  for (const { created, row } of firsts.values()) {
    const replied = row.firstReplyAt ? Date.parse(row.firstReplyAt) : Number.NaN;
    if (Number.isFinite(replied)) {
      samples.push(Math.max(0, (replied - created) / 1000));
      continue;
    }
    if (row.closedBy && row.closedBy === row.senderId) continue;
    if (created > now - REPLY_GRACE_DAYS * DAY) continue;
    samples.push(Number.POSITIVE_INFINITY);
  }
  if (samples.length < REPLY_MIN_SAMPLE) return null;
  samples.sort((a, b) => a - b);
  const median = samples[Math.ceil(samples.length / 2) - 1];
  return Number.isFinite(median) ? Math.round(median) : null;
}

/* ------------------------------------------------------------------ access */

export type EnquiryBlockReason = "demo" | "self" | "staff";

/** Why this viewer gets no request button, or null when they may send one. */
export function enquiryBlockReason(input: Readonly<{
  target: EnquiryTarget;
  viewerId: string | null | undefined;
  /** The viewer works for the organisation (creator, owner, admin, recruiter or member). */
  isStaff?: boolean;
}>): EnquiryBlockReason | null {
  if (isDemoRecordId(input.target.id)) return "demo";
  if (input.target.kind === "profile" && input.viewerId && input.viewerId === input.target.id) return "self";
  if (input.target.kind === "organisation" && input.isStaff) return "staff";
  return null;
}

/** The page's own path with ?enquire=1, so signing in reopens the request sheet. */
export function withEnquireParam(path: string): string {
  const [base, hash = ""] = path.split("#", 2);
  const joined = `${base}${base.includes("?") ? "&" : "?"}${ENQUIRE_PARAM}=1`;
  return hash ? `${joined}#${hash}` : joined;
}

/** Sign-in link for a signed-out visitor; only the page's primary button asks to reopen the sheet. */
export function enquirySignInHref(path: string, primary: boolean): string {
  return `/auth/sign-in?next=${encodeURIComponent(primary ? withEnquireParam(path) : path)}`;
}
