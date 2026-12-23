import type { ReactNode } from "react";
import { BUILD_PASSPORT_HREF } from "@/components/layout/shell-nav";
import { formatCount, formatCountLine, pluralNoun, type CountNoun } from "@/lib/domain/count-line";
import { isDemoRecordId } from "@/lib/domain/demo";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { partitionSamples, type SampleCandidate } from "@/lib/domain/sample-records";
import { publicMediaUrl } from "@/lib/media/public-url";

/** Class names and pure helpers shared by the directory pages (safe in server components). */

/** Primary call to action used once per directory masthead. */
export const DIRECTORY_CTA =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-brand px-4 text-sm font-medium text-white transition-colors duration-150 ease-out hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:h-10 [&_svg]:size-4";

/**
 * The same action as an outline. Used for a signed-out visitor, for whom a
 * publisher action ("Create organisation") must not outweigh the search field
 * of the directory they came to read.
 */
export const DIRECTORY_CTA_QUIET =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-medium text-foreground transition-colors duration-150 ease-out hover:border-border-strong hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:h-10 [&_svg]:size-4 [&_svg]:text-muted-foreground";

/** White card with hairline border; hover strengthens border and shadow. */
export const DIRECTORY_CARD =
  "group relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-[border-color,box-shadow] duration-200 ease-out hover:border-border-strong hover:shadow-[0_1px_2px_rgb(15_23_42/0.05),0_12px_28px_-16px_rgb(15_23_42/0.18)] focus-within:border-border-strong motion-reduce:transition-none";

/** Stretches a title link over its whole card while keeping one focus ring. */
export const DIRECTORY_CARD_LINK =
  "rounded-sm outline-none after:absolute after:inset-0 after:z-[1] after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

/** Quiet text link used in empty states and section headers. */
export const DIRECTORY_TEXT_LINK =
  "inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0";

/** True when a path resolves to a usable public media URL. */
export function hasMedia(path: string | null | undefined) {
  return Boolean(publicMediaUrl(path));
}

/** First value that says something real; seed copy on demonstration records is skipped. */
export function meaningfulSummary(...values: Array<string | null | undefined>) {
  for (const value of values) {
    const text = value?.trim();
    if (!text) continue;
    if (/fictional|demonstration network|demonstration organisation|demo[- ]?net/i.test(text)) continue;
    return text;
  }
  return null;
}

/**
 * Organisation kind for the line above a card title ("Service provider").
 * The catch-all type "other" and a missing type say nothing, so they give no
 * line at all rather than a raw value.
 */
export function organisationKindLabel(type: string | null | undefined) {
  const key = type?.trim();
  if (!key || key.toLowerCase() === "other") return null;
  const label = organisationTypeLabel(key).trim();
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : null;
}

export function countLabel(count: number, singular: string, plural: string) {
  return `${count.toLocaleString("en-IN")} ${count === 1 ? singular : plural}`;
}

/**
 * True when a record may carry verification chips, ratings and "N verified"
 * counts. A demonstration record is fictional, so nothing was ever checked for
 * it: beside its Demo label a green "Verified" chip would read as fake proof.
 */
export function showsRealChecks(id: string | null | undefined) {
  return !isDemoRecordId(id);
}

/**
 * Keeps a dash with the word before it, so a wrapped title never starts its
 * second line with a lone dash ("Contractor 31" / "- Bengaluru").
 */
export function keepDashWithWord(title: string) {
  return title.replace(/ +([\u2013\u2014-]) +/g, "\u00a0$1 ");
}

/**
 * Splits a list in two without reordering either part. Used to collect
 * passports that have only a name so far after the complete ones.
 */
export function partition<T>(items: ReadonlyArray<T>, isSecond: (item: T) => boolean): { first: T[]; second: T[] } {
  const first: T[] = [];
  const second: T[] = [];
  for (const item of items) (isSecond(item) ? second : first).push(item);
  return { first, second };
}

/* Directory toolbar: field descriptions and the pure helpers behind it (see DirectoryToolbar in directory-kit). */

