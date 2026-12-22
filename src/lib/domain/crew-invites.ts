import { z } from "zod";
import { whatsappHref } from "@/lib/domain/company-ui-profile";

/**
 * Crew invites: join links an organisation shares on WhatsApp or as a QR code,
 * its team roster, and "Employer confirmed" roles.
 *
 * Plain functions and copy, shared by the server actions, the loaders and the
 * pages. The database functions (crew_invite_create, _preview, _accept,
 * crew_team_roles, crew_confirm_role) are the security boundary; everything
 * here only validates early and explains their answers in plain words.
 *
 * Dates are written for India with a fixed +05:30 offset and fixed month names,
 * so the server and the browser always print the same text.
 */

/* ------------------------------------------------------------------ token */

/** 24 random bytes as base64url: 32 characters. The database stores only its SHA-256. */
export const CREW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

export function isCrewToken(value: unknown): value is string {
  return typeof value === "string" && CREW_TOKEN_PATTERN.test(value);
}

export function crewJoinPath(token: string): string {
  return `/join/${token}`;
}

/* ------------------------------------------------------------------ limits */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Per-person (and per-IP) limits for crew actions. The database adds its own
 * caps: 20 open links and 40 new links per organisation per day, 5 joins per
 * account per day, and 200 confirmations per organisation per day.
 */
export const CREW_LIMITS = {
  invite: { max: 20, windowMs: HOUR },
  revoke: { max: 30, windowMs: MINUTE },
  join: { max: 10, windowMs: HOUR },
  joinIp: { max: 30, windowMs: HOUR },
  confirm: { max: 60, windowMs: MINUTE },
  preview: { max: 60, windowMs: MINUTE },
} as const satisfies Record<string, { max: number; windowMs: number }>;

/* ------------------------------------------------------------------ choices */

export const CREW_MEMBER_KINDS = ["employee", "contract_professional", "associated_skilled_worker"] as const;
export type CrewMemberKind = (typeof CREW_MEMBER_KINDS)[number];

/** How many people a crew link lets in. */
export const CREW_GROUP_SIZES = [5, 10, 25, 50] as const;
/** How long a crew link works, in days. */
export const CREW_VALID_DAYS = [1, 7, 14, 30] as const;
/** A one-person invite works once, for this many days. */
export const PERSON_INVITE_DAYS = 14;

export const CREW_ROLE_MIN = 2;
export const CREW_ROLE_MAX = 80;
export const CREW_LABEL_MAX = 80;

export function memberKindLabel(kind: string | null | undefined): string {
  switch (kind) {
    case "employee":
      return "Employee";
    case "contract_professional":
      return "Contract professional";
    case "associated_skilled_worker":
      return "Skilled worker on our sites";
    case "leadership":
      return "Leadership";
    default:
      return "Team member";
  }
}

/* ------------------------------------------------------------------ schemas */

const roleTitle = z
  .string()
  .trim()
  .min(CREW_ROLE_MIN, "Add the role, for example Electrician.")
  .max(CREW_ROLE_MAX, `Keep the role to ${CREW_ROLE_MAX} characters.`);

/**
 * A new invite. "person" is one named person: the link works once for 14 days,
 * whatever the form sent. "crew" is a group link with a fixed choice of sizes
 * and validity. The label is the inviter's private note (or the person's name),
 * read only by the organisation's owners and admins.
 */
export const crewInviteSchema = z
  .object({
    organisationId: z.string().uuid("Choose an organisation."),
    mode: z.enum(["person", "crew"]),
    roleTitle,
    memberKind: z.enum(CREW_MEMBER_KINDS, { message: "Choose how they work with you." }),
    label: z.string().trim().max(CREW_LABEL_MAX, `Keep the note to ${CREW_LABEL_MAX} characters.`).optional(),
    maxUses: z.coerce.number().int().optional(),
    validDays: z.coerce.number().int().optional(),
  })
  .superRefine((value, context) => {
    if (value.mode !== "crew") return;
    if (!(CREW_GROUP_SIZES as readonly number[]).includes(value.maxUses ?? Number.NaN)) {
      context.addIssue({ code: "custom", path: ["maxUses"], message: "Choose how many people can join: 5, 10, 25 or 50." });
    }
    if (!(CREW_VALID_DAYS as readonly number[]).includes(value.validDays ?? Number.NaN)) {
      context.addIssue({ code: "custom", path: ["validDays"], message: "Choose how long the link works: 1, 7, 14 or 30 days." });
    }
  })
  .transform((value) => ({
    organisationId: value.organisationId,
    mode: value.mode,
    roleTitle: value.roleTitle,
    memberKind: value.memberKind,
    label: value.label ? value.label : null,
    maxUses: value.mode === "person" ? 1 : (value.maxUses as number),
    validDays: value.mode === "person" ? PERSON_INVITE_DAYS : (value.validDays as number),
  }));

