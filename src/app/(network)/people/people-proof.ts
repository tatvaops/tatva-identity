import { formatCount, formatCountLine } from "@/lib/domain/count-line";
import { completedCheck, isDemoRecordId } from "@/lib/domain/demo";

/**
 * Evidence on the /professionals and /gig-workers cards ("proof cards").
 *
 * Pure: no React, no database. people-proof-data.ts reads the rows (one grouped
 * read per page of ids, anon client, RLS applies) and summarises them here; the
 * directory cards in src/features/identiti/people-directory.tsx print the result.
 *
 * Every number is counted from rows. A read that failed gives no proof at all
 * (the card then says nothing about evidence), never a zero. A demonstration
 * person is fictional, so nothing of theirs ever counts as checked.
 */

/** Operator switch. Off: the directories render the previous cover-band cards. */
export const PEOPLE_PROOF_CARDS_FEATURE = "discovery-people-proof-cards";

/** Skill levels that record a completed check (an organisation, a credential or Tatva), as in flagsFromEvidence. */
const CHECKED_SKILL_LEVELS: ReadonlySet<string> = new Set(["employer_verified", "certification_verified", "tatva_verified"]);

/** Credential states that are no longer held, so they are not counted as proof. */
const LAPSED_CREDENTIAL_STATES: ReadonlySet<string> = new Set(["revoked", "expired"]);

export type ProofSkill = Readonly<{ name: string; checked: boolean }>;

/** Evidence for one person, counted from the rows a visitor may see. */
export type PersonProof = Readonly<{
  /** Skill names, checked ones first, then A to Z. One entry per name. */
  skills: readonly ProofSkill[];
  /** Opted-in projects, and how many of them are verified. */
  projects: number;
  checkedProjects: number;
  /** Public credentials still held, and how many of them are verified. */
  credentials: number;
  checkedCredentials: number;
}>;

/** Proof by profile id. Every id that was asked about has an entry, even when nothing is on record. */
export type PeopleProof = Readonly<Record<string, PersonProof>>;

/** Raw rows from the three grouped reads. Unknown shapes are skipped, never guessed at. */
export type ProofRows = Readonly<{
  /** profile_skills: { profile_id, verification_level, skills: { name } } */
  skills?: readonly unknown[] | null;
  /** profile_certifications: { profile_id, verification_state } */
  credentials?: readonly unknown[] | null;
  /** project_contributors: { profile_id, project_id, network_projects: { id, verified } } */
  projects?: readonly unknown[] | null;
}>;

type Row = Record<string, unknown>;

function asRow(value: unknown): Row | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null;
}

