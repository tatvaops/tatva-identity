import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonSupabase } from "@/lib/supabase/anon";
import { FEATURE_REGISTRY } from "@/lib/features/registry";
import { featureEnabled, isFlagsTableMissing, resolveFeatureFlags, type FeatureFlagRow } from "@/lib/features/resolve";
import type { FeatureFlagMap } from "@/lib/features/types";

export const FEATURE_FLAGS_TAG = "platform-feature-flags";

/**
 * Operator switches, cached for 30 seconds and refreshed on every operator
 * change.
 *
 * A failed read throws, so it is never stored: the last good entry keeps being
 * served while the refresh is retried, and operator-disabled features stay
 * off through a transient error. Only a cold cache falls back to the registry
 * defaults (getFeatureFlags below). A database without the switches table is
 * not a failure: it is cached as registry defaults like any other answer.
 */
const loadFlags = unstable_cache(
  async (): Promise<FeatureFlagMap> => {
    const supabase = createAnonSupabase();
    if (!supabase) return resolveFeatureFlags([], FEATURE_REGISTRY);
    const read = () => supabase.from("platform_feature_flags").select("key, enabled");
    let { data, error } = await read();
    // One immediate retry: most failed reads are a dropped connection, and a throw is logged.
    if (error && !isFlagsTableMissing(error)) ({ data, error } = await read());
    if (error) {
      if (isFlagsTableMissing(error)) return resolveFeatureFlags([], FEATURE_REGISTRY);
      throw new Error(`platform_feature_flags read failed: ${error.message}`);
    }
    return resolveFeatureFlags(data as FeatureFlagRow[], FEATURE_REGISTRY);
  },
  ["platform-feature-flags"],
  { revalidate: 30, tags: [FEATURE_FLAGS_TAG] },
);

/** Fails open on a cold cache: with no stored answer, every feature is on its registry default. */
export const getFeatureFlags = cache(async (): Promise<FeatureFlagMap> => {
  try {
    return await loadFlags();
  } catch {
    return resolveFeatureFlags([], FEATURE_REGISTRY);
  }
});

export async function isFeatureEnabled(key: string): Promise<boolean> {
  return featureEnabled(await getFeatureFlags(), key);
}
