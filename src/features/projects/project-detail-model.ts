import { projectValueStatLabel } from "@/lib/domain/project-labels";

/*
 * Pure rules for the single-scroll project page: who is credited with which role,
 * which sections exist, the record facts, the photo mosaic and record dates.
 * No React and no data reads, so every rule is unit tested
 * (project-detail-model.test.ts).
 */

/** Roles an organisation can hold on a project, in the order a page lists them. */
export const PROJECT_ORG_ROLES = ["client", "main_contractor", "subcontractor", "consultant", "vendor"] as const;
export type ProjectOrgRole = (typeof PROJECT_ORG_ROLES)[number];

const ROLE_LABEL: Record<ProjectOrgRole, string> = {
  client: "Client",
  main_contractor: "Main contractor",
  subcontractor: "Subcontractor",
  consultant: "Consultant",
  vendor: "Vendor",
};

/** A stored role, or null for anything else. A raw key never reaches the page. */
export function asProjectOrgRole(value: unknown): ProjectOrgRole | null {
  return typeof value === "string" && (PROJECT_ORG_ROLES as readonly string[]).includes(value)
    ? (value as ProjectOrgRole)
    : null;
}

/**
 * The roles of one organisation as one phrase, so an organisation that holds
 * several is named once: "Client", "Client and main contractor",
 * "Client, main contractor and vendor". Null when no role is on record.
 */
