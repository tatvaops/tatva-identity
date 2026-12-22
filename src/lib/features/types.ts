export const FEATURE_AREAS = {
  profile: "Person profile",
  passport: "Passport & documents",
  company: "Company & organisation",
  messaging: "Messaging & network",
  settings: "Settings, onboarding & sign-in",
  projects: "Projects, journals, insights & graph",
  posting: "Job posting & professional pages",
  discovery: "Discovery, home & navigation",
} as const;

export type FeatureArea = keyof typeof FEATURE_AREAS;

export type FeatureDef = {
  /** Stable kebab-case key, prefixed with the area (e.g. "profile-completeness-meter"). */
  key: string;
  area: FeatureArea;
  label: string;
  description: string;
  /** A route where the feature can be seen, for the operator panel link. */
  surface: string;
  /** State when no operator has saved a switch. Defaults to on. */
  defaultEnabled?: boolean;
  /**
   * Set on switches with a wide effect, such as how everyone signs in. They are
   * left out of an area's "All on" / "All off", and the console asks before
   * changing one. The text says what changes, for that question.
   */
  sensitive?: string;
};

/** Resolved on/off state per feature key. A key missing from the map is on. */
export type FeatureFlagMap = Readonly<Record<string, boolean>>;