export type CrewInviteInput = z.input<typeof crewInviteSchema>;
export type CrewInvite = z.output<typeof crewInviteSchema>;

const START_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** The earliest start month the join form offers. */
export const EARLIEST_START_YEAR = 1960;

/** "2026-12" for the month it is now in India. */
export function currentIstMonth(now: Date | number = Date.now()): string {
  const parts = istParts(now);
  if (!parts) return "";
  return `${parts.year}-${String(parts.month + 1).padStart(2, "0")}`;
}

/** True for a "YYYY-MM" month after the current month in India. */
export function isFutureMonth(month: string, now: Date | number = Date.now()): boolean {
  if (!START_MONTH.test(month)) return false;
  return month > currentIstMonth(now);
}

/** Joining with a link: the start month (optional) is "YYYY-MM", never in the future. */
export const crewAcceptSchema = z.object({
  token: z.string().regex(CREW_TOKEN_PATTERN, "This invite link doesn't work."),
  startMonth: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || START_MONTH.test(value), "Choose the month and year you started.")
    .refine(
      (value) => value === null || Number(value.slice(0, 4)) >= EARLIEST_START_YEAR,
      "Choose the month and year you started.",
    )
    .refine((value) => value === null || !isFutureMonth(value), "The start month cannot be in the future."),
  showOnPage: z.boolean(),
  makeCurrent: z.boolean(),
});

export type CrewAcceptInput = z.input<typeof crewAcceptSchema>;

/** "2024-03" + "-01": the date the database stores for a start month. */
export function startMonthDate(month: string | null): string | null {
  return month && START_MONTH.test(month) ? `${month}-01` : null;
}

