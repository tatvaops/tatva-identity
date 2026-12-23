/**
 * Work confirmations by link: the rules and the words shared by the server
 * actions, the pages and the tests. Pure and client-safe (no Node APIs).
 *
 * A member asks one person who saw the work to confirm one self-declared role
 * or one claimed work photo. The answer is that person's own, named statement.
 * It is never called "verified", never changes an existing label, and stays
 * apart from the checks operators record. The database enforces the same
 * rules (supabase/migrations/20261222200000_work_confirmations.sql).
 */
import { z } from "zod";
import { formatRoleRange } from "@/lib/domain/profile-durations";

/** Operator switch (src/lib/features/registry/passport.ts). */
export const WORK_CONFIRMATIONS_KEY = "passport-work-confirmations";

export const CONFIRMATION_LINK_DAYS = 14;

/** Mirrors the caps in the migration. */
export const CONFIRMATION_LIMITS = {
  openLinksPerMember: 20,
  openLinksPerItem: 3,
  answersPerDay: 20,
  confirmationsPerPair: 5,
} as const;

export const SENT_TO_MAX = 80;
export const CONFIRMER_ROLE_MIN = 2;
export const CONFIRMER_ROLE_MAX = 80;
export const ORGANISATION_TEXT_MAX = 120;
export const NOTE_MAX = 280;

/** Who records checks; pinned to OPERATOR_NAME in src/lib/trust/content.ts by the unit test. */
export const CHECKS_RECORDED_BY = "the Tatva team";

/** 32 random bytes, base64url without padding. */
export const CONFIRMATION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isConfirmationToken(value: unknown): value is string {
  return typeof value === "string" && CONFIRMATION_TOKEN_PATTERN.test(value);
}

export function confirmationPath(token: string) {
  return `/confirm/${token}`;
}

export const CONFIRMATION_ITEM_KINDS = ["experience", "photo"] as const;
export type ConfirmationItemKind = (typeof CONFIRMATION_ITEM_KINDS)[number];

export const RELATIONSHIPS = ["supervisor", "client", "contractor", "colleague"] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

export function isRelationship(value: unknown): value is Relationship {
  return typeof value === "string" && (RELATIONSHIPS as readonly string[]).includes(value);
}

/** What the person answering picks: how they know the work. */
export const RELATIONSHIP_CHOICE: Record<Relationship, { label: string; hint: string }> = {
  supervisor: { label: "I supervised it", hint: "You managed or checked this work on site." },
  client: { label: "I was the client", hint: "The work was done for you, your home or your company." },
  contractor: { label: "I hired them", hint: "You engaged them for this work as a contractor or employer." },
  colleague: { label: "I worked alongside them", hint: "You were on the same site or team." },
};

/** How that relationship reads on a passport. */
export const RELATIONSHIP_LINE: Record<Relationship, string> = {
  supervisor: "Supervised this work",
  client: "Client for this work",
  contractor: "Hired them for this work",
  colleague: "Worked alongside them",
};

export type ConfirmationStatus = "pending" | "confirmed" | "declined" | "lapsed";

/** What the asker sees for one link. */
export type ConfirmationDisplayState =
  | { kind: "waiting"; daysLeft: number }
  | { kind: "expired" }
  | { kind: "confirmed"; shown: boolean }
  | { kind: "declined" }
  | { kind: "lapsed"; wasAnswered: boolean };

const DAY_MS = 86_400_000;

export function confirmationState(
  row: { status: string; expiresAt: string; shown: boolean; confirmerId: string | null },
  now: Date,
): ConfirmationDisplayState {
  switch (row.status) {
    case "confirmed":
      return { kind: "confirmed", shown: row.shown };
    case "declined":
      return { kind: "declined" };
    case "lapsed":
      return { kind: "lapsed", wasAnswered: Boolean(row.confirmerId) };
    default: {
      const left = new Date(row.expiresAt).getTime() - now.getTime();
      if (!Number.isFinite(left) || left <= 0) return { kind: "expired" };
      return { kind: "waiting", daysLeft: Math.max(1, Math.ceil(left / DAY_MS)) };
    }
  }
}

/** A person named on a confirmation, as their public passport shows them. */
export type ConfirmationPerson = {
  id: string;
  name: string;
  handle: string;
  /** Their public passport. */
  href: string;
  avatarPath: string | null;
  headline: string | null;
  /** An operator checked their identity (never true for a demonstration record). */
  identityChecked: boolean;
};

export type ConfirmationOrganisation = {
  name: string;
  /** The organisation's page when the confirmer chose one they belong to; null for typed text. */
  href: string | null;
};

