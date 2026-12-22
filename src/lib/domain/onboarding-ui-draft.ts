/**
 * Onboarding answers kept on this device between visits. Pure helpers: the
 * wizard owns localStorage access. Nothing here reaches the server.
 */
export const ONBOARDING_DRAFT_VERSION = 1;
/** Drafts older than this are dropped instead of offered for resume. */
export const ONBOARDING_DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_TEXT = 500;

export const DRAFT_ACCOUNT_KINDS = ["individual", "organisation"] as const;
export const DRAFT_OCCUPATIONS = ["white_collar", "freelancer", "blue_collar", "contractor"] as const;
export const DRAFT_AVAILABILITY = [
  "open_to_opportunities",
  "open_to_jobs",
  "open_to_gigs",
  "available_immediately",
  "not_looking",
  "engaged",
  "on_leave",
] as const;

export type OnboardingDraftFields = {
  fullName: string;
  accountKind: (typeof DRAFT_ACCOUNT_KINDS)[number];
  occupationMode: (typeof DRAFT_OCCUPATIONS)[number];
  professionalTitle: string;
  specialisation: string;
  handle: string;
  headline: string;
  skill: string;
  service: string;
  city: string;
  state: string;
  languages: string;
  role: string;
  organisation: string;
  isCurrent: boolean;
  projectName: string;
  evidenceNote: string;
  availability: (typeof DRAFT_AVAILABILITY)[number];
};

export type OnboardingDraft = { savedAt: number; fields: OnboardingDraftFields };

const TEXT_KEYS = [
  "fullName",
  "professionalTitle",
  "specialisation",
  "handle",
  "headline",
  "skill",
  "service",
  "city",
  "state",
  "languages",
  "role",
  "organisation",
  "projectName",
  "evidenceNote",
] as const satisfies readonly (keyof OnboardingDraftFields)[];

export function onboardingDraftKey(profileId: string) {
  return `identiti:onboarding-draft:${profileId}`;
}

export function serializeOnboardingDraft(fields: OnboardingDraftFields, savedAt: number) {
  return JSON.stringify({ v: ONBOARDING_DRAFT_VERSION, savedAt, fields });
}

function oneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

/**
 * Parse a stored draft, rejecting anything malformed or from another version.
 * Pass `now` to also reject expired drafts.
 */
export function parseOnboardingDraft(raw: string | null | undefined, now?: number): OnboardingDraft | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const record = data as { v?: unknown; savedAt?: unknown; fields?: unknown };
  if (record.v !== ONBOARDING_DRAFT_VERSION) return null;
  if (typeof record.savedAt !== "number" || !Number.isFinite(record.savedAt)) return null;
  if (now !== undefined && now - record.savedAt > ONBOARDING_DRAFT_TTL_MS) return null;
  const input = record.fields as Record<string, unknown> | null;
  if (!input || typeof input !== "object") return null;
  if (!oneOf(DRAFT_ACCOUNT_KINDS, input.accountKind)) return null;
  if (!oneOf(DRAFT_OCCUPATIONS, input.occupationMode)) return null;
  if (!oneOf(DRAFT_AVAILABILITY, input.availability)) return null;
  const text = {} as Record<(typeof TEXT_KEYS)[number], string>;
  for (const key of TEXT_KEYS) {
    const value = input[key];
    if (value !== undefined && typeof value !== "string") return null;
    text[key] = (value ?? "").slice(0, MAX_TEXT);
  }
  return {
    savedAt: record.savedAt,
    fields: {
      ...text,
      accountKind: input.accountKind,
      occupationMode: input.occupationMode,
      availability: input.availability,
      isCurrent: input.isCurrent !== false,
    },
  };
}

export function draftFieldsEqual(a: OnboardingDraftFields, b: OnboardingDraftFields) {
  return (Object.keys(a) as (keyof OnboardingDraftFields)[]).every((key) => a[key] === b[key]);
}

