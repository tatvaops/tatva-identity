export const product = {
  name: process.env.NEXT_PUBLIC_PRODUCT_NAME ?? "Tatva Identity",
  tagline:
    process.env.NEXT_PUBLIC_PRODUCT_TAGLINE ??
    "Verified professional identity for every kind of work",
  ecosystem: process.env.NEXT_PUBLIC_ECOSYSTEM_NAME ?? "Tatva",
} as const;

/**
 * First-party analytics writes: product_events, profile / organisation / project
 * view counters and search appearances. On unless FIRST_PARTY_ANALYTICS is
 * "off" (also "false" or "0"). Turn it off for local development and automated
 * browser tests so that test traffic never lands in a shared database.
 * Server-only: the variable is not exposed to the browser.
 */
export function firstPartyAnalyticsEnabled(env: Record<string, string | undefined> = process.env) {
  const raw = (env.FIRST_PARTY_ANALYTICS ?? "").trim().toLowerCase();
  return !(raw === "off" || raw === "false" || raw === "0");
}

export const searchPlaceholder =
  "Search brands, people, skills, jobs or projects";