/** Why both people could know each other, from real records only. */
export type ConfirmationBasis = { kind: "organisation" | "project"; name: string; href: string | null };

/** A confirmation as visitors see it. Dates arrive preformatted, so server and browser print the same. */
export type PublicConfirmation = {
  id: string;
  itemKind: ConfirmationItemKind;
  confirmer: ConfirmationPerson;
  relationship: Relationship;
  role: string;
  organisation: ConfirmationOrganisation | null;
  note: string | null;
  answeredAt: string;
  /** "Dec 2026" */
  answeredMonth: string;
  /** "12 Dec 2026" */
  answeredDay: string;
  basis: ConfirmationBasis | null;
  /** The asker has also confirmed the confirmer's work. */
  reciprocal: boolean;
  /** First name of the person whose work it is, for the explanation lines. */
  requesterFirstName: string;
};

export type PublicConfirmationMap = Record<string, PublicConfirmation[]>;

/** One link as its asker sees it on /passport. */
export type OwnConfirmation = {
  id: string;
  itemKind: ConfirmationItemKind;
  itemId: string;
  status: ConfirmationStatus;
  state: ConfirmationDisplayState;
  /** The asker's private reminder of who has the link. */
  sentToLabel: string | null;
  createdAt: string;
  /** "12 Dec 2026" */
  answeredDay: string | null;
  confirmer: ConfirmationPerson | null;
  relationship: Relationship | null;
  role: string | null;
  organisation: ConfirmationOrganisation | null;
  /** On a decline, private to the two people. */
  note: string | null;
};

export type OwnConfirmations = {
  /** Keyed by the role or photo id. Newest first. */
  byItem: Record<string, OwnConfirmation[]>;
};

/** An answer this member gave to someone else. */
export type GivenConfirmation = {
  id: string;
  status: ConfirmationStatus;
  itemKind: ConfirmationItemKind;
  /** "Site supervisor at Shree Builders" or the photo caption, when the item is still visible. */
  itemLabel: string | null;
  /** Null when the person is hidden or no longer listed. */
  requester: ConfirmationPerson | null;
  answeredDay: string | null;
  shown: boolean;
};

// ---------------------------------------------------------------------------
// Dates: fixed month names in India time, identical on server and browser.
// ---------------------------------------------------------------------------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST_OFFSET_MS = 330 * 60_000;

function istDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  return Number.isFinite(time) ? new Date(time + IST_OFFSET_MS) : null;
}

export function monthYear(iso: string | null | undefined): string {
  const date = istDate(iso);
  return date ? `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}` : "";
}

export function dayMonthYear(iso: string | null | undefined): string {
  const date = istDate(iso);
  return date ? `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}` : "";
}

// ---------------------------------------------------------------------------
// The item as the link froze it.
// ---------------------------------------------------------------------------
export type ExperienceSnapshot = {
  title: string;
  organisationName: string | null;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  locationLabel: string | null;
};

export type PhotoSnapshot = {
  imageUrl: string | null;
  caption: string | null;
  workCategory: string | null;
  location: string | null;
};

export type ConfirmationItem = { kind: "experience"; experience: ExperienceSnapshot } | { kind: "photo"; photo: PhotoSnapshot };

function text(value: unknown, max = 300): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** Reads the snapshot the database stored. Anything malformed reads as null, never as made-up detail. */
export function parseSnapshot(kind: unknown, raw: unknown): ConfirmationItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  if (kind === "experience") {
    const title = text(row.title, 160);
    if (!title) return null;
    return {
      kind: "experience",
      experience: {
        title,
        organisationName: text(row.organisation_name_text, 160),
        startDate: text(row.start_date, 10),
        endDate: text(row.end_date, 10),
        isCurrent: row.is_current === true,
        locationLabel: text(row.location_label, 120),
      },
    };
  }
  if (kind === "photo") {
    return {
      kind: "photo",
      photo: {
        imageUrl: text(row.image_url, 2000),
        caption: text(row.caption, 300),
        workCategory: text(row.work_category, 120),
        location: text(row.location, 120),
      },
    };
  }
  return null;
}

/** "Site supervisor at Shree Builders" */
export function experienceLabel(experience: { title: string; organisationName: string | null }): string {
  return experience.organisationName ? `${experience.title} at ${experience.organisationName}` : experience.title;
}

