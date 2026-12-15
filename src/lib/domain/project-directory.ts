/** Status values stored on network_projects. Anything else is ignored, not queried. */
export const PROJECT_STATUSES = ["completed", "in_progress", "handover"] as const;

export type ProjectDirectoryStatus = (typeof PROJECT_STATUSES)[number];

export function parseProjectStatus(value: string | undefined | null): ProjectDirectoryStatus | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  return (PROJECT_STATUSES as readonly string[]).includes(raw) ? (raw as ProjectDirectoryStatus) : undefined;
}

export function projectStatusLabel(status: string): string {
  if (status === "in_progress") return "In progress";
  if (status === "handover") return "Handover";
  if (status === "completed") return "Completed";
  return status.replaceAll("_", " ");
}
