/** Status values stored on network_projects. Anything else is ignored, not queried. */
export const PROJECT_STATUSES = ["completed", "in_progress", "handover"] as const;

export type ProjectDirectoryStatus = (typeof PROJECT_STATUSES)[number];

/** A `?status=` value. A repeated parameter (an array) uses its first value; anything that is not text is ignored. */
export function parseProjectStatus(value: unknown): ProjectDirectoryStatus | undefined {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  const raw = typeof first === "string" ? first.trim() : "";
  if (!raw) return undefined;
  return (PROJECT_STATUSES as readonly string[]).includes(raw) ? (raw as ProjectDirectoryStatus) : undefined;
}

export function projectStatusLabel(status: string): string {
  if (status === "in_progress") return "In progress";
  if (status === "handover") return "Handover";
  if (status === "completed") return "Completed";
  return status.replaceAll("_", " ");
}
