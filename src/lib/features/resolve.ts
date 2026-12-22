import type { FeatureDef, FeatureFlagMap } from "@/lib/features/types";

export const FEATURE_KEY_PATTERN = /^[a-z][a-z0-9-]{2,63}$/;

export type FeatureFlagRow = { key: string; enabled: boolean };

/**
 * Turn stored rows into an on/off map. A saved row wins; otherwise the
 * registry default applies (on unless a feature declares defaultEnabled: false).
 * An unreadable table or an unknown key never switches an on-by-default feature off.
 */
export function resolveFeatureFlags(
  rows: readonly FeatureFlagRow[] | null | undefined,
  registry: readonly Pick<FeatureDef, "key" | "defaultEnabled">[] = [],
): FeatureFlagMap {
  const map: Record<string, boolean> = {};
  for (const row of rows ?? []) {
    if (!row || typeof row.key !== "string" || !FEATURE_KEY_PATTERN.test(row.key)) continue;
    map[row.key] = row.enabled !== false;
  }
  for (const feature of registry) {
    if (!(feature.key in map) && feature.defaultEnabled === false) map[feature.key] = false;
  }
  return map;
}

/**
 * The switches table has not been migrated on this database (Postgres 42P01,
 * or PostgREST PGRST205 "not in the schema cache"). A stable state in which
 * every feature is on its registry default, unlike a failed read.
 */
export function isFlagsTableMissing(error: { code?: string | null } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

export function featureEnabled(flags: FeatureFlagMap | null | undefined, key: string): boolean {
  return flags?.[key] !== false;
}

export type FeatureRegistryProblem = { key: string; problem: string };

/** Registry hygiene: keys well-formed, unique and prefixed with their area. */
export function auditFeatureRegistry(registry: readonly FeatureDef[]): FeatureRegistryProblem[] {
  const problems: FeatureRegistryProblem[] = [];
  const seen = new Set<string>();
  for (const feature of registry) {
    if (!FEATURE_KEY_PATTERN.test(feature.key)) problems.push({ key: feature.key, problem: "malformed key" });
    if (seen.has(feature.key)) problems.push({ key: feature.key, problem: "duplicate key" });
    seen.add(feature.key);
    if (!feature.key.startsWith(`${feature.area}-`)) problems.push({ key: feature.key, problem: "key not prefixed with its area" });
    if (!feature.label.trim() || !feature.description.trim()) problems.push({ key: feature.key, problem: "missing label or description" });
    if (!feature.surface.startsWith("/")) problems.push({ key: feature.key, problem: "surface must be a site path" });
  }
  return problems;
}
