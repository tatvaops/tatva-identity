import { formatCountLine } from "@/lib/domain/count-line";
import { completedCheck, credentialState, isDemoRecordId } from "@/lib/domain/demo";
import { isGigOccupation } from "@/lib/domain/identiti-routes";
import { isBulkSampleId } from "@/lib/domain/sample-records";
import { isNamedProfile } from "@/lib/domain/unnamed-profile";
import { audienceAllows, publicViewer } from "@/lib/domain/visibility";
import type { PublicProfile, VerificationState } from "@/lib/types/identity";

/**
 * The passport specimen on the visitor home page: one real passport, drawn as
 * a document, with what is on its record counted into the three labels a
 * passport uses (Claimed, Evidence-backed, Verified).
 *
 * Pure: no React, no database. specimen-data.ts reads the rows a visitor may
 * see (anon client, Row Level Security applies) and passes them here;
 * passport-specimen.tsx draws the result.
 *
 * Every number is counted from rows, and only from the kinds of row the linked
 * passport page itself shows, so the card never promises more than the page.
 * A demonstration person is fictional: nothing of theirs counts as checked.
 */

/** Operator switch. Off: the home page keeps its previous hero. */
export const HOME_SPECIMEN_FEATURE = "discovery-home-passport-specimen";

/**
 * A live passport leads the home page only when at least this many items on it
 * are evidence-backed or verified. Below that, a labelled example is clearer.
 */
export const SPECIMEN_LIVE_MIN_EVIDENCE = 3;

/** The most work photographs the card shows (live passports only). */
export const SPECIMEN_PHOTO_LIMIT = 3;

export type SpecimenRung = "claimed" | "evidence_backed" | "verified";

export type SpecimenKind = "professional" | "gig_worker";

/** What one person has on record, counted from the rows a visitor may see. */
export type SpecimenTally = Readonly<{
  /** Skills the member added that nobody has backed or checked. */
  claimedSkills: number;
  /** Skills another member endorsed: backed, not checked. */
  endorsedSkills: number;
  /** Peer endorsements written on the passport: backed, not checked. */
  endorsements: number;
  /** Skills an employer, a credential or Tatva checked. */
  verifiedSkills: number;
  /** Skill passport entries (gig workers). */
  skillFacts: number;
  /** Roles the member added. */
  roles: number;
  /** Roles the named organisation confirmed. */
  confirmedRoles: number;
  /** Public credentials still held, not checked. Lapsed ones are not counted. */
  credentials: number;
  verifiedCredentials: number;
  /** Named projects the member opted in to, not checked. A demonstration project counts only on a demonstration record. */
  projects: number;
  verifiedProjects: number;
  /** Work photographs labelled "Claimed work photo". */
  photos: number;
  /** Work photographs a supervisor or brand verified. */
  verifiedPhotos: number;
  /** Identity, employment and trade checks completed. */
  checks: number;
}>;

export const EMPTY_TALLY: SpecimenTally = {
  claimedSkills: 0,
  endorsedSkills: 0,
  endorsements: 0,
  verifiedSkills: 0,
  skillFacts: 0,
  roles: 0,
  confirmedRoles: 0,
  credentials: 0,
  verifiedCredentials: 0,
  projects: 0,
  verifiedProjects: 0,
  photos: 0,
  verifiedPhotos: 0,
  checks: 0,
};

const BOTH: readonly SpecimenKind[] = ["professional", "gig_worker"];

/**
 * Which rung each item sits on, its noun, and the passports that show it. A
 * professional page lists skills, roles, credentials and projects; a gig worker
 * page lists skills, the skill passport, roles and work photos; both list peer
 * endorsements. Strongest first within a rung, which is the order the parts are
 * printed in (the passport summary's order).
 */
