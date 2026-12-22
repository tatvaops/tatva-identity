import { createServerSupabase } from "@/lib/supabase/server";
import type { PendingProjectMention } from "@/lib/domain/project-mentions";

export type { PendingProjectMention };

type MentionRow = {
  id: unknown;
  role_title: unknown;
  network_projects: unknown;
  organisations: unknown;
};

/** An embedded relation arrives as one object, or as a list holding it. */
function one(value: unknown): Record<string, unknown> | null {
  const row = Array.isArray(value) ? value[0] : value;
  return row && typeof row === "object" ? (row as Record<string, unknown>) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

/**
 * Projects an organisation named this member on that still wait for an answer.
 * Read as the signed-in member: the row rule lets a person see their own rows
 * before they accept, and nobody else's. A failed read returns an empty list.
 */
export async function listPendingProjectMentions(profileId: string): Promise<PendingProjectMention[]> {
  if (!profileId) return [];
  try {
    const supabase = await createServerSupabase();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from("project_contributors")
      .select("id, role_title, network_projects(id, slug, name, city, created_at), organisations(name, slug)")
      .eq("profile_id", profileId)
      .eq("opted_in", false)
      .limit(60);
    if (error) return [];
    const rows = ((data ?? []) as MentionRow[])
      .map((row) => {
        const project = one(row.network_projects);
        const organisation = one(row.organisations);
        const slug = text(project?.slug);
        const name = text(project?.name);
        if (!project || !slug || !name) return null;
        const orgName = text(organisation?.name);
        const mention: PendingProjectMention = {
          id: String(row.id),
          roleTitle: text(row.role_title),
          project: { id: String(project.id), slug, name, city: text(project.city) },
          organisation: orgName ? { name: orgName, slug: text(organisation?.slug) } : null,
        };
        return { mention, at: text(project.created_at) ?? "" };
      })
      .filter((row): row is { mention: PendingProjectMention; at: string } => row !== null);
    // The mention row carries no date of its own, so the newest project comes first.
    rows.sort((a, b) => b.at.localeCompare(a.at));
    return rows.slice(0, 20).map((row) => row.mention);
  } catch {
    return [];
  }
}
