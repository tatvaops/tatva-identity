import { Card } from "@/components/ui/card";
import type { LinkedTatvaProject } from "@/lib/tatva-ops/linked-projects";

/**
 * Read-only list of projects from the same TatvaOps stack that issued the
 * mobile sign-in. Does not create Identiti network_projects or Vertex hire.
 */
export function TatvaOpsProjectsPanel({
  projects,
  source,
}: Readonly<{
  projects: LinkedTatvaProject[];
  source: "tatva-ops" | "none";
}>) {
  if (source !== "tatva-ops" || projects.length === 0) return null;
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-sm font-semibold">Projects from TatvaOps</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Linked through your mobile sign-in on this TatvaOps stack. These are not Identiti passport projects until you
        publish them here.
      </p>
      <ul className="mt-3 divide-y divide-border">
        {projects.slice(0, 12).map((project) => (
          <li key={project.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
            <span className="text-sm font-medium text-foreground">{project.name}</span>
            {/* City and status when known; never the record's internal id. */}
            {project.city || project.status ? (
              <span className="text-xs text-muted-foreground">{[project.city, project.status].filter(Boolean).join(" · ")}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