export function joinRoleLabels(roles: readonly ProjectOrgRole[]): string | null {
  const ordered = PROJECT_ORG_ROLES.filter((role) => roles.includes(role));
  if (ordered.length === 0) return null;
  const words = ordered.map((role, index) => (index === 0 ? ROLE_LABEL[role] : ROLE_LABEL[role].toLowerCase()));
  if (words.length === 1) return words[0]!;
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function rowsOf(rows: unknown): Record<string, unknown>[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object");
}

/** One project_organisations row, as the page needs it. */
export type OrganisationLinkFact = {
  organisationId: string;
  role: ProjectOrgRole | null;
  /** What the organisation did ("Electrical operations"), when recorded. */
  scope: string | null;
  /**
   * A link the other side has not confirmed. The row rule shows these only to
   * the people who can act on them, never to the public.
   */
  pending: boolean;
};

export function parseOrganisationLinks(rows: unknown): OrganisationLinkFact[] {
  const facts: OrganisationLinkFact[] = [];
  for (const row of rowsOf(rows)) {
    const organisationId = text(row.organisation_id);
    if (!organisationId) continue;
    facts.push({
      organisationId,
      role: asProjectOrgRole(row.role),
      scope: text(row.scope),
      pending: row.status === "pending",
    });
  }
  return facts;
}

/** One opted-in project_contributors row, as the page needs it. */
export type ContributorFact = {
  profileId: string;
  organisationId: string | null;
  roleTitle: string | null;
  contribution: string | null;
};

export function parseContributorFacts(rows: unknown): ContributorFact[] {
  const facts: ContributorFact[] = [];
  for (const row of rowsOf(rows)) {
    const profileId = text(row.profile_id);
    if (!profileId) continue;
    facts.push({
      profileId,
      organisationId: text(row.organisation_id),
      roleTitle: text(row.role_title),
      contribution: text(row.contribution),
    });
  }
  return facts;
}

export type CreditedOrganisation<O> = {
  org: O;
  roles: ProjectOrgRole[];
  /** Null when no role is on record, for example when the link read failed. */
  roleLabel: string | null;
  scope: string | null;
  pending: boolean;
};

/**
 * Splits the organisations on a project into the lead credit (client and main
 * contractor) and the partners (subcontractors, consultants, vendors and
 * organisations whose role is not on record). Every organisation appears once,
 * with all of its roles. The project's own client and main contractor columns
 * are set by operators, so they are never marked as waiting for confirmation.
 */
export function projectOrganisationCredits<O extends { id: string; name: string }>(input: {
  clientId: string | null | undefined;
  mainContractorId: string | null | undefined;
  companies: readonly O[];
  links?: readonly OrganisationLinkFact[] | null;
}): { lead: CreditedOrganisation<O>[]; partners: CreditedOrganisation<O>[] } {
  const linkByOrganisation = new Map((input.links ?? []).map((link) => [link.organisationId, link]));
  const seen = new Set<string>();
  const credited: CreditedOrganisation<O>[] = [];
  for (const org of input.companies) {
    if (seen.has(org.id)) continue;
    seen.add(org.id);
    const link = linkByOrganisation.get(org.id);
    const onProjectRecord = org.id === input.clientId || org.id === input.mainContractorId;
    const held = new Set<ProjectOrgRole>();
    if (org.id === input.clientId) held.add("client");
    if (org.id === input.mainContractorId) held.add("main_contractor");
    if (link?.role) held.add(link.role);
    const roles = PROJECT_ORG_ROLES.filter((role) => held.has(role));
    credited.push({
      org,
      roles,
      roleLabel: joinRoleLabels(roles),
      scope: link?.scope ?? null,
      pending: Boolean(link?.pending) && !onProjectRecord,
    });
  }
  const isLead = (entry: CreditedOrganisation<O>) => entry.roles.includes("client") || entry.roles.includes("main_contractor");
  const rank = (entry: CreditedOrganisation<O>) =>
    entry.roles.length > 0 ? PROJECT_ORG_ROLES.indexOf(entry.roles[0]!) : PROJECT_ORG_ROLES.length;
  const order = (a: CreditedOrganisation<O>, b: CreditedOrganisation<O>) =>
    rank(a) - rank(b) || a.org.name.localeCompare(b.org.name);
  return {
    lead: credited.filter(isLead).sort(order),
    partners: credited.filter((entry) => !isLead(entry)).sort(order),
  };
}

export type CreditedPerson<P> = {
  person: P;
  roleTitle: string | null;
  /** What they did, left out when it only repeats the role. */
  contribution: string | null;
  /** The organisation they worked with, when it is one of the project's listed organisations. */
  organisationName: string | null;
};

/**
 * Opted-in contributors with the role they hold on this project. The list of
 * people decides who is shown; the role facts only describe them, so a failed
 * role read leaves the names and drops the roles.
 */
export function projectPeopleCredits<P extends { id: string }>(
  people: readonly P[],
  facts: readonly ContributorFact[] | null | undefined,
  organisations: readonly { id: string; name: string }[] = [],
): CreditedPerson<P>[] {
  const factByPerson = new Map((facts ?? []).map((fact) => [fact.profileId, fact]));
  const organisationName = new Map(organisations.map((org) => [org.id, org.name]));
  const seen = new Set<string>();
  const credited: CreditedPerson<P>[] = [];
  for (const person of people) {
    if (seen.has(person.id)) continue;
    seen.add(person.id);
    const fact = factByPerson.get(person.id);
    const roleTitle = fact?.roleTitle ?? null;
    const contribution =
      fact?.contribution && fact.contribution.toLowerCase() !== roleTitle?.toLowerCase() ? fact.contribution : null;
    credited.push({
      person,
      roleTitle,
      contribution,
      organisationName: fact?.organisationId ? (organisationName.get(fact.organisationId) ?? null) : null,
    });
  }
  return credited;
}

/** Sections of the single-scroll page, in page order. */
export const PROJECT_SECTION_ORDER = ["photos", "team", "materials", "evidence", "walkthrough", "timeline"] as const;
export type ProjectSectionId = (typeof PROJECT_SECTION_ORDER)[number];

export const PROJECT_SECTION_LABEL: Record<ProjectSectionId, string> = {
  photos: "Photos",
  team: "Team",
  materials: "Materials",
  evidence: "Evidence",
  walkthrough: "Video",
  timeline: "Timeline",
};

/** Jump links for the sections that have something to show, in page order. */
export function projectSectionLinks(
  present: Partial<Record<ProjectSectionId, boolean>>,
): { id: ProjectSectionId; label: string }[] {
  return PROJECT_SECTION_ORDER.filter((id) => present[id]).map((id) => ({ id, label: PROJECT_SECTION_LABEL[id] }));
}

export type ProjectRecordFact = { key: string; label: string; value: string; href?: string };

type CountFact = {
  /** Null when the read failed: a failed read is not a count, so the fact is left out. */
  count: number | null;
  /** Section the number links to, when that section is on the page. */
  href?: string | null;
};

/**
 * The record strip under the project header. Built from real values only:
 * empty labels, failed reads and zero counts are left out.
 */
export function projectRecordFacts(input: {
  valueLabel: string | null | undefined;
  durationLabel: string | null | undefined;
  people?: CountFact;
  companies?: CountFact;
  photos?: CountFact;
}): ProjectRecordFact[] {
  const facts: ProjectRecordFact[] = [];
  const value = text(input.valueLabel);
  if (value) facts.push({ key: "value", label: projectValueStatLabel(value), value });
  const duration = text(input.durationLabel);
  if (duration) facts.push({ key: "duration", label: "Duration", value: duration });
  const counts: Array<[string, string, CountFact | undefined]> = [
    ["people", "People on record", input.people],
    ["companies", "Companies", input.companies],
    ["photos", "Photos", input.photos],
  ];
  for (const [key, label, fact] of counts) {
    if (!fact || fact.count === null || !Number.isFinite(fact.count) || fact.count <= 0) continue;
    facts.push({
      key,
      label,
      value: Math.floor(fact.count).toLocaleString("en-IN"),
      ...(fact.href ? { href: fact.href } : {}),
    });
  }
  return facts;
}

/**
 * How many photos sit beside the cover. From `sm` a mosaic shows up to two
 * tiles (four from `lg` once there are five photos); a phone shows up to three
 * thumbnails under the cover, the last one carrying "+N" when more are left.
 */
export function galleryMosaic(count: number): { side: number; sideLarge: number; phone: number; phoneMore: number } {
  const total = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (total <= 1) return { side: 0, sideLarge: 0, phone: 0, phoneMore: 0 };
  const others = total - 1;
  const side = Math.min(others, 2);
  const phone = Math.min(others, 3);
  return { side, sideLarge: total >= 5 ? 4 : side, phone, phoneMore: others - phone };
}

/** Shows a short list in full, and a long one as a preview plus the rest. Never hides a single item. */
export function splitForPreview<T>(items: readonly T[], visible: number): { shown: T[]; rest: T[] } {
  const keep = Math.max(0, Math.floor(visible));
  if (items.length <= keep + 1) return { shown: [...items], rest: [] };
  return { shown: items.slice(0, keep), rest: items.slice(keep) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A stored calendar date ("2026-03-14", or the date part of a timestamp) as
 * "14 Mar 2026". Read as a calendar date, never shifted by a time zone, so the
 * server and every phone print the same day. Null for anything that is not a
 * real date.
 */
export function formatRecordDate(value: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec((value ?? "").trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** The ISO date for a <time dateTime>, or null when the value is not a real date. */
export function recordDateAttribute(value: string | null | undefined): string | null {
  return formatRecordDate(value) ? (value ?? "").trim().slice(0, 10) : null;
}

/** Dated milestones newest first; undated ones after them, in their stored order. */
export function orderMilestones<M extends { occurredOn: string | null }>(items: readonly M[]): M[] {
  const dated: { item: M; key: string; index: number }[] = [];
  const undated: M[] = [];
  items.forEach((item, index) => {
    const key = recordDateAttribute(item.occurredOn);
    if (key) dated.push({ item, key, index });
    else undated.push(item);
  });
  dated.sort((a, b) => b.key.localeCompare(a.key) || a.index - b.index);
  return [...dated.map((entry) => entry.item), ...undated];
}