const ITEMS: ReadonlyArray<{
  key: keyof SpecimenTally;
  rung: SpecimenRung;
  noun: string;
  kinds: readonly SpecimenKind[];
}> = [
  { key: "checks", rung: "verified", noun: "completed check", kinds: BOTH },
  { key: "verifiedProjects", rung: "verified", noun: "verified project", kinds: ["professional"] },
  { key: "verifiedPhotos", rung: "verified", noun: "verified work photo", kinds: ["gig_worker"] },
  { key: "confirmedRoles", rung: "verified", noun: "employer-confirmed role", kinds: BOTH },
  { key: "verifiedCredentials", rung: "verified", noun: "verified credential", kinds: ["professional"] },
  { key: "verifiedSkills", rung: "verified", noun: "verified skill", kinds: BOTH },
  { key: "projects", rung: "evidence_backed", noun: "named project", kinds: ["professional"] },
  { key: "endorsedSkills", rung: "evidence_backed", noun: "endorsed skill", kinds: BOTH },
  { key: "endorsements", rung: "evidence_backed", noun: "endorsement", kinds: BOTH },
  { key: "claimedSkills", rung: "claimed", noun: "skill", kinds: BOTH },
  { key: "skillFacts", rung: "claimed", noun: "trade skill", kinds: ["gig_worker"] },
  { key: "roles", rung: "claimed", noun: "role", kinds: BOTH },
  { key: "credentials", rung: "claimed", noun: "credential", kinds: ["professional"] },
  { key: "photos", rung: "claimed", noun: "work photo", kinds: ["gig_worker"] },
];

export const SPECIMEN_RUNGS: ReadonlyArray<{ rung: SpecimenRung; label: string; hint: string }> = [
  { rung: "claimed", label: "Claimed", hint: "Stated by the member" },
  { rung: "evidence_backed", label: "Evidence-backed", hint: "Backed by a record, not yet checked" },
  { rung: "verified", label: "Verified", hint: "A completed check" },
];

export type SpecimenRow = Readonly<{
  rung: SpecimenRung;
  label: string;
  hint: string;
  count: number;
  /** What the count is made of, strongest first: ["2 named projects", "1 endorsed skill"]. */
  parts: readonly string[];
}>;

export type SpecimenPhoto = Readonly<{ src: string; alt: string }>;

/** Everything the card prints. Plain data, so it can be cached and passed to any component. */
export type PassportSpecimen = Readonly<{
  id: string;
  /** A labelled demonstration record. */
  demo: boolean;
  kind: SpecimenKind;
  name: string;
  handle: string;
  avatarPath: string | null;
  /** The member's own headline, as they wrote it. */
  line: string | null;
  /** Only when the member made their location public. */
  city: string | null;
  /** The passport page the card opens. */
  href: string;
  /** Absolute URL the QR code encodes. */
  qrUrl: string;
  /** The QR code as an SVG document, or null when it could not be drawn. */
  qrSvg: string | null;
  rows: readonly SpecimenRow[];
  /** Up to three work photographs; always empty for a demonstration record. */
  photos: readonly SpecimenPhoto[];
}>;

/* ------------------------------------------------------------------ Rows */

export function specimenKind(occupationMode: string | null | undefined): SpecimenKind {
  return isGigOccupation(occupationMode) ? "gig_worker" : "professional";
}

function whole(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0;
}

/** Totals per rung, counting only what the kind's passport page shows. */
export function rungTotals(tally: SpecimenTally, kind: SpecimenKind): Record<SpecimenRung, number> {
  const totals: Record<SpecimenRung, number> = { claimed: 0, evidence_backed: 0, verified: 0 };
  for (const item of ITEMS) {
    if (item.kinds.includes(kind)) totals[item.rung] += whole(tally[item.key]);
  }
  return totals;
}

/** The three rows of the card, Claimed first, each with the parts it is made of. */
export function specimenRows(tally: SpecimenTally, kind: SpecimenKind): SpecimenRow[] {
  return SPECIMEN_RUNGS.map(({ rung, label, hint }) => {
    const items = ITEMS.filter((item) => item.rung === rung && item.kinds.includes(kind));
    const parts = items
      .map((item) => formatCountLine(whole(tally[item.key]), item.noun))
      .filter((part): part is string => Boolean(part));
    const count = items.reduce((sum, item) => sum + whole(tally[item.key]), 0);
    return { rung, label, hint, count, parts };
  });
}

/* ------------------------------------------------------------- Evidence */

/** Raw rows from the grouped reads. Unknown shapes are skipped, never guessed at. */
export type SpecimenEvidenceRows = Readonly<{
  /** profile_skills: { id, profile_id, verification_level } */
  skills?: readonly unknown[] | null;
  /** skill_passport_facts: { id, profile_id } */
  facts?: readonly unknown[] | null;
  /** professional_experiences: { id, profile_id, source } */
  roles?: readonly unknown[] | null;
  /** profile_certifications (public only): { id, profile_id, verification_state, expiry_date } */
  credentials?: readonly unknown[] | null;
  /** project_contributors (opted in): { profile_id, project_id, network_projects: { id, name, verified, cover_image_url } } */
  projects?: readonly unknown[] | null;
  /** work_portfolio_items: { id, profile_id, image_url, caption, supervisor_verified, brand_verified } */
  photos?: readonly unknown[] | null;
  /** recommendations, with to_profile_id read as profile_id: { id, profile_id } */
  endorsements?: readonly unknown[] | null;
}>;