export const crewConfirmSchema = z.object({
  experienceId: z.string().uuid(),
  confirm: z.boolean(),
  expectedTitle: z.string().max(200).nullable().optional(),
  expectedStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

/* ------------------------------------------------------------------ dates (India) */

const IST_OFFSET_MS = 330 * MINUTE;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export const MONTH_CHOICES: ReadonlyArray<{ value: string; label: string }> = MONTHS_LONG.map((label, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label,
}));

type DateInput = string | number | Date | null | undefined;

function timeOf(value: DateInput): number | null {
  if (value === null || value === undefined || value === "") return null;
  const time = typeof value === "number" ? value : value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function istParts(value: DateInput): { year: number; month: number; day: number } | null {
  const time = timeOf(value);
  if (time === null) return null;
  const shifted = new Date(time + IST_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth(), day: shifted.getUTCDate() };
}

/** "2026-12-22": the calendar day in India. */
export function istDateKey(value: DateInput): string | null {
  const parts = istParts(value);
  if (!parts) return null;
  return `${parts.year}-${String(parts.month + 1).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

/** "5 Jan" */
export function istDayMonth(value: DateInput): string | null {
  const parts = istParts(value);
  return parts ? `${parts.day} ${MONTHS_SHORT[parts.month]}` : null;
}

/** "5 Jan 2027" */
export function istDayMonthYear(value: DateInput): string | null {
  const parts = istParts(value);
  return parts ? `${parts.day} ${MONTHS_SHORT[parts.month]} ${parts.year}` : null;
}

/** "Dec 2026" for a timestamp. */
export function istMonthYear(value: DateInput): string | null {
  const parts = istParts(value);
  return parts ? `${MONTHS_SHORT[parts.month]} ${parts.year}` : null;
}

/** "December 2026" for a timestamp. */
export function istMonthYearLong(value: DateInput): string | null {
  const parts = istParts(value);
  return parts ? `${MONTHS_LONG[parts.month]} ${parts.year}` : null;
}

/** "Mar 2024" for a calendar date such as a role's start date ("2024-03-01"). No time zone involved. */
export function monthYearOfDate(date: string | null | undefined): string | null {
  const match = typeof date === "string" ? /^(\d{4})-(\d{2})/.exec(date) : null;
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return `${MONTHS_SHORT[month - 1]} ${match[1]}`;
}

/** Years for the start-month picker: this year in India back to 1960. */
export function startYearChoices(now: Date | number = Date.now()): number[] {
  const year = istParts(now)?.year ?? new Date().getUTCFullYear();
  const years: number[] = [];
  for (let value = year; value >= EARLIEST_START_YEAR; value -= 1) years.push(value);
  return years;
}

/** "Joined today", "Joined yesterday", "Joined 5 Jan" or "Joined 5 Jan 2025". Computed on the server. */
export function joinedLabel(createdAt: DateInput, now: Date | number = Date.now()): string | null {
  const day = istDateKey(createdAt);
  const today = istDateKey(now);
  if (!day || !today) return null;
  if (day === today) return "Joined today";
  const nowTime = timeOf(now) ?? Date.now();
  if (day === istDateKey(nowTime - 24 * HOUR)) return "Joined yesterday";
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return `Joined ${sameYear ? istDayMonth(createdAt) : istDayMonthYear(createdAt)}`;
}

/** "Employer confirmed · Dec 2026", or plain "Employer confirmed" without a time. */
export function confirmedChipLabel(confirmedAt: DateInput): string {
  const month = istMonthYear(confirmedAt);
  return month ? `Employer confirmed · ${month}` : "Employer confirmed";
}

/* ------------------------------------------------------------------ links */

export type CrewInviteState = "open" | "full" | "expired" | "revoked";

/** Same order as the database: turned off, then used up, then expired. Expiry exactly now is expired. */
export function crewInviteState(
  invite: { revokedAt: string | null; useCount: number; maxUses: number; expiresAt: string },
  now: Date | number = Date.now(),
): CrewInviteState {
  if (invite.revokedAt) return "revoked";
  if (invite.useCount >= invite.maxUses) return "full";
  const expires = timeOf(invite.expiresAt);
  const at = timeOf(now) ?? Date.now();
  if (expires === null || expires <= at) return "expired";
  return "open";
}

/** "Expires 29 Dec", "Expired", "Full" (or "Used" for a one-person link), "Turned off". */
export function crewInviteStateLabel(state: CrewInviteState, invite: { maxUses: number; expiresAt: string }): string {
  switch (state) {
    case "revoked":
      return "Turned off";
    case "full":
      return invite.maxUses === 1 ? "Used" : "Full";
    case "expired":
      return "Expired";
    default: {
      const day = istDayMonth(invite.expiresAt);
      return day ? `Expires ${day}` : "Open";
    }
  }
}

/** "3 of 25 joined"; for a one-person link "Joined" or "Not used yet". */
export function crewInviteProgressLabel(useCount: number, maxUses: number): string {
  if (maxUses <= 1) return useCount > 0 ? "Joined" : "Not used yet";
  return `${Math.min(useCount, maxUses)} of ${maxUses} joined`;
}

/** "Sharma Constructions'" or "Ravi's". */
export function possessive(name: string): string {
  const trimmed = name.trim();
  return /s$/i.test(trimmed) ? `${trimmed}'` : `${trimmed}'s`;
}

/**
 * The WhatsApp message for an invite. Names the organisation, the role, the
 * link and how long it works; greets the person when a name was given.
 */
export function crewInviteMessage(input: {
  organisationName: string;
  roleTitle: string;
  url: string;
  expiresAt: DateInput;
  name?: string | null;
}): string {
  const organisation = input.organisationName.trim();
  const role = input.roleTitle.trim();
  const name = input.name?.trim();
  const opening = name ? `Hi ${name}, ${organisation}` : organisation;
  const valid = istDayMonth(input.expiresAt);
  const lines = [`${opening} invites you to join its team on IDENTITI as ${role}.`];
  lines.push(valid ? `Join here (valid till ${valid}): ${input.url}` : `Join here: ${input.url}`);
  return lines.join("\n");
}

/** WhatsApp links for a message: a group share, and a direct chat when the number is a valid Indian mobile. */
export function crewShareLinks(message: string, phone?: string | null): { group: string; direct: string | null } {
  return {
    group: `https://wa.me/?text=${encodeURIComponent(message)}`,
    direct: phone ? whatsappHref(phone, "India", message) : null,
  };
}

/** The line under a freshly made link. */
export function crewInviteFootnote(input: { maxUses: number; expiresAt: DateInput }): string {
  const until = istDayMonth(input.expiresAt);
  const reach = input.maxUses <= 1 ? "once" : `for up to ${input.maxUses} people`;
  const window = until ? ` until ${until}` : "";
  return `For your security this link is shown only now. It works ${reach}${window}. Anyone with it can join; you confirm each person.`;
}

/* ------------------------------------------------------------------ roster */

export type CrewMemberRow = {
  membershipId: string;
  profileId: string;
  fullName: string | null;
  handle: string | null;
  avatarPath: string | null;
  orgRole: string;
  inviteStatus: string;
  memberKind: string | null;
  roleTitle: string | null;
  visibility: string;
  createdAt: string;
};

export type CrewRoleRow = {
  membershipId: string;
  profileId: string;
  experienceId: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  confirmed: boolean;
  confirmedAt: string | null;
};

export type CrewRoleState = "confirmed" | "self_declared" | "ended" | "none";

export type CrewRosterEntry = CrewMemberRow & {
  isViewer: boolean;
  /** Owner, admin or recruiter. */
  isStaff: boolean;
  /** The role shown for this person: an open unconfirmed one first, then any open one, then the latest. */
  role: CrewRoleRow | null;
  roleState: CrewRoleState;
};

export type CrewRoster = {
  /** Active members: owners, admins, recruiters, then members, each by name. */
  members: CrewRosterEntry[];
  /** Active members other than the viewer with an open role nobody has confirmed. Newest join first. */
  waiting: CrewRosterEntry[];
  /** Handle invitations not yet accepted. */
  pending: CrewRosterEntry[];
  counts: { members: number; waiting: number; confirmed: number; notConfirmed: number; staff: number; pending: number };
};

const ROLE_RANK: Record<string, number> = { owner: 0, admin: 1, recruiter: 2, member: 3 };

function byNewestJoin(a: CrewMemberRow, b: CrewMemberRow) {
  return (timeOf(b.createdAt) ?? 0) - (timeOf(a.createdAt) ?? 0);
}

function displayName(row: CrewMemberRow) {
  return (row.fullName ?? "").trim().toLowerCase();
}

function pickRole(roles: CrewRoleRow[]): CrewRoleRow | null {
  const open = roles.filter((role) => !role.endDate);
  return open.find((role) => !role.confirmed) ?? open[0] ?? roles[0] ?? null;
}

function roleStateOf(role: CrewRoleRow | null): CrewRoleState {
  if (!role) return "none";
  if (role.endDate) return role.confirmed ? "confirmed" : "ended";
  return role.confirmed ? "confirmed" : "self_declared";
}

/**
 * The team page's lists and counts, from real rows only. `roles` is what
 * crew_team_roles returned (active members' roles at this organisation, open
 * roles first, newest first).
 */
export function buildCrewRoster(input: {
  members: CrewMemberRow[];
  roles: CrewRoleRow[];
  viewerId: string | null;
}): CrewRoster {
  const rolesByProfile = new Map<string, CrewRoleRow[]>();
  for (const role of input.roles) {
    const list = rolesByProfile.get(role.profileId) ?? [];
    list.push(role);
    rolesByProfile.set(role.profileId, list);
  }

  const entries: CrewRosterEntry[] = input.members.map((row) => {
    const active = row.inviteStatus === "active";
    const role = active ? pickRole(rolesByProfile.get(row.profileId) ?? []) : null;
    return {
      ...row,
      isViewer: Boolean(input.viewerId) && row.profileId === input.viewerId,
      isStaff: row.orgRole === "owner" || row.orgRole === "admin" || row.orgRole === "recruiter",
      role,
      roleState: roleStateOf(role),
    };
  });

  const members = entries
    .filter((entry) => entry.inviteStatus === "active")
    .sort(
      (a, b) =>
        (ROLE_RANK[a.orgRole] ?? 9) - (ROLE_RANK[b.orgRole] ?? 9) || displayName(a).localeCompare(displayName(b)),
    );
  const waiting = members
    .filter((entry) => !entry.isViewer && entry.role !== null && !entry.role.endDate && !entry.role.confirmed)
    .sort(byNewestJoin);
  const pending = entries.filter((entry) => entry.inviteStatus === "invited").sort(byNewestJoin);
  const confirmed = members.filter((entry) => entry.roleState === "confirmed").length;

  return {
    members,
    waiting,
    pending,
    counts: {
      members: members.length,
      waiting: waiting.length,
      confirmed,
      notConfirmed: members.length - confirmed,
      staff: members.filter((entry) => entry.isStaff).length,
      pending: pending.length,
    },
  };
}

export type CrewRosterFilter = "all" | "confirmed" | "not_confirmed" | "staff";

export function filterCrewMembers(members: CrewRosterEntry[], filter: CrewRosterFilter): CrewRosterEntry[] {
  switch (filter) {
    case "confirmed":
      return members.filter((entry) => entry.roleState === "confirmed");
    case "not_confirmed":
      return members.filter((entry) => entry.roleState !== "confirmed");
    case "staff":
      return members.filter((entry) => entry.isStaff);
    default:
      return members;
  }
}

/* ------------------------------------------------------------------ copy */

export const CREW_UNAVAILABLE_MESSAGE = "Crew invites are not available yet.";
export const CREW_INVALID_LINK =
  "This invite link doesn't work. Check that you opened the whole link, or ask the company for a new one.";

export type CrewAction = "invite" | "revoke" | "join" | "confirm";

/**
 * Plain words for every status the crew database functions return, for the
 * action that got it. `invalid` and `unavailable` on a link never name an
 * organisation: the link may be a guess.
 */
export function crewRefusalMessage(
  status: string | null | undefined,
  context: CrewAction,
  organisationName?: string | null,
): string {
  const org = organisationName?.trim() || "The company";
  switch (status) {
    case "signed_out":
      return "Sign in to continue.";
    case "invalid":
      return context === "join" ? CREW_INVALID_LINK : "Check the invite details and try again.";
    case "unavailable":
      if (context === "join") return "This invite is not available.";
      if (context === "confirm") return "This organisation cannot confirm roles right now.";
      return "This organisation is not available right now.";
    case "revoked":
      return `${org} has turned off this invite link. Ask them for a new one.`;
    case "used_up":
      return `This invite from ${org} has already been used. Ask them for a new link.`;
    case "expired":
      return `This invite from ${org} has expired. Ask them for a new link.`;
    case "caller_hidden":
      return "Your account cannot join teams right now. Contact the Tatva team if you think this is a mistake.";
    case "unnamed":
      return "Add your name to your passport first, then join.";
    case "daily_cap":
      if (context === "join") return "You can join at most 5 teams a day. Try again tomorrow.";
      if (context === "confirm") return "Your team confirmed 200 roles today. Try again tomorrow.";
      return "Your team made 40 invite links today. Try again tomorrow.";
    case "not_allowed":
      if (context === "confirm") return "Only owners and admins can confirm roles.";
      if (context === "revoke") return "Only owners and admins can turn off invite links.";
      return "Only owners and admins can invite people to this team.";
    case "demo":
      return "Demonstration organisations cannot invite people.";
    case "too_many_open":
      return "Your team already has 20 open invite links. Turn one off first.";
    case "not_found":
      return context === "revoke"
        ? "That invite link no longer exists."
        : "That role is no longer on their passport. Refresh the page.";
    case "not_verified":
      return "To confirm roles, your business needs a GST or KYC check by the Tatva team.";
    case "own_role":
      return "You cannot confirm your own role. Another owner or admin can.";
    case "not_member":
      return "They are no longer on the team.";
    case "role_ended":
      return "This role has ended. Only an open role can be confirmed.";
    case "changed":
      return "They changed this role after you opened the page. Check it again, then confirm.";
    case "already_member":
      return "You're already on this team.";
    case "rate_limited":
      return "Too many attempts. Wait a minute and try again.";
    default:
      return "That did not go through. Try again.";
  }
}

/** Every status the crew database functions can return, for tests and exhaustive copy. */
export const CREW_STATUSES = {
  invite: ["ok", "signed_out", "not_allowed", "unavailable", "demo", "invalid", "too_many_open", "daily_cap"],
  revoke: ["revoked", "unchanged", "not_found", "not_allowed", "signed_out"],
  join: [
    "joined",
    "already_member",
    "signed_out",
    "invalid",
    "unavailable",
    "revoked",
    "used_up",
    "expired",
    "caller_hidden",
    "unnamed",
    "daily_cap",
  ],
  confirm: [
    "confirmed",
    "withdrawn",
    "unchanged",
    "signed_out",
    "not_found",
    "not_allowed",
    "unavailable",
    "not_verified",
    "own_role",
    "not_member",
    "role_ended",
    "changed",
    "daily_cap",
  ],
} as const satisfies Record<CrewAction, readonly string[]>;

export type CrewJoinCopy = { title: string; body: string };

/**
 * Headline and line for each state of the join page. `canConfirm` is whether
 * the organisation has a GST or KYC check, so it can confirm roles.
 */
export function crewJoinCopy(
  status: string,
  input: { organisationName?: string | null; canConfirm?: boolean } = {},
): CrewJoinCopy {
  const org = input.organisationName?.trim() || "The company";
  switch (status) {
    case "invalid":
      return {
        title: "This invite link doesn't work",
        body: "Check that you opened the whole link, or ask the company for a new one.",
      };
    case "unavailable":
      return { title: "This invite is not available", body: "Ask the company that sent it for a new link." };
    case "expired":
      return { title: "This invite has expired", body: `This invite from ${org} has expired. Ask them for a new link.` };
    case "revoked":
      return { title: "This invite link is turned off", body: `${org} has turned off this invite link. Ask them for a new one.` };
    case "used_up":
      return { title: "This invite has been used", body: `This invite from ${org} has already been used. Ask them for a new link.` };
    case "joined":
      return {
        title: `You're on ${possessive(org)} team`,
        body: input.canConfirm
          ? `Your role is on your passport as self declared until ${org} confirms it.`
          : `Your role is on your passport as self declared. ${org} can confirm it once the Tatva team has verified the business.`,
      };
    case "already_member":
      return {
        title: "You're already on this team",
        body: input.canConfirm
          ? `${org} can confirm your role from its team page.`
          : `${org} can confirm your role once the Tatva team has verified the business.`,
      };
    case "staff":
      return {
        title: "This is your team's invite link",
        body: "Share it with the people you want on the team. Opening it yourself does not use it up.",
      };
    default:
      return { title: "This invite is not available", body: "Ask the company that sent it for a new link." };
  }
}

/** The "When you join" list on the join page. */
export function crewJoinPromises(input: { organisationName: string; roleTitle: string; canConfirm: boolean }): string[] {
  const org = input.organisationName.trim();
  return [
    `You appear on ${possessive(org)} team page. You can hide this.`,
    `"${input.roleTitle.trim()} at ${org}" is added to your passport as self declared.`,
    input.canConfirm
      ? `${org} can confirm it. Then it shows as Employer confirmed.`
      : `${org} can confirm it once the Tatva team has verified the business. Then it shows as Employer confirmed.`,
    "You can leave at any time in Settings.",
  ];
}

/** The notification the link's creator gets when someone joins. */
export function crewJoinNotification(input: { memberName: string; organisationName: string; canConfirm: boolean }) {
  return {
    title: `${input.memberName.trim()} joined ${input.organisationName.trim()}`,
    body: input.canConfirm
      ? "Confirm their role so it shows as Employer confirmed on their passport."
      : "You can confirm roles once the Tatva team has verified your business with a GST or KYC check.",
  };
}

/** The notification a member gets when their role is confirmed or the confirmation is withdrawn. */
export function crewConfirmNotification(input: { organisationName: string; roleTitle: string; confirmed: boolean }) {
  const org = input.organisationName.trim();
  return input.confirmed
    ? { title: `${org} confirmed your role`, body: `${input.roleTitle.trim()} now shows as Employer confirmed on your passport.` }
    : { title: `${org} withdrew its confirmation`, body: `${input.roleTitle.trim()} shows as self declared again.` };
}
