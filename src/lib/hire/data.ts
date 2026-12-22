import { cache } from "react";
import { unstable_cache } from "next/cache";
import { mapOrganisation, ORGANISATION_GRANTED_COLUMNS, ORGANISATION_SAFE_COLUMNS } from "@/lib/data/mappers";
import { getCachedPeopleDirectory, getCachedSkillsCatalog, PUBLIC_DIRECTORY_CACHE_REVALIDATE } from "@/lib/data/network";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { supabaseConfigured } from "@/lib/supabase/env";
import type { Organisation, PublicProfile } from "@/lib/types/identity";
import {
  buildHireIndex,
  hireCity,
  hireSitemapPaths,
  isHireDemoOrganisation,
  splitSkillLinks,
  toHirePerson,
  type HireCity,
  type HireIndex,
  type HirePerson,
  type HireSkillLink,
} from "@/lib/hire/taxonomy";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

/**
 * Data for /hire. People come from the same cached public directory loaders
 * /professionals and /gig-workers use (anon client, public_profiles view), so
 * a passport that is hidden there is absent here too. Field-level privacy is
 * applied on top by toHirePerson before anything is matched or counted.
 *
 * Every read here uses the cookie-less anon client, so row level security
 * decides what is visible and nothing depends on who is signed in.
 */

const PAGE_SIZE = 100;
/** Pages read per directory. Beyond this the scan stops and `truncated` is set. */
const MAX_PAGES = 10;

async function readDirectory(directory: "professionals" | "gig_workers") {
  const first = await getCachedPeopleDirectory(directory, {}, { page: 1, pageSize: PAGE_SIZE });
  const people: PublicProfile[] = [...first.data];
  let error = first.meta.error;
  const total = first.total ?? first.data.length;
  const pages = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));
  if (pages > 1) {
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => getCachedPeopleDirectory(directory, {}, { page: i + 2, pageSize: PAGE_SIZE })),
    );
    for (const page of rest) {
      people.push(...page.data);
      error = error ?? page.meta.error;
    }
  }
  return { people, error, truncated: total > MAX_PAGES * PAGE_SIZE };
}

/** Rows asked for per request. The API may cap a response lower, so paging never assumes it got this many. */
const SKILL_PAGE_SIZE = 1000;
/** Rows read per skill table before the scan stops and `truncated` is set. */
const SKILL_MAX_ROWS = 20000;

type AnonClient = NonNullable<ReturnType<typeof createAnonSupabase>>;
type SkillRow = { profile_id: string | null; skill_name?: string | null; skills?: { name: string } | { name: string }[] | null };

/**
 * Every row of one skill table, in primary key order, a page at a time until a
 * page comes back empty. Advancing by the rows actually returned keeps the scan
 * correct whatever row cap the API applies. A failed page throws.
 */
async function readSkillRows(supabase: AnonClient, table: "profile_skills" | "skill_passport_facts", columns: string) {
  const rows: SkillRow[] = [];
  while (rows.length < SKILL_MAX_ROWS) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order("id")
      .range(rows.length, rows.length + SKILL_PAGE_SIZE - 1);
    if (error) throw new Error(`hire: ${table} read failed`);
    const page = (data ?? []) as unknown as SkillRow[];
    if (page.length === 0) return { rows, truncated: false };
    rows.push(...page);
  }
  return { rows, truncated: true };
}

type SkillLinks = { links: HireSkillLink[]; truncated: boolean };

/**
 * profile id -> skill name pairs, from the two public sources the directory
 * skill filter already reads: profile_skills (catalogue links) and
 * skill_passport_facts (member-written). Each pair carries its source, so a
 * catalogue skill is recognised from the link itself and not from the skills
 * directory read, which returns only its first rows. A failed read throws, so
 * unstable_cache never stores an empty result in place of an outage.
 */
const getCachedSkillLinks = unstable_cache(
  async (): Promise<SkillLinks> => {
    const supabase = createAnonSupabase();
    if (!supabase) return { links: [], truncated: false };
    const [linked, facts] = await Promise.all([
      readSkillRows(supabase, "profile_skills", "profile_id, skills(name)"),
      readSkillRows(supabase, "skill_passport_facts", "profile_id, skill_name"),
    ]);
    const links: HireSkillLink[] = [];
    for (const row of linked.rows) {
      const skill = Array.isArray(row.skills) ? row.skills[0] : row.skills;
      if (row.profile_id && skill?.name) links.push([row.profile_id, skill.name, "catalogue"]);
    }
    for (const row of facts.rows) {
      if (row.profile_id && row.skill_name) links.push([row.profile_id, row.skill_name, "stated"]);
    }
    return { links, truncated: linked.truncated || facts.truncated };
  },
  ["hire-skill-links-v3"],
  { revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE, tags: ["skills-catalog"] },
);

