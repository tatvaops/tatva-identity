/**
 * Reads for /network beyond the shared loaders in lib/data: people you have
 * worked with together with the projects you share, suggestions with an
 * honest reason line, and colleagues at your current organisation.
 *
 * Every read runs on the signed-in member's own client, so row level security
 * decides what is visible: a contributor row whose owner hides their projects
 * from this viewer never arrives, and people the viewer blocked are left out.
 */
import { mapPublicProfile } from "@/lib/data/mappers";
import {
  getOrganisationById,
  getViewerConnections,
  listOrgPeople,
  listPublicProfiles,
  viewerBlockedIds,
} from "@/lib/data/network";
import { isUuidSyntax, listFail, listOk, unconfiguredList, type ListResult } from "@/lib/data/query";
import { discoverPeople } from "@/lib/data/workspace";
import { showExperience, viewerFromNetwork } from "@/lib/domain/visibility";
import { createServerSupabase } from "@/lib/supabase/server";
import { reasonLine, suggestionReasons, workedWithReason } from "@/features/network/network-hub-model";
import type { Organisation, PublicProfile } from "@/lib/types/identity";

export type SharedProject = { id: string; name: string; slug: string | null };

export type WorkedWithRow = {
  person: PublicProfile;
  /** Opted-in projects you share, as far as their names could be read. */
  projects: SharedProject[];
  /** "Both on Courtyard Villa", or null when no project name could be read. */
  reason: string | null;
};

export type SuggestedPerson = { person: PublicProfile; reason: string | null };

type ProjectRow = { id?: unknown; name?: unknown; slug?: unknown };
type ContributorRow = { profile_id?: unknown; project_id?: unknown };

/** Project names by id; rows without a usable name are skipped. */
function projectsById(rows: readonly ProjectRow[]): Map<string, SharedProject> {
  const byId = new Map<string, SharedProject>();
  for (const row of rows) {
    const name = typeof row.name === "string" ? row.name.trim() : "";
    if (typeof row.id !== "string" || !name) continue;
    byId.set(row.id, { id: row.id, name, slug: typeof row.slug === "string" ? row.slug : null });
  }
  return byId;
}

/** The project ids each other contributor shares with the viewer, without blocked people. */
function projectsByPerson(rows: readonly ContributorRow[], viewerId: string, blocked: ReadonlySet<string>): Map<string, string[]> {
  const byPerson = new Map<string, string[]>();
  for (const row of rows) {
    const personId = row.profile_id;
    const projectId = row.project_id;
    if (!isUuidSyntax(personId) || typeof projectId !== "string") continue;
    if (personId === viewerId || blocked.has(personId)) continue;
    const list = byPerson.get(personId) ?? [];
    if (!list.includes(projectId)) list.push(projectId);
    byPerson.set(personId, list);
  }
  return byPerson;
}

/**
 * People who opted in to the same public projects as you, with the projects.
 * The people read failing fails the list; the project names failing only
 * drops the reason line.
 */
export async function listWorkedWithProjects(profileId: string): Promise<ListResult<WorkedWithRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return unconfiguredList();
  if (!isUuidSyntax(profileId)) return listOk([]);
  const { data: mine, error } = await supabase
    .from("project_contributors")
    .select("project_id")
    .eq("profile_id", profileId)
    .eq("opted_in", true);
  if (error) return listFail(error.message);
  const projectIds = [...new Set((mine ?? []).map((row) => row.project_id as string).filter(isUuidSyntax))];
  if (projectIds.length === 0) return listOk([]);

  const [others, projects, blockedIds] = await Promise.all([
    supabase
      .from("project_contributors")
      .select("profile_id, project_id")
      .in("project_id", projectIds)
      .eq("opted_in", true)
      .neq("profile_id", profileId),
    supabase.from("network_projects").select("id, name, slug").in("id", projectIds),
    viewerBlockedIds(),
  ]);
  if (others.error) return listFail(others.error.message);

  const projectById = projectsById(projects.error ? [] : (projects.data ?? []));
  const sharedByPerson = projectsByPerson(others.data ?? [], profileId, new Set(blockedIds));
  if (sharedByPerson.size === 0) return listOk([]);

  const { data: people, error: peopleError } = await supabase
    .from("public_profiles")
    .select("*")
    .in("id", [...sharedByPerson.keys()]);
  if (peopleError) return listFail(peopleError.message);

  return listOk(
    (people ?? []).map((row) => {
      const person = mapPublicProfile(row);
      const shared = (sharedByPerson.get(person.id) ?? [])
        .map((id) => projectById.get(id))
        .filter((project): project is SharedProject => Boolean(project));
      return { person, projects: shared, reason: workedWithReason(shared.map((project) => project.name)) };
    }),
  );
}