/** What one person has on record, and the photographs the card may show. */
export type SpecimenEvidence = Readonly<{
  tally: SpecimenTally;
  /** Cover photographs of their named projects (professionals), verified first. */
  projectCovers: readonly SpecimenPhoto[];
  /** Their work photographs (gig workers), verified first. */
  workPhotos: readonly SpecimenPhoto[];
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
  return value.trim() || null;
}

/** Where an uploaded public file lives inside a storage link (see src/lib/media/public-url.ts). */
const PUBLIC_BUCKET_PATH = "/storage/v1/object/public/identity-public/";

/**
 * A picture the specimen may show, or null. Only a file uploaded to the public
 * bucket qualifies: a bare storage path, or a storage link to one. The seeded
 * stock photographs (images.unsplash.com, see
 * supabase/proposals/remove_stock_demo_media.sql) and every other outside link
 * are left out, so the card shows the initials or no photo instead.
 */
export function specimenMedia(value: unknown): string | null {
  const src = text(value);
  if (!src) return null;
  // No scheme and not protocol-relative: a path in the public bucket.
  if (!src.startsWith("//") && !/^[a-z][a-z\d+.-]*:/i.test(src)) return src;
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  return url.pathname.startsWith(PUBLIC_BUCKET_PATH) && url.pathname.length > PUBLIC_BUCKET_PATH.length ? src : null;
}

const CHECKED_SKILL_LEVELS: ReadonlySet<string> = new Set(["employer_verified", "certification_verified", "tatva_verified"]);
const LAPSED_CREDENTIAL_STATES: ReadonlySet<string> = new Set(["revoked", "expired"]);

/** Past its expiry date, or set as expired or revoked: no longer held, so not counted. */
export function credentialLapsed(state: string, expiryDate: string | null, now: number): boolean {
  if (LAPSED_CREDENTIAL_STATES.has(state)) return true;
  if (!expiryDate) return false;
  const expires = new Date(expiryDate).getTime();
  return Number.isFinite(expires) && expires < now;
}

type Counts = { -readonly [K in keyof SpecimenTally]: number };

type Draft = {
  owner: string;
  counts: Counts;
  seen: Set<string>;
  projects: Map<string, { verified: boolean; cover: string | null; name: string | null }>;
  photos: Array<SpecimenPhoto & { verified: boolean }>;
};

function verifiedFirst<T extends { verified: boolean }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => Number(b.verified) - Number(a.verified));
}

function countSkill(draft: Draft, row: Row) {
  // Nobody checked or endorsed a skill on a demonstration record (see mapSkill).
  const level = isDemoRecordId(draft.owner) ? "self_declared" : (text(row.verification_level) ?? "self_declared");
  if (CHECKED_SKILL_LEVELS.has(level)) draft.counts.verifiedSkills += 1;
  else if (level === "community_endorsed") draft.counts.endorsedSkills += 1;
  else draft.counts.claimedSkills += 1;
}

function countFact(draft: Draft) {
  draft.counts.skillFacts += 1;
}

function countRole(draft: Draft, row: Row) {
  // No organisation confirmed a role on a demonstration record (see mapExperience).
  const confirmed = !isDemoRecordId(draft.owner) && text(row.source) === "organisation_verified";
  if (confirmed) draft.counts.confirmedRoles += 1;
  else draft.counts.roles += 1;
}

function countCredential(draft: Draft, row: Row, now: number) {
  const stored = text(row.verification_state) ?? "self_declared";
  if (credentialLapsed(stored, text(row.expiry_date), now)) return;
  // Nobody reviewed a credential on a demonstration record (see mapCert).
  const state = credentialState(draft.owner, stored as VerificationState);
  if (state === "verified") draft.counts.verifiedCredentials += 1;
  else draft.counts.credentials += 1;
}