/** An embedded resource arrives as an object, or as a one-item array from some relationships. */
function embedded(value: unknown): Row | null {
  return Array.isArray(value) ? asRow(value[0]) : asRow(value);
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function nameKey(name: string) {
  return name.toLocaleLowerCase("en-IN");
}

type Draft = {
  skills: Map<string, ProofSkill>;
  projects: Map<string, boolean>;
  credentials: number;
  checkedCredentials: number;
};

/**
 * Proof per person from the grouped rows. Rows for ids that were not asked
 * about are ignored, a skill listed twice counts once (checked if either copy
 * is), and a project counts once per person.
 */
export function summarisePeopleProof(ids: readonly string[], rows: ProofRows): PeopleProof {
  const drafts = new Map<string, Draft>();
  for (const id of ids) {
    if (!drafts.has(id)) drafts.set(id, { skills: new Map(), projects: new Map(), credentials: 0, checkedCredentials: 0 });
  }
  const draftFor = (row: Row | null) => {
    const owner = text(row?.profile_id);
    const draft = owner ? drafts.get(owner) : undefined;
    return owner && draft ? { owner, draft } : null;
  };

  for (const raw of rows.skills ?? []) {
    const row = asRow(raw);
    const found = draftFor(row);
    const name = text(embedded(row?.skills)?.name);
    if (!found || !name) continue;
    const checked = !isDemoRecordId(found.owner) && CHECKED_SKILL_LEVELS.has(String(row?.verification_level));
    const key = nameKey(name);
    const prior = found.draft.skills.get(key);
    if (!prior || (checked && !prior.checked)) found.draft.skills.set(key, { name: prior?.name ?? name, checked });
  }

  for (const raw of rows.credentials ?? []) {
    const row = asRow(raw);
    const found = draftFor(row);
    if (!found) continue;
    const state = text(row?.verification_state) ?? "";
    if (LAPSED_CREDENTIAL_STATES.has(state)) continue;
    found.draft.credentials += 1;
    if (state === "verified" && !isDemoRecordId(found.owner)) found.draft.checkedCredentials += 1;
  }

  for (const raw of rows.projects ?? []) {
    const row = asRow(raw);
    const found = draftFor(row);
    // The project must have come back with the row: one the visitor cannot see is not counted.
    const project = embedded(row?.network_projects);
    const projectId = text(row?.project_id) ?? text(project?.id);
    if (!found || !project || !projectId) continue;
    // A completed check on neither a demonstration person nor a demonstration project.
    const checked = completedCheck(found.owner, project.verified) && completedCheck(projectId, project.verified);
    found.draft.projects.set(projectId, (found.draft.projects.get(projectId) ?? false) || checked);
  }

  const proof: Record<string, PersonProof> = {};
  for (const [id, draft] of drafts) {
    const skills = [...draft.skills.values()].sort(
      (a, b) => Number(b.checked) - Number(a.checked) || a.name.localeCompare(b.name, "en-IN", { sensitivity: "base" }),
    );
    const projectChecks = [...draft.projects.values()];
    proof[id] = {
      skills,
      projects: projectChecks.length,
      checkedProjects: projectChecks.filter(Boolean).length,
      credentials: draft.credentials,
      checkedCredentials: draft.checkedCredentials,
    };
  }
  return proof;
}

/** True when the person has any evidence on record beyond their own profile fields. */
export function hasProof(proof: PersonProof | null | undefined): boolean {
  return Boolean(proof && (proof.skills.length > 0 || proof.projects > 0 || proof.credentials > 0));
}

/**
 * "3 projects", "3 projects, 1 verified" or "3 verified projects". Null for
 * none. Checks are only mentioned for a record that may show them.
 */
function countWithChecks(count: number, checked: number, noun: string, showsChecks: boolean): string | null {
  const total = formatCountLine(count, noun);
  if (!total) return null;
  const whole = Math.trunc(count);
  const done = showsChecks && Number.isFinite(checked) ? Math.min(Math.max(0, Math.trunc(checked)), whole) : 0;
  if (done === 0) return total;
  if (done === whole) return formatCountLine(whole, `verified ${noun}`);
  return `${total}, ${formatCount(done)} verified`;
}

/**
 * The proof line under a card's chips, as separate items ("12 site photos",
 * "3 projects, 1 verified", "1 verified credential"). Empty when nothing is on
 * record or the evidence could not be read.
 */
export function proofLine(
  input: Readonly<{
    proof?: PersonProof | null;
    /** Site photos and how many carry a supervisor or brand check (gig workers). */
    photos?: Readonly<{ count: number; checked: number }> | null;
    /** False for a demonstration person: counts only, no "verified". */
    showsChecks: boolean;
  }>,
): string[] {
  const items: Array<string | null> = [];
  if (input.photos) items.push(countWithChecks(input.photos.count, input.photos.checked, "site photo", input.showsChecks));
  if (input.proof) {
    items.push(countWithChecks(input.proof.projects, input.proof.checkedProjects, "project", input.showsChecks));
    items.push(countWithChecks(input.proof.credentials, input.proof.checkedCredentials, "credential", input.showsChecks));
  }
  return items.filter((item): item is string => Boolean(item));
}

/**
 * Skill chips for a card: the first `limit` skills (checked ones lead) and how
 * many more there are. A skill that repeats the trade already on the card is
 * left out.
 */
export function skillChips(
  skills: readonly ProofSkill[] | null | undefined,
  limit: number,
  options: Readonly<{ exclude?: string | null }> = {},
): { shown: ProofSkill[]; more: number } {
  const exclude = options.exclude?.trim() ? nameKey(options.exclude.trim()) : null;
  const usable = (skills ?? []).filter((skill) => skill.name.trim() && nameKey(skill.name.trim()) !== exclude);
  const cap = Math.max(0, Math.trunc(limit));
  return { shown: usable.slice(0, cap), more: Math.max(0, usable.length - cap) };
}

/**
 * The trade as its own chip, only when the headline does not already say it
 * ("Interiors director" under "Interiors director — villas…" is said twice).
 * Without a headline the trade is the card's subtitle, so no chip either.
 */
export function distinctTrade(headline: string | null | undefined, trade: string | null | undefined): string | null {
  const role = trade?.trim();
  const line = headline?.trim();
  if (!role || !line) return null;
  return nameKey(line).includes(nameKey(role)) ? null : role;
}

/** "14 yrs experience" from the member's own figure; nothing below one year or for a value that is not a number. */
export function experienceLabel(years: number | null | undefined): string | null {
  if (typeof years !== "number" || !Number.isFinite(years)) return null;
  const whole = Math.trunc(years);
  if (whole < 1) return null;
  return `${formatCount(whole)} ${whole === 1 ? "yr" : "yrs"} experience`;
}

/**
 * The masthead's count line. It counts live passports only, so a
 * demonstration profile is never network size. When the directory's total is
 * known, the Demo passports it lists beside them are named too ("2 published
 * passports, plus 7 Demo passports."), so the line agrees with the result count
 * under it. With no live passport yet but sample ones listed, it says so
 * instead of printing a number. Unknown counts and filtered lists say nothing.
 */
export function directoryCountLine(
  input: Readonly<{
    /** Live (non-demonstration) passports in this directory, or null when the count failed. */
    live: number | null | undefined;
    /** Rows the directory lists, demonstration ones included. */
    listed?: number | null;
    /** True when `listed` is the directory's own total across every page, not one page of rows. */
    listedIsTotal?: boolean;
    filtered: boolean;
  }>,
): string | null {
  if (input.filtered) return null;
  const line = formatCountLine(input.live, "published passport");
  if (line) {
    const demo =
      input.listedIsTotal && typeof input.listed === "number" && typeof input.live === "number" ? input.listed - input.live : 0;
    const demoLine = formatCountLine(demo, "Demo passport");
    return demoLine ? `${line}, plus ${demoLine}.` : `${line}.`;
  }
  if (input.live === 0 && typeof input.listed === "number" && input.listed > 0) {
    return "Sample passports while the network opens.";
  }
  return null;
}
