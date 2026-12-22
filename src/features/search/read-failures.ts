/**
 * What the search page says when some of its reads failed. Pure: shared by the
 * server view and its tests.
 *
 * `searchNetwork` reads every kind in one go and reports the kinds whose read
 * failed. A failed kind has an empty list, which must not be shown as "no
 * matches": with nothing else to show the page is an error, and with other
 * rows on screen it names the kinds that are missing.
 */
import type { SearchGroup } from "./browse-sizes";

const KIND_LABEL: Record<SearchGroup, string> = {
  people: "people",
  organisations: "organisations",
  projects: "projects",
  jobs: "jobs",
  gigs: "gigs",
  skills: "skills",
  services: "services",
  posts: "posts",
};

/** Section order on the page, so the notice lists kinds as the reader meets them. */
const KIND_ORDER = Object.keys(KIND_LABEL) as SearchGroup[];

export type SearchReadState = {
  /** Set when the view has no rows because a read it depends on failed. */
  hardError: string | null;
  /** Failed kinds missing from a view that still shows other rows, in page order. */
  missingKinds: SearchGroup[];
  /** Heading for the partial notice, or null when nothing is missing. */
  missingTitle: string | null;
};

function sentenceList(words: readonly string[]) {
  if (words.length <= 1) return words[0] ?? "";
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export function searchReadState({
  entity,
  failedKinds,
  partialKinds = [],
  totalShown,
  configured,
  error,
}: Readonly<{
  /** The open view: every kind, or one kind on its own. */
  entity: SearchGroup | "all";
  failedKinds: readonly string[];
  /** Kinds that loaded only in part, so some of their matches may be missing. */
  partialKinds?: readonly string[];
  /** Rows the open view has to show. */
  totalShown: number;
  configured: boolean;
  /** The first failed read's message, as `searchNetwork` reports it in `meta.error`. */
  error: string | null;
}>): SearchReadState {
  const none: SearchReadState = { hardError: null, missingKinds: [], missingTitle: null };
  if (!configured) return none;
  // Only failures the open view depends on: a kind opened on its own is not
  // affected by another kind's failed read.
  const relevant = KIND_ORDER.filter(
    (kind) => (failedKinds.includes(kind) || partialKinds.includes(kind)) && (entity === "all" || entity === kind),
  );
  if (relevant.length === 0) return none;
  if (totalShown === 0) return { hardError: error ?? "Search results could not be loaded.", missingKinds: [], missingTitle: null };
  return {
    hardError: null,
    missingKinds: relevant,
    missingTitle: `Couldn't load ${sentenceList(
      relevant.map((kind) => (failedKinds.includes(kind) ? KIND_LABEL[kind] : `all ${KIND_LABEL[kind]}`)),
    )}`,
  };
}