function countProject(draft: Draft, row: Row) {
  // The project must have come back with the row: one the visitor cannot see is not counted.
  const project = embedded(row.network_projects);
  const projectId = text(row.project_id) ?? text(project?.id);
  if (!project || !projectId) return;
  // A demonstration project is not evidence for a live member, even when they are named on it:
  // the passport summary leaves it out the same way (buildPassportSummary).
  if (isDemoRecordId(projectId) && !isDemoRecordId(draft.owner)) return;
  // A completed check on neither a demonstration person nor a demonstration project.
  const verified = completedCheck(draft.owner, project.verified) && completedCheck(projectId, project.verified);
  const prior = draft.projects.get(projectId);
  draft.projects.set(projectId, {
    verified: Boolean(prior?.verified) || verified,
    // A demonstration project's picture is not this person's work.
    cover: prior?.cover ?? (isDemoRecordId(projectId) ? null : text(project.cover_image_url)),
    name: prior?.name ?? text(project.name),
  });
}

function countPhoto(draft: Draft, row: Row) {
  const verified = completedCheck(draft.owner, row.supervisor_verified) || completedCheck(draft.owner, row.brand_verified);
  if (verified) draft.counts.verifiedPhotos += 1;
  else draft.counts.photos += 1;
  const src = text(row.image_url);
  if (!src) return;
  const caption = text(row.caption);
  draft.photos.push({ src, alt: caption ? `Work photograph: ${caption}` : "Work photograph", verified });
}

/** One peer endorsement the passport page lists (Row Level Security leaves hidden ones out). */
function countEndorsement(draft: Draft) {
  draft.counts.endorsements += 1;
}

function finishEvidence(draft: Draft): SpecimenEvidence {
  const projects = [...draft.projects.values()];
  const verifiedProjects = projects.filter((project) => project.verified).length;
  return {
    tally: { ...draft.counts, verifiedProjects, projects: projects.length - verifiedProjects },
    projectCovers: verifiedFirst(projects).flatMap((project) =>
      project.cover
        ? [{ src: project.cover, alt: project.name ? `Cover photograph of ${project.name}` : "Project cover photograph" }]
        : [],
    ),
    workPhotos: verifiedFirst(draft.photos).map(({ src, alt }) => ({ src, alt })),
  };
}

/**
 * The draft a raw row counts towards, or null: a row of the wrong shape, one
 * for someone not asked about, or one already counted (a row that came back
 * twice is counted once).
 */
function claimRow(drafts: ReadonlyMap<string, Draft>, table: string, raw: unknown): { draft: Draft; row: Row } | null {
  const row = asRow(raw);
  const owner = text(row?.profile_id);
  const draft = owner ? drafts.get(owner) : undefined;
  if (!row || !draft) return null;
  const rowId = text(row.id);
  if (rowId) {
    const key = `${table}:${rowId}`;
    if (draft.seen.has(key)) return null;
    draft.seen.add(key);
  }
  return { draft, row };
}

/**
 * Evidence per person from the grouped rows. Rows for ids that were not asked
 * about are ignored, a row is counted once, and a project counts once per
 * person (verified if any of its rows says so).
 */
export function summariseSpecimenEvidence(
  ids: readonly string[],
  rows: SpecimenEvidenceRows,
  now: number,
): Record<string, SpecimenEvidence> {
  const drafts = new Map<string, Draft>();
  for (const id of ids) {
    if (!drafts.has(id)) {
      drafts.set(id, { owner: id, counts: { ...EMPTY_TALLY }, seen: new Set(), projects: new Map(), photos: [] });
    }
  }
  const tables: ReadonlyArray<[string, readonly unknown[] | null | undefined, (draft: Draft, row: Row) => void]> = [
    ["skill", rows.skills, countSkill],
    ["fact", rows.facts, countFact],
    ["role", rows.roles, countRole],
    ["credential", rows.credentials, (draft, row) => countCredential(draft, row, now)],
    ["project", rows.projects, countProject],
    ["photo", rows.photos, countPhoto],
    ["endorsement", rows.endorsements, countEndorsement],
  ];
  for (const [table, list, count] of tables) {
    for (const raw of list ?? []) {
      const claimed = claimRow(drafts, table, raw);
      if (claimed) count(claimed.draft, claimed.row);
    }
  }
  const evidence: Record<string, SpecimenEvidence> = {};
  for (const [id, draft] of drafts) evidence[id] = finishEvidence(draft);
  return evidence;
}

/** Identity, employment and trade checks on the profile (mapPublicProfile already clears them on demo records). */
export function profileChecks(profile: Pick<PublicProfile, "id" | "identityVerified" | "employmentVerified" | "tradeVerified">): number {
  return [profile.identityVerified, profile.employmentVerified, profile.tradeVerified].filter((value) =>
    completedCheck(profile.id, value),
  ).length;
}

/* ------------------------------------------------------------------ Pick */

