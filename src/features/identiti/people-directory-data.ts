import { getOrganisationsByIds } from "@/lib/data/network";
import type { PublicProfile } from "@/lib/types/identity";

/**
 * Public name and logo of the current employers on one directory page, keyed by
 * organisation id. A failed lookup returns an empty map: cards then omit the
 * employer line and the directory still renders.
 */
export async function directoryOrganisations(people: PublicProfile[]) {
  const ids = [...new Set(people.map((person) => person.currentOrganisationId).filter((id): id is string => Boolean(id)))];
  const map: Record<string, { name: string; logoPath: string | null }> = {};
  if (ids.length === 0) return map;
  try {
    for (const org of await getOrganisationsByIds(ids)) map[org.id] = { name: org.name, logoPath: org.logoPath };
  } catch {
    return map;
  }
  return map;
}