/** "Jan 2023 – Present · Pune" */
export function experienceMeta(experience: ExperienceSnapshot, now: Date = new Date()): string | null {
  const range = formatRoleRange(experience, now);
  const parts = [range, experience.locationLabel].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function photoLabel(photo: { caption: string | null; workCategory: string | null }): string {
  return photo.caption ?? photo.workCategory ?? "Work photo";
}

export function itemLabel(item: ConfirmationItem): string {
  return item.kind === "experience" ? experienceLabel(item.experience) : photoLabel(item.photo);
}

/** The one question the person answering is asked. */
export function itemQuestion(item: ConfirmationItem, requesterName: string): string {
  if (item.kind === "experience") {
    const { title, organisationName } = item.experience;
    return organisationName
      ? `Did ${requesterName} work as ${title} at ${organisationName}?`
      : `Did ${requesterName} work as ${title}?`;
  }
  return `Did ${requesterName} do the work in this photo?`;
}

export function kindWord(kind: ConfirmationItemKind): string {
  return kind === "experience" ? "role" : "work photo";
}

/** The role or photo a link is about, as plain data the passport hands to the ask button. */
export type ConfirmationTarget = {
  kind: ConfirmationItemKind;
  id: string;
  /** "Site supervisor at Shree Builders" or the photo caption. */
  label: string;
  /** "Jan 2023 – Present · Pune", or the photo's place. */
  meta: string | null;
  imageUrl?: string | null;
};

/** A role on /passport as the ask dialog shows it. */
export function experienceTarget(experience: {
  id: string;
  title: string;
  organisationNameText: string | null;
  locationLabel: string | null;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
}): ConfirmationTarget {
  const meta = [formatRoleRange(experience), experience.locationLabel].filter(Boolean).join(" · ");
  return {
    kind: "experience",
    id: experience.id,
    label: experienceLabel({ title: experience.title, organisationName: experience.organisationNameText }),
    meta: meta || null,
  };
}

/** A work photo on /passport as the ask dialog shows it. */
export function photoTarget(photo: {
  id: string;
  image_url: string | null;
  caption: string | null;
  work_category: string | null;
  location: string | null;
}): ConfirmationTarget {
  return {
    kind: "photo",
    id: photo.id,
    label: photoLabel({ caption: photo.caption, workCategory: photo.work_category }),
    meta: photo.location,
    imageUrl: photo.image_url,
  };
}

/**
 * /passport wording while work confirmations are live. The usual evidence copy
 * says photos stay claimed "until a supervisor or the Tatva team confirms them"; with
 * links a supervisor can confirm a photo without changing its label, so these
 * say both things plainly.
 */
export const PASSPORT_CONFIRMATION_COPY = {
  evidence: `Work photos and site skills stay claimed until ${CHECKS_RECORDED_BY} checks them. Someone who saw the work can confirm a photo by link: their name shows and the photo stays claimed.`,
  evidenceEmpty: `Photos and site skills stay claimed until ${CHECKS_RECORDED_BY} checks them. After you add a photo, you can ask someone who saw the work to confirm it by link.`,
} as const;

export function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first || name.trim();
}

// ---------------------------------------------------------------------------
// Asking: the message the member sends.
// ---------------------------------------------------------------------------

