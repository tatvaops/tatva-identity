/**
 * Availability values a member can publish, in the order the directory offers
 * them. Lives outside the client toolbar so server components can read it too.
 */
export const PEOPLE_AVAILABILITY_OPTIONS: ReadonlyArray<readonly [string, string]> = [
  ["available_immediately", "Available immediately"],
  ["open_to_gigs", "Open to gigs"],
  ["open_to_jobs", "Open to jobs"],
  ["open_to_opportunities", "Open to opportunities"],
  ["not_looking", "Not looking"],
];
