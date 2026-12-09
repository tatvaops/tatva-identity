/**
 * Human labels for first-party product_events.name values shown in /admin/activity.
 * Unknown names fall back to spaced snake_case — never invent events.
 */

const LABELS: Record<string, string> = {
  profile_view: "Passport page views",
  organisation_view: "Organisation page views",
  search_appearance: "Search appearances",
  search_query: "Searches run",
  connection_request: "Connection requests",
  connection_accept: "Connections accepted",
  job_apply: "Job applications",
  gig_apply: "Gig applications",
  post_create: "Feed posts published",
  post_reaction: "Post reactions",
  report_filed: "Content reports filed",
  sign_in: "Sign-ins",
  onboarding_complete: "Onboarding completed",
  journal_entry: "Site journal entries",
  media_upload: "Media uploads",
};

export function adminActivityLabel(name: string): string {
  const known = LABELS[name];
  if (known) return known;
  return name.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
}