/** Catalogue names of the skills each candidate shares with the viewer. Empty on a failed read. */
async function sharedSkillNames(viewerId: string, candidateIds: readonly string[]): Promise<Map<string, string[]>> {
  const shared = new Map<string, string[]>();
  const ids = candidateIds.filter(isUuidSyntax);
  if (ids.length === 0) return shared;
  const supabase = await createServerSupabase();
  if (!supabase) return shared;
  const { data, error } = await supabase
    .from("profile_skills")
    .select("profile_id, skill_id, skills(name)")
    .in("profile_id", [viewerId, ...ids]);
  if (error || !data) return shared;
  const mine = new Set(data.filter((row) => row.profile_id === viewerId).map((row) => row.skill_id as string));
  if (mine.size === 0) return shared;
  for (const row of data) {
    if (row.profile_id === viewerId || !mine.has(row.skill_id as string)) continue;
    const relation = row.skills as unknown;
    const named = Array.isArray(relation) ? (relation[0] as { name?: unknown } | undefined) : (relation as { name?: unknown } | null);
    const name = typeof named?.name === "string" ? named.name : null;
    if (!name) continue;
    const list = shared.get(row.profile_id as string) ?? [];
    list.push(name);
    shared.set(row.profile_id as string, list);
  }
  return shared;
}

/**
 * "People you may know" from discoverPeople (same pool and ranking), each with
 * a reason built from the same inputs the ranking compares. A failed reason
 * read only leaves reasons out; it never invents one.
 */
export async function listSuggestionsWithReasons(viewer: PublicProfile): Promise<ListResult<SuggestedPerson>> {
  const [base, organisation] = await Promise.all([
    discoverPeople(viewer.id),
    viewer.currentOrganisationId ? getOrganisationById(viewer.currentOrganisationId) : Promise.resolve(null),
  ]);
  if (base.meta.error) return { data: [], meta: base.meta };
  const people = base.data.filter((person) => person.id !== viewer.id);
  if (people.length === 0) return listOk([]);
  const skills = await sharedSkillNames(
    viewer.id,
    people.map((person) => person.id),
  );
  const organisationName = organisation?.data?.name ?? null;
  return listOk(
    people.map((person) => ({
      person,
      reason: reasonLine(suggestionReasons(viewer, person, { sharedSkills: skills.get(person.id) ?? [], organisationName })),
    })),
  );
}

export type Colleagues = {
  /** The member's current organisation, when it can be read. Only its name is used, for the heading. */
  organisation: Organisation | null;
  /** True when the member has a current organisation set. */
  hasOrganisation: boolean;
  /** Some colleagues may be missing because one of the two reads failed. */
  incomplete: boolean;
  people: ListResult<PublicProfile>;
};

/**
 * People at the member's current organisation: those who chose to appear on it
 * publicly, plus people whose profile names it as their current organisation,
 * but only when they show their work history to this viewer (the organisation
 * is part of it). People the viewer blocked are left out. The organisation
 * itself only names the list, so people are listed even when it cannot be read.
 */
export async function loadColleagues(viewer: PublicProfile): Promise<Colleagues> {
  const organisationId = viewer.currentOrganisationId;
  if (!organisationId) return { organisation: null, hasOrganisation: false, incomplete: false, people: listOk([]) };
  const [organisation, members, sameOrg, states, blockedIds] = await Promise.all([
    getOrganisationById(organisationId),
    listOrgPeople(organisationId),
    listPublicProfiles({ organisationId }, { pageSize: 100, withCount: false }),
    getViewerConnections(),
    viewerBlockedIds(),
  ]);
  const blocked = new Set(blockedIds);
  const seen = new Set<string>([viewer.id]);
  const people: PublicProfile[] = [];
  for (const person of members.data) {
    if (seen.has(person.id) || blocked.has(person.id)) continue;
    seen.add(person.id);
    people.push(person);
  }
  for (const person of sameOrg.data) {
    if (seen.has(person.id) || blocked.has(person.id)) continue;
    if (!showExperience(person, viewerFromNetwork({ isOwner: false, connectionState: states[person.id] }))) continue;
    seen.add(person.id);
    people.push(person);
  }
  const failed = members.meta.error ?? sameOrg.meta.error;
  if (failed && people.length === 0) {
    return { organisation: organisation.data, hasOrganisation: true, incomplete: false, people: { data: [], meta: members.meta.error ? members.meta : sameOrg.meta } };
  }
  return { organisation: organisation.data, hasOrganisation: true, incomplete: Boolean(failed), people: listOk(people) };
}
