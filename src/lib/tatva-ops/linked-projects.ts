import { fetchTatvaUserProjectsFull, fetchTatvaUserProjectsGrid } from "@/lib/tatva-ops/projects";
import { readTatvaOpsSession } from "@/lib/tatva-ops/session-cookies";
import { visionRefreshToken, parseVisionProfile } from "@/lib/auth/tatva-vision";

export type LinkedTatvaProject = {
  id: string;
  name: string;
  city: string | null;
  status: string | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function projectsFromPayload(payload: unknown): LinkedTatvaProject[] {
  const root = asRecord(payload) ?? {};
  const data = asRecord(root.data) ?? root;
  const list =
    (Array.isArray(data.projects) && data.projects) ||
    (Array.isArray(root.projects) && root.projects) ||
    (Array.isArray(data.items) && data.items) ||
    [];
  const out: LinkedTatvaProject[] = [];
  for (const item of list) {
    const row = asRecord(item) ?? {};
    const project = asRecord(row.project) ?? row;
    const id = pickString(project._id, project.id, row._id, row.id);
    const name = pickString(project.name, project.projectName, project.title, row.name);
    if (!id || !name) continue;
    out.push({
      id,
      name,
      city: pickString(project.city, project.location, project.siteCity),
      status: pickString(project.status, project.stage, project.projectStatus),
    });
  }
  return out;
}

/**
 * Projects from TatvaOps for the signed-in WhatsApp session. Empty when the
 * person has no TatvaOps cookies, the issuer mismatches this stack, or the
 * upstream call fails. Never invents Identiti network_projects rows.
 */
export async function loadLinkedTatvaProjects(): Promise<{
  projects: LinkedTatvaProject[];
  userId: string | null;
  source: "tatva-ops" | "none";
}> {
  const session = await readTatvaOpsSession();
  if (!session?.userId) return { projects: [], userId: null, source: "none" };

  let accessToken = session.accessToken;
  if (session.refreshToken) {
    const refreshed = await visionRefreshToken(session.refreshToken);
    if (refreshed.ok) {
      const next = parseVisionProfile(refreshed.json);
      if (next.token) accessToken = next.token;
    }
  }

  const grid = await fetchTatvaUserProjectsGrid(session.userId, accessToken);
  if (grid && typeof grid === "object" && "error" in grid && grid.error === "rejected") {
    return { projects: [], userId: session.userId, source: "none" };
  }
  let projects = projectsFromPayload(grid);
  if (projects.length === 0) {
    const full = await fetchTatvaUserProjectsFull(session.userId, accessToken);
    if (full && !(typeof full === "object" && "error" in full)) {
      projects = projectsFromPayload(full);
    }
  }
  return { projects, userId: session.userId, source: projects.length > 0 ? "tatva-ops" : "none" };
}
