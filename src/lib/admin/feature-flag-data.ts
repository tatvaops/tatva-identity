import { createAdminSupabase } from "@/lib/supabase/admin";
import { WHATSAPP_SIGNIN_FLAG, whatsappSwitchOverride } from "@/lib/auth/whatsapp-switch";
import { FEATURE_REGISTRY } from "@/lib/features/registry";
import { isFlagsTableMissing } from "@/lib/features/resolve";
import type { FeatureDef } from "@/lib/features/types";

export type AdminFeatureRow = FeatureDef & {
  enabled: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  /**
   * Set when something outside the stored switch decides this feature on this
   * deployment (an environment variable, a missing integration), so the row's
   * On/Off is not what visitors get. Shown as a warning on the row.
   */
  override: string | null;
};

export type AdminFeatureState = {
  /** False when the switches table has not been migrated yet: every feature is on its default and switches are read-only. */
  installed: boolean;
  error: string | null;
  features: AdminFeatureRow[];
};

type StoredRow = {
  key: string;
  enabled: boolean;
  updated_at: string | null;
  updater: { handle: string | null; full_name: string | null } | null;
};

export async function loadAdminFeatureState(): Promise<AdminFeatureState> {
  const admin = createAdminSupabase();
  // Computed on the server only: the note never carries a variable's value, just its effect.
  const overrides: Record<string, string | null> = { [WHATSAPP_SIGNIN_FLAG]: whatsappSwitchOverride() };
  const defaults = FEATURE_REGISTRY.map((feature) => ({
    ...feature,
    enabled: feature.defaultEnabled !== false,
    updatedAt: null,
    updatedBy: null,
    override: overrides[feature.key] ?? null,
  }));
  if (!admin) return { installed: false, error: "The service role is not configured.", features: defaults };
  const { data, error } = await admin
    .from("platform_feature_flags")
    .select("key, enabled, updated_at, updater:profiles!platform_feature_flags_updated_by_fkey(handle, full_name)");
  if (error) {
    const missing = isFlagsTableMissing(error);
    return { installed: !missing, error: missing ? null : error.message, features: defaults };
  }
  const stored = new Map(((data ?? []) as unknown as StoredRow[]).map((row) => [row.key, row]));
  return {
    installed: true,
    error: null,
    features: FEATURE_REGISTRY.map((feature) => {
      const row = stored.get(feature.key);
      return {
        ...feature,
        enabled: row ? row.enabled !== false : feature.defaultEnabled !== false,
        updatedAt: row?.updated_at ?? null,
        updatedBy: row?.updater ? (row.updater.full_name ?? (row.updater.handle ? `@${row.updater.handle}` : null)) : null,
        override: overrides[feature.key] ?? null,
      };
    }),
  };
}
