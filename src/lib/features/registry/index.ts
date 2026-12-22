import type { FeatureDef } from "@/lib/features/types";
import { COMPANY_FEATURES } from "./company";
import { DISCOVERY_FEATURES } from "./discovery";
import { MESSAGING_FEATURES } from "./messaging";
import { PASSPORT_FEATURES } from "./passport";
import { POSTING_FEATURES } from "./posting";
import { PROFILE_FEATURES } from "./profile";
import { PROJECTS_FEATURES } from "./projects";
import { SETTINGS_FEATURES } from "./settings";

/** Every operator-switchable feature, in panel order. */
export const FEATURE_REGISTRY: readonly FeatureDef[] = [
  ...PROFILE_FEATURES,
  ...POSTING_FEATURES,
  ...PASSPORT_FEATURES,
  ...COMPANY_FEATURES,
  ...MESSAGING_FEATURES,
  ...SETTINGS_FEATURES,
  ...PROJECTS_FEATURES,
  ...DISCOVERY_FEATURES,
];

const KEYS = new Set(FEATURE_REGISTRY.map((feature) => feature.key));

export function isKnownFeatureKey(key: string): boolean {
  return KEYS.has(key);
}