export type SpecimenCandidate = Readonly<{ profile: PublicProfile; evidence: SpecimenEvidence }>;

/** The candidate's evidence plus the checks on the profile itself. */
export function candidateTally(candidate: SpecimenCandidate): SpecimenTally {
  return { ...candidate.evidence.tally, checks: profileChecks(candidate.profile) };
}

function totalsOf(candidate: SpecimenCandidate) {
  return rungTotals(candidateTally(candidate), specimenKind(candidate.profile.occupationMode));
}

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareCandidates(a: SpecimenCandidate, b: SpecimenCandidate): number {
  const ta = totalsOf(a);
  const tb = totalsOf(b);
  return (
    tb.verified - ta.verified ||
    tb.evidence_backed - ta.evidence_backed ||
    Number(Boolean(specimenMedia(b.profile.avatarPath))) - Number(Boolean(specimenMedia(a.profile.avatarPath))) ||
    tb.claimed - ta.claimed ||
    a.profile.fullName.localeCompare(b.profile.fullName, "en", { sensitivity: "base" }) ||
    compareText(a.profile.id, b.profile.id)
  );
}

/**
 * The passport the home page shows:
 *   1. the live passport with the most verified, then evidence-backed, items,
 *      when it has at least `liveMin` of them;
 *   2. otherwise the curated demonstration person with the most on record
 *      (never machine-made filler), shown as a labelled example;
 *   3. otherwise nothing, and the page keeps a hero without a specimen.
 * Unnamed accounts and rows without a handle never qualify.
 */
export function pickSpecimen<T extends SpecimenCandidate>(
  candidates: readonly T[],
  options: Readonly<{ liveMin?: number }> = {},
): T | null {
  const liveMin = Math.max(1, Math.trunc(options.liveMin ?? SPECIMEN_LIVE_MIN_EVIDENCE));
  const eligible = candidates.filter(
    (candidate) => isNamedProfile(candidate.profile.fullName) && Boolean(text(candidate.profile.handle)),
  );
  const live = eligible.filter((candidate) => {
    if (isDemoRecordId(candidate.profile.id)) return false;
    const totals = totalsOf(candidate);
    return totals.verified + totals.evidence_backed >= liveMin;
  });
  const curated = eligible.filter((candidate) => {
    if (!isDemoRecordId(candidate.profile.id) || isBulkSampleId(candidate.profile.id)) return false;
    const totals = totalsOf(candidate);
    return totals.claimed + totals.evidence_backed + totals.verified > 0;
  });
  const pool = live.length > 0 ? live : curated;
  if (pool.length === 0) return null;
  return [...pool].sort(compareCandidates)[0] ?? null;
}

/* ----------------------------------------------------------------- Build */

const LINE_MAX = 120;

/** The member's headline, trimmed to one card line's worth. */
function headlineOf(profile: PublicProfile): string | null {
  const headline = text(profile.headline);
  if (!headline) return null;
  return headline.length > LINE_MAX ? `${headline.slice(0, LINE_MAX - 1).trimEnd()}…` : headline;
}

/** The card's data for a picked candidate. The QR code and link are made by the caller. */
export function buildSpecimen(
  candidate: SpecimenCandidate,
  links: Readonly<{ href: string; qrUrl: string; qrSvg: string | null }>,
): PassportSpecimen {
  const { profile, evidence } = candidate;
  const kind = specimenKind(profile.occupationMode);
  const demo = isDemoRecordId(profile.id);
  const tally = candidateTally(candidate);
  // Stock or placeholder media on a demonstration record is never promoted onto the home page,
  // and on any record only uploaded files are (see specimenMedia).
  const media = kind === "gig_worker" ? evidence.workPhotos : evidence.projectCovers;
  const photos = demo
    ? []
    : media
        .flatMap((photo) => {
          const src = specimenMedia(photo.src);
          return src ? [{ src, alt: photo.alt }] : [];
        })
        .slice(0, SPECIMEN_PHOTO_LIMIT);
  return {
    id: profile.id,
    demo,
    kind,
    name: profile.fullName.trim(),
    handle: profile.handle.trim(),
    // A seeded stock portrait is not this person's photograph: the initials stand in for it.
    avatarPath: specimenMedia(profile.avatarPath),
    line: headlineOf(profile),
    city: audienceAllows(profile.locationVisibleTo, publicViewer()) ? text(profile.city) : null,
    href: links.href,
    qrUrl: links.qrUrl,
    qrSvg: links.qrSvg,
    rows: specimenRows(tally, kind),
    photos,
  };
}