async function loadSkillLinks(): Promise<SkillLinks & { error: boolean }> {
  try {
    return { ...(await getCachedSkillLinks()), error: false };
  } catch {
    return { links: [], truncated: false, error: true };
  }
}

/** Shown through QueryNotice, which replaces any message with the public wording. */
const SKILLS_ERROR = "Skills could not be loaded.";

export type HireData = {
  configured: boolean;
  /**
   * Set when any read behind the index failed: either people directory, the
   * skill links or the skills catalogue. `people` may still hold the part that
   * loaded, so a caller must treat counts as incomplete and "not found" as unknown.
   */
  error: string | null;
  /** True when a directory or skill table holds more rows than one scan reads; counts are then lower bounds. */
  truncated: boolean;
  people: HirePerson[];
  catalogueSkills: string[];
  index: HireIndex;
};

/** Once per request: generateMetadata and the page body share the same scan. */
export const getHireData = cache(async function getHireData(): Promise<HireData> {
  const [professionals, gigWorkers, skillLinks, catalogue] = await Promise.all([
    readDirectory("professionals"),
    readDirectory("gig_workers"),
    loadSkillLinks(),
    getCachedSkillsCatalog(),
  ]);
  // The directory read is capped, so the linked skills are what make the catalogue set complete.
  const { skillsByProfile, catalogueSkills } = splitSkillLinks(
    skillLinks.links,
    catalogue.data.map((skill) => skill.name),
  );
  const people = [...professionals.people, ...gigWorkers.people].map((profile) =>
    toHirePerson(profile, skillsByProfile.get(profile.id) ?? []),
  );
  return {
    configured: supabaseConfigured(),
    error: professionals.error ?? gigWorkers.error ?? catalogue.meta.error ?? (skillLinks.error ? SKILLS_ERROR : null),
    truncated: professionals.truncated || gigWorkers.truncated || skillLinks.truncated,
    people,
    catalogueSkills,
    index: buildHireIndex(people, catalogueSkills),
  };
});

/**
 * For src/app/sitemap.ts: "/hire" plus every pair that may be indexed. After a
 * failed or partial read nothing is returned, so a sitemap never lists a count
 * taken from part of the data.
 */
export async function listHireSitemapPaths(): Promise<string[]> {
  try {
    if (!(await isFeatureEnabled(SURFACE_FLAGS.hirePages))) return [];
    const data = await getHireData();
    return data.error ? [] : hireSitemapPaths(data.index);
  } catch {
    return [];
  }
}

/** Organisations read per city before matching; only `limit` are shown and no total is claimed. */
const COMPANY_SCAN_LIMIT = 60;

/**
 * Organisations whose city starts with the label, from the organisations table
 * /companies reads (same columns, same row level security, anon client).
 * Cached per city; a failed read throws so it is not cached.
 */
const getCachedCompaniesInCity = unstable_cache(
  async (cityLabel: string): Promise<Organisation[]> => {
    const supabase = createAnonSupabase();
    if (!supabase) return [];
    // cleanHireLabel never lets a LIKE wildcard through; escaped anyway so the pattern is only ever a prefix.
    const pattern = `${cityLabel.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const run = (columns: string) =>
      supabase
        .from("organisations")
        .select(columns as "*")
        .ilike("city", pattern)
        .order("name")
        .order("id")
        .limit(COMPANY_SCAN_LIMIT);
    let result = await run(ORGANISATION_GRANTED_COLUMNS);
    if (result.error) result = await run(ORGANISATION_SAFE_COLUMNS);
    if (result.error) throw new Error("hire: organisations read failed");
    return (result.data ?? []).map((row) => mapOrganisation(row as Parameters<typeof mapOrganisation>[0], null));
  },
  ["hire-companies-in-city"],
  { revalidate: PUBLIC_DIRECTORY_CACHE_REVALIDATE, tags: ["hire-companies"] },
);

export type HireCompany = { org: Organisation; demo: boolean };

/**
 * Up to `limit` organisations in one city, live ones first. Demonstration
 * organisations are flagged so the page can order and label them. CompanyCard
 * labels the ones the shared demo check recognises by id; the page labels any
 * other (a seed row known only by its slug prefix).
 */
export async function listCompaniesInCity(city: HireCity, limit = 6): Promise<HireCompany[]> {
  try {
    const rows = await getCachedCompaniesInCity(city.label);
    return rows
      .filter((org) => hireCity(org.city)?.slug === city.slug)
      .map((org) => ({ org, demo: isHireDemoOrganisation(org) }))
      .sort((a, b) => Number(a.demo) - Number(b.demo))
      .slice(0, limit);
  } catch {
    return [];
  }
}