/** "Ravi" from "Ravi, site supervisor": one word for the greeting, never the rest of the private label. */
export function greetingName(sentTo: string | null | undefined): string | null {
  const first = (sentTo ?? "").trim().split(/[\s,;:()/|]+/)[0] ?? "";
  const clean = first.replace(/[^\p{L}\p{M}'.-]/gu, "");
  return clean.length >= 2 && clean.length <= 24 ? clean : null;
}

/** The message that goes with the link. Carries the link and the item, never a phone number. */
export function confirmationShareText(input: {
  greeting: string | null;
  kind: ConfirmationItemKind;
  itemLabel: string;
  url: string;
}): string {
  const hello = input.greeting ? `Hi ${input.greeting},` : "Hi,";
  const label = input.itemLabel.trim().slice(0, 120);
  const what = input.kind === "experience" ? `my role as ${label}` : `my work photo "${label}"`;
  return [
    `${hello} could you confirm ${what} on IDENTITI?`,
    "You sign in, check what I wrote, and confirm or decline. It takes a minute.",
    input.url,
    `The link works for ${CONFIRMATION_LINK_DAYS} days and only one person can answer.`,
  ].join("\n\n");
}

export function whatsappShareHref(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

// ---------------------------------------------------------------------------
// How an answer reads.
// ---------------------------------------------------------------------------
export function confirmationHeadline(name: string): string {
  return `Confirmed by ${name}`;
}

/** "Site engineer at Shree Builders · Supervised this work · Dec 2026" */
export function confirmationDetail(confirmation: {
  role: string;
  organisation: ConfirmationOrganisation | null;
  relationship: Relationship;
  answeredMonth: string;
}): string {
  const { organisation } = confirmation;
  let at = "";
  if (organisation) {
    // A company typed in, not chosen from the person's own organisations, is marked as stated.
    at = organisation.href ? ` at ${organisation.name}` : ` at ${organisation.name} (as stated)`;
  }
  return [`${confirmation.role}${at}`, RELATIONSHIP_LINE[confirmation.relationship], confirmation.answeredMonth]
    .filter(Boolean)
    .join(" · ");
}

export function basisLine(basis: ConfirmationBasis): string {
  return basis.kind === "organisation"
    ? `Both are members of ${basis.name} on IDENTITI.`
    : `Both are listed on the ${basis.name} project on IDENTITI.`;
}

/** The plain explanation under "About this confirmation". */
export function aboutConfirmationLines(confirmation: PublicConfirmation): string[] {
  const who = firstName(confirmation.confirmer.name);
  const lines = [
    `${confirmation.confirmer.name} signed in to IDENTITI and confirmed this ${kindWord(confirmation.itemKind)} on ${confirmation.answeredDay}.`,
    confirmation.confirmer.identityChecked
      ? `${who}'s identity was checked by ${CHECKS_RECORDED_BY}.`
      : `${who}'s identity has not been checked by ${CHECKS_RECORDED_BY}.`,
  ];
  lines.push(confirmation.basis ? basisLine(confirmation.basis) : "IDENTITI shows no shared company or project for the two of them.");
  if (confirmation.reciprocal) lines.push(`${confirmation.requesterFirstName} has also confirmed ${who}'s work.`);
  lines.push(`A confirmation is one person's own statement. It is not a check by ${CHECKS_RECORDED_BY} and changes no label.`);
  return lines;
}

/** Newest first; people without a public name are left out. */
export function sortConfirmations<T extends { answeredAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.answeredAt.localeCompare(a.answeredAt));
}

/** Marks confirmations whose confirmer has also been confirmed by the asker. */
export function markReciprocal<T extends { confirmer: { id: string }; reciprocal: boolean }>(
  rows: T[],
  confirmedByAsker: ReadonlySet<string>,
): T[] {
  return rows.map((row) => ({ ...row, reciprocal: confirmedByAsker.has(row.confirmer.id) }));
}

export function groupByItem<T extends { answeredAt: string }>(rows: Array<{ itemId: string; row: T }>): Record<string, T[]> {
  const grouped: Record<string, T[]> = {};
  for (const { itemId, row } of rows) grouped[itemId] = [...(grouped[itemId] ?? []), row];
  for (const key of Object.keys(grouped)) grouped[key] = sortConfirmations(grouped[key]);
  return grouped;
}

// ---------------------------------------------------------------------------
// Refusals, in plain words.
// ---------------------------------------------------------------------------
export const ANSWER_REFUSALS = [
  "signed_out",
  "not_found",
  "unnamed",
  "caller_hidden",
  "yours",
  "answered",
  "already_answered",
  "lapsed",
  "expired",
  "unavailable",
  "blocked",
  "invalid",
  "organisation",
  "daily_cap",
  "pair_cap",
  "already_confirmed",
] as const;
export type AnswerRefusal = (typeof ANSWER_REFUSALS)[number];

const GENERIC_ANSWER_ERROR = "Couldn't save your answer. Try again.";

export function answerRefusalMessage(reason: unknown): string {
  switch (reason) {
    case "signed_out":
      return "Sign in to answer.";
    case "not_found":
      return "This link does not work. Ask for a new one.";
    case "unnamed":
      return "Add your name to your passport first, so people can see who answered.";
    case "caller_hidden":
      return "Your passport is not public right now, so you cannot answer.";
    case "yours":
      return "This is your own link. Send it to the person who saw the work.";
    case "answered":
      return "Someone has already answered this link.";
    case "already_answered":
      return "You have already answered this link.";
    case "lapsed":
      return "The work was edited after this link was made. Ask for a new link.";
    case "expired":
      return "This link has expired. Ask for a new one.";
    case "unavailable":
      return "This passport is not available.";
    case "blocked":
      return "You cannot answer this link.";
    case "invalid":
      return "Check your answer and try again.";
    case "organisation":
      return "Choose a company you belong to on IDENTITI, or type its name.";
    case "daily_cap":
      return `You have answered ${CONFIRMATION_LIMITS.answersPerDay} links today. Try again tomorrow.`;
    case "pair_cap":
      return `You have confirmed ${CONFIRMATION_LIMITS.confirmationsPerPair} items for this person, the most allowed.`;
    case "already_confirmed":
      return "You have already confirmed this.";
    default:
      return GENERIC_ANSWER_ERROR;
  }
}

/** A refused link from the database, in plain words. */
export function askErrorMessage(message: string | null | undefined): string {
  const raw = message ?? "";
  if (raw.includes("work_confirmation_item_cap")) {
    return `This already has ${CONFIRMATION_LIMITS.openLinksPerItem} open links. Withdraw one or wait for an answer.`;
  }
  if (raw.includes("work_confirmation_member_cap")) {
    return `You have ${CONFIRMATION_LIMITS.openLinksPerMember} open links. Withdraw some or wait for answers.`;
  }
  if (raw.includes("work_confirmation_item_checked")) return "This is already checked, so it does not need a confirmation.";
  if (raw.includes("work_confirmation_not_owner")) return "You can ask only about your own roles and photos.";
  return "Couldn't make the link. Try again.";
}

// ---------------------------------------------------------------------------
// Input schemas.
// ---------------------------------------------------------------------------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = z.string().regex(UUID);
const token = z.string().regex(CONFIRMATION_TOKEN_PATTERN);

export const confirmationAskSchema = z.object({
  itemKind: z.enum(CONFIRMATION_ITEM_KINDS),
  itemId: uuid,
  sentTo: z.string().trim().max(SENT_TO_MAX).optional(),
});

export const confirmationIdSchema = z.object({ id: uuid });

export const confirmationShownSchema = z.object({ id: uuid, shown: z.boolean() });

export const confirmationAnswerSchema = z.discriminatedUnion("answer", [
  z.object({
    answer: z.literal("confirm"),
    token,
    relationship: z.enum(RELATIONSHIPS),
    role: z.string().trim().min(CONFIRMER_ROLE_MIN).max(CONFIRMER_ROLE_MAX),
    organisationId: uuid.nullable().optional(),
    organisationText: z.string().trim().max(ORGANISATION_TEXT_MAX).optional(),
    note: z.string().trim().max(NOTE_MAX).optional(),
    firstHand: z.literal(true),
  }),
  z.object({
    answer: z.literal("decline"),
    token,
    note: z.string().trim().max(NOTE_MAX).optional(),
  }),
]);

export type ConfirmationAnswerInput = z.input<typeof confirmationAnswerSchema>;
export type ConfirmationAnswer = z.output<typeof confirmationAnswerSchema>;

/** The arguments of answer_work_confirmation for one parsed answer. */
export function answerRpcArgs(answer: ConfirmationAnswer, tokenHash: string) {
  if (answer.answer === "confirm") {
    return {
      p_token_hash: tokenHash,
      p_confirm: true,
      p_relationship: answer.relationship,
      p_role: answer.role,
      p_organisation_id: answer.organisationId ?? null,
      p_organisation_text: answer.organisationText ?? null,
      p_note: answer.note ?? null,
    };
  }
  return {
    p_token_hash: tokenHash,
    p_confirm: false,
    p_relationship: null,
    p_role: null,
    p_organisation_id: null,
    p_organisation_text: null,
    p_note: answer.note ?? null,
  };
}

/** "Another company, or none" in the company list. */
export const OTHER_ORGANISATION = "other";

/** The confirm form as the browser holds it: plain strings and one checkbox. */
export const confirmFormSchema = z.object({
  relationship: z.string().refine((value) => isRelationship(value), "Choose how you know this work."),
  role: z
    .string()
    .trim()
    .min(CONFIRMER_ROLE_MIN, "Enter your role, for example Site engineer.")
    .max(CONFIRMER_ROLE_MAX, `Keep your role to ${CONFIRMER_ROLE_MAX} characters.`),
  organisationChoice: z.string(),
  organisationText: z.string().trim().max(ORGANISATION_TEXT_MAX, `Keep the company name to ${ORGANISATION_TEXT_MAX} characters.`),
  note: z.string().trim().max(NOTE_MAX, `Keep the note to ${NOTE_MAX} characters.`),
  firstHand: z.boolean().refine((value) => value, "Tick this to say you saw the work yourself."),
});

export type ConfirmFormValues = z.infer<typeof confirmFormSchema>;

/** The answer the form sends, from what the browser holds. */
export function answerFromForm(tokenValue: string, values: ConfirmFormValues): ConfirmationAnswerInput {
  const choice = values.organisationChoice;
  const organisationId = choice && choice !== OTHER_ORGANISATION ? choice : null;
  return {
    answer: "confirm",
    token: tokenValue,
    relationship: values.relationship as Relationship,
    role: values.role,
    organisationId,
    // A typed company only when "Another company" is chosen; "No company" sends none.
    organisationText: choice === OTHER_ORGANISATION ? values.organisationText || undefined : undefined,
    note: values.note || undefined,
    firstHand: true,
  };
}
