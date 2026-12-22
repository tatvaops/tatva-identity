/**
 * How much of each kind the search page loads and shows. Pure: shared by the
 * server view and its tests.
 */

export type SearchGroup = "people" | "organisations" | "projects" | "jobs" | "gigs" | "skills" | "services" | "posts";

/** Rows shown per group on the combined view; the group's own view shows every match. */
export const SEARCH_PREVIEW: Record<SearchGroup, number> = {
  people: 5,
  organisations: 5,
  projects: 4,
  jobs: 4,
  gigs: 4,
  skills: 18,
  services: 4,
  posts: 3,
};

/** Kinds whose page size `searchNetwork` accepts. Skills come from one small catalogue query. */
export type BrowseKind = Exclude<SearchGroup, "skills">;

/** First page of a single kind when it is opened on its own without a query. */
const BROWSE_FULL: Record<BrowseKind, number> = {
  people: 24,
  organisations: 24,
  projects: 24,
  jobs: 24,
  gigs: 24,
  services: 80,
  posts: 8,
};

/**
 * Page sizes for the search page when there is no query. The combined view
 * loads each preview plus one row (the extra row is how the page knows there is
 * more); the kind opened on its own loads its usual first page. With a query
 * `searchNetwork` ignores these and loads a full page of every kind.
 */
export function browsePageSizes(entity: SearchGroup | "all"): Record<BrowseKind, number> {
  const size = (kind: BrowseKind) => (entity === kind ? BROWSE_FULL[kind] : SEARCH_PREVIEW[kind] + 1);
  return {
    people: size("people"),
    organisations: size("organisations"),
    projects: size("projects"),
    jobs: size("jobs"),
    gigs: size("gigs"),
    services: size("services"),
    posts: size("posts"),
  };
}