export type ToolbarText = {
  name: string;
  /** Accessible label of the field. */
  label: string;
  value?: string;
  placeholder: string;
  id?: string;
  /** Small leading icon (16px). The search field always shows a magnifier. */
  icon?: ReactNode;
  /** Short name for the active-filter pill; defaults to `label`. */
  short?: string;
};

export type ToolbarSelect = {
  name: string;
  label: string;
  value?: string;
  /** Text of the empty option, e.g. "Any city". */
  anyLabel: string;
  options: ReadonlyArray<readonly [value: string, label: string]>;
  id?: string;
  short?: string;
};

export type ToolbarToggle = {
  name: string;
  label: string;
  /** Value sent when ticked. Defaults to "1". */
  value?: string;
  checked?: boolean;
  id?: string;
};

/** A filter the toolbar does not own as a field (for example a tab) but should list as active. */
export type ToolbarPill = { label: string; value: string; href: string };

/** Builds `path?…` from the given values, skipping blanks. Keys keep their insertion order. */
export function toolbarHref(path: string, values: Readonly<Record<string, string | undefined>>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    const text = value?.trim();
    if (text) params.set(key, text);
  }
  const query = params.toString();
  if (!query) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${query}`;
}

/**
 * Active filters as removable pills. Each pill links to the same list without
 * that one filter; everything else (and params carried in `hidden`) is kept.
 */
export function toolbarPills(input: {
  path: string;
  search: ToolbarText;
  texts?: ReadonlyArray<ToolbarText>;
  selects?: ReadonlyArray<ToolbarSelect>;
  toggles?: ReadonlyArray<ToolbarToggle>;
  hidden?: Readonly<Record<string, string | undefined>>;
}): ToolbarPill[] {
  const { path, search, texts = [], selects = [], toggles = [], hidden = {} } = input;
  const current: Record<string, string | undefined> = { ...hidden };
  const named: Array<{ name: string; label: string; value: string }> = [];
  for (const field of [search, ...texts]) {
    const value = field.value?.trim();
    if (!value) continue;
    current[field.name] = value;
    named.push({ name: field.name, label: field === search ? "Search" : (field.short ?? field.label), value });
  }
  for (const select of selects) {
    const value = select.value?.trim();
    if (!value) continue;
    current[select.name] = value;
    named.push({
      name: select.name,
      label: select.short ?? select.label,
      value: select.options.find(([option]) => option === value)?.[1] ?? value,
    });
  }
  for (const toggle of toggles) {
    if (!toggle.checked) continue;
    current[toggle.name] = toggle.value ?? "1";
    named.push({ name: toggle.name, label: "", value: toggle.label });
  }
  return named.map(({ name, label, value }) => ({ label, value, href: toolbarHref(path, { ...current, [name]: undefined }) }));
}

/* ------------------------------------------------------------------ */
/* Boards: live counts, the sample fold and the passport link          */
/* ------------------------------------------------------------------ */

/** Masthead lead while a board lists only demonstration records, said instead of a number. */
export const SAMPLE_NETWORK_LEAD = "Sample listings while the network opens.";

/**
 * The lead-in of a board masthead: its live size ("12 open roles."), from a
 * count that leaves demonstration records out (countLive, or countLiveRows on
 * rows in hand). Exactly zero on a board that still lists demonstration
 * records reads SAMPLE_NETWORK_LEAD. Zero on an empty board, and an unknown
 * count (a failed read), give no line: never a fake "0".
 *
 * `demoListed` is how many labelled demonstration records the list below shows
 * beside the live ones: the rows its result line counts, less the live ones.
 * Above 0 the lead names them ("1 organisation, plus 8 Demo organisations."),
 * so the two numbers on the page agree. `demoKind` names what they are when
 * the live noun says something they are not: a Demo role is not an open role
 * ("1 open role, plus 5 Demo roles.").
 */
export function liveCountLead(
  live: number | null | undefined,
  noun: CountNoun,
  listsDemo: boolean,
  demoListed?: number | null,
  demoKind: CountNoun = noun,
): string | null {
  if (live === 0) return listsDemo ? SAMPLE_NETWORK_LEAD : null;
  const line = formatCountLine(live, noun);
  if (!line) return null;
  const demo = formatCountLine(demoListed, demoNoun(demoKind));
  return demo ? `${line}, plus ${demo}.` : `${line}.`;
}

/** The noun for labelled demonstration records: "Demo organisation", "Demo organisations". */
export function demoNoun(noun: CountNoun): CountNoun {
  return typeof noun === "string" ? `Demo ${noun.trim()}` : { one: `Demo ${noun.one}`, other: `Demo ${noun.other}` };
}

/** Live (non-demonstration) records among rows in hand, judged by the id `idOf` picks. */
export function countLiveRows<T>(rows: readonly T[], idOf: (row: T) => string | null | undefined): number {
  let live = 0;
  for (const row of rows) if (!isDemoRecordId(idOf(row))) live += 1;
  return live;
}

/** What a board needs from its loader's result. A ListResult fits. */
export type BoardRead<T> = Readonly<{
  data: readonly T[];
  meta: Readonly<{ configured: boolean; error: string | null }>;
  total?: number;
}>;

/** One page of a board, with the machine-made sample filler set apart for the fold. */
export type BoardPage<T> = {
  /** Rows to list on this page, in board order: live and curated records (every row while the fold is off). */
  rows: T[];
  /** Sample filler for the fold on this page. Empty while the fold is off, or when the fold sits on another page. */
  samples: T[];
  /** Sample rows the board holds, for the fold's band. */
  sampleCount: number;
  /** Listed rows across every page, samples left out. Unknown when the page was read alone and held samples. */
  total?: number;
  /** The total the pager uses for its page count. */
  pagerTotal?: number;
  hasMore: boolean;
  /** The page to show instead of this one when it lies past the end, or null. */
  instead: number | null;
};

/** Rows a board reads in one request to fold its samples once, so live and curated rows lead every page. */
export const BOARD_WINDOW = 100;

function wholePage(value: number) {
  return Math.max(1, Math.floor(value) || 1);
}

/** Past the last page: the last page that lists rows, or page 1 when nothing is known. Null when the page is fine. */
function pastEndPage(page: number, size: number, received: number, total: number | undefined): number | null {
  if (received > 0 || page <= 1) return null;
  if (total === undefined || total <= 0) return 1;
  const last = Math.max(1, Math.ceil(total / size));
  return last < page ? last : 1;
}

/**
 * A page of a board whose rows are all in hand, in board order. Live and
 * curated rows are paged; the sample filler goes to one fold on the first page.
 * A page past the last one names the last page that lists rows (page 1 when
 * the board holds only samples).
 */
export function boardPageFromAll<T extends SampleCandidate>(all: readonly T[], page: number, pageSize: number): BoardPage<T> {
  const { primary, samples } = partitionSamples(all);
  const size = wholePage(pageSize);
  const current = wholePage(page);
  const from = (current - 1) * size;
  const last = Math.max(1, Math.ceil(primary.length / size));
  return {
    rows: primary.slice(from, from + size),
    samples: current === 1 ? samples : [],
    sampleCount: samples.length,
    total: primary.length,
    pagerTotal: primary.length,
    hasMore: from + size < primary.length,
    instead: current > last ? last : null,
  };
}

/**
 * A page of a board read on its own: the fold is off, or the board is larger
 * than BOARD_WINDOW. With the fold on, this page's samples fold in place, and
 * the loader's total stops being the list total when the page held samples
 * (it counts them). A failed read never redirects.
 */
export function boardPageFromOne<T extends SampleCandidate>(
  read: BoardRead<T>,
  page: number,
  pageSize: number,
  fold: boolean,
): BoardPage<T> {
  const { primary, samples } = partitionSamples(read.data, { enabled: fold });
  const size = wholePage(pageSize);
  const current = wholePage(page);
  const total = typeof read.total === "number" && Number.isFinite(read.total) && read.total >= 0 ? read.total : undefined;
  return {
    rows: primary,
    samples,
    sampleCount: samples.length,
    total: samples.length > 0 ? undefined : total,
    pagerTotal: total,
    hasMore: total !== undefined ? current * size < total : read.data.length >= size,
    instead: read.meta.error ? null : pastEndPage(current, size, read.data.length, total),
  };
}

/**
 * One page of a board, with its sample filler folded when `fold` is on (the
 * discovery-sample-fold switch). A board of up to BOARD_WINDOW rows is read
 * whole in one request, so live and curated rows lead every page and the
 * totals leave the samples out. A larger board is read a page at a time and
 * each page folds its own samples. With the fold off it is the plain page
 * read, exactly as before.
 *
 * `read` is the board's own loader for one page. Its result comes back as
 * `read`, for the caller's error notice; `view` is what to render.
 */
export async function readBoardPage<T extends SampleCandidate>(
  read: (options: { page: number; pageSize: number }) => Promise<BoardRead<T>>,
  input: Readonly<{ page: number; pageSize: number; fold: boolean }>,
): Promise<{ read: BoardRead<T>; view: BoardPage<T> }> {
  const page = wholePage(input.page);
  const size = wholePage(input.pageSize);
  if (input.fold) {
    const whole = await read({ page: 1, pageSize: BOARD_WINDOW });
    if (whole.meta.error) return { read: whole, view: boardPageFromOne({ ...whole, data: [] }, page, size, false) };
    const complete = typeof whole.total === "number" ? whole.total <= whole.data.length : whole.data.length < BOARD_WINDOW;
    if (complete) return { read: whole, view: boardPageFromAll(whole.data, page, size) };
  }
  const one = await read({ page, pageSize: size });
  return { read: one, view: boardPageFromOne(one, page, size, input.fold) };
}

/**
 * The line above a paged board: what this page lists, out of how many. It
 * counts listed rows only (the sample fold counts its own) and never invents a
 * total: an unknown total gives the range alone. Null when there is nothing
 * to say: an unfiltered board with nothing listed.
 */
export function boardResultSummary(
  view: Readonly<{ rows: readonly unknown[]; samples: readonly unknown[]; total?: number; hasMore: boolean }>,
  input: Readonly<{ page: number; pageSize: number; noun: CountNoun; filtered: boolean }>,
): string | null {
  const shown = view.rows.length;
  if (shown === 0) {
    if (!input.filtered) return null;
    return view.samples.length > 0 ? "Only sample listings match" : `No ${pluralNoun(2, input.noun)} match`;
  }
  const from = (wholePage(input.page) - 1) * wholePage(input.pageSize) + 1;
  const range = `${formatCount(from)}–${formatCount(from + shown - 1)}`;
  const total = typeof view.total === "number" && Number.isFinite(view.total) ? Math.trunc(view.total) : undefined;
  if (total !== undefined && total > shown) return `Showing ${range} of ${formatCount(total)} ${pluralNoun(total, input.noun)}`;
  if (total === undefined && (from > 1 || view.hasMore)) return `Showing ${range}`;
  return `Showing ${formatCount(shown)} ${pluralNoun(shown, input.noun)}`;
}

/**
 * Where "Build your passport" leads: the passport editor for a member who has
 * one, onboarding for a member who has not started, and sign-in followed by
 * onboarding for a visitor (the header's own link, so the two never part).
 * Never a directory of other people.
 */
export function passportStartLink(viewer: Readonly<{ signedIn: boolean; hasProfile: boolean }>): { href: string; label: string } {
  if (viewer.signedIn && viewer.hasProfile) return { href: "/passport", label: "Open your passport" };
  return { href: viewer.signedIn ? "/onboarding" : BUILD_PASSPORT_HREF, label: "Build your passport" };
}

/**
 * One compact line in a sample fold: the record's title, an optional place or
 * owner, and where it opens. `demoId` labels it when the record's own id is not
 * the demonstration id (a product is labelled by its brand).
 */
export type SampleLine = Readonly<{ id: string; href: string | null; title: string; meta?: string | null; demoId?: string | null }>;
