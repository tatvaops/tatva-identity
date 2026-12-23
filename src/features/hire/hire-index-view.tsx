import Link from "next/link";
import { ChevronDown, ChevronRight, MapPin } from "lucide-react";
import { SampleFold } from "@/components/states/sample-fold";
import { HireActions } from "@/features/hire/hire-actions";
import { HireSearchPanel, HireSearchResults, type HireSearchPreview } from "@/features/hire/hire-search";
import {
  HIRE_CHIP,
  HireDemoNotice,
  HireDemoPairChip,
  HireIncompleteNotice,
  HireSectionHead,
  TradeMark,
} from "@/features/hire/hire-ui";
import { MASTHEAD_BODY, MASTHEAD_EYEBROW, MASTHEAD_TITLE } from "@/features/identiti/directory-masthead";
import { formatCount, formatCountLine } from "@/lib/domain/count-line";
import { hireDirectoryCountLine, type HireMemberListing } from "@/lib/hire/present";
import { hireSearchHref, type HireSearchPair, type HireSearchQuery, type HireSearchResult } from "@/lib/hire/search";
import {
  hirePath,
  tradeHeading,
  type HireCityCount,
  type HireDemoPair,
  type HireGroup,
  type HireTrade,
} from "@/lib/hire/taxonomy";
import { cn } from "@/lib/utils";

/** Demonstration pairs shown before the rest is folded behind "Show all" (when the sample fold is off). */
export const HIRE_DEMO_PAIR_LIMIT = 8;

/** Trade tiles shown before the rest of the live trades move into plain rows. */
const TILE_LIMIT = 12;
/** City chips shown before the rest move into "All cities". */
const CITY_LIMIT = 24;
/** City links inside one trade tile. */
const TILE_CITY_LIMIT = 3;

const STRETCH =
  "outline-none after:absolute after:inset-0 after:z-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

const DISCLOSURE =
  "inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9 [&::-webkit-details-marker]:hidden";

function liveLine(count: number) {
  return formatCountLine(count, { one: "live passport", other: "live passports" });
}

/** A trade on the index: its live group, or null for a curated trade no live member lists yet. */
type TradeEntry = Readonly<{ trade: HireTrade; group: HireGroup | null }>;

/**
 * One trade. The tile opens the trade's search (every city). A live trade shows
 * its count and its first cities, which link straight to their pages, so the
 * indexable pages stay one crawlable link from /hire. A trade with no live
 * member shows no number at all.
 */
function TradeTile({ entry }: Readonly<{ entry: TradeEntry }>) {
  const { trade, group } = entry;
  const heading = tradeHeading(trade);
  const shown = group ? group.cities.slice(0, TILE_CITY_LIMIT) : [];
  const more = group ? group.cities.length - shown.length : 0;
  const meta = group
    ? [liveLine(group.total), formatCountLine(group.cities.length, { one: "city", other: "cities" })].filter(Boolean).join(" · ")
    : null;
  return (
    <li
      id={`trade-${trade.slug}`}
      className="surface-card lift group relative flex min-w-0 scroll-mt-24 flex-col p-4 motion-reduce:transition-none"
    >
      <div className="flex min-w-0 items-start gap-3">
        <TradeMark label={trade.label} />
        <div className="min-w-0 flex-1">
          <h3 className="type-card min-w-0 break-words text-foreground">
            <Link
              href={hireSearchHref({ trade: trade.label })}
              className={cn(STRETCH, "transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none")}
            >
              {heading}
            </Link>
          </h3>
          {meta ? <p className="type-meta mt-0.5 tabular-nums">{meta}</p> : null}
        </div>
        <ChevronRight
          className="mt-0.5 size-4 shrink-0 text-muted-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none"
          aria-hidden
        />
      </div>
      {shown.length > 0 ? (
        <ul aria-label={`${heading} by city`} className="relative z-10 mt-3 flex min-w-0 flex-wrap items-center gap-1.5">
          {shown.map(({ city, count }) => (
            <li key={city.slug} className="max-w-full">
              <Link
                href={hirePath(trade.slug, city.slug)}
                className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--foreground)_4%,white)] px-3 text-[13px] font-medium text-foreground ring-1 ring-inset ring-border transition-colors duration-150 hover:text-brand hover:ring-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:min-h-8"
              >
                <span className="truncate">{city.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {formatCount(count)}
                  <span className="sr-only"> live</span>
                </span>
              </Link>
            </li>
          ))}
          {more > 0 ? (
            <li className="type-meta pl-1" aria-hidden>
              +{formatCount(more)} more
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * Trades without a tile, as rows that end in a chevron like the tiles do. Only a live trade shows a
 * number. The columns follow the tile grid above (same gap and breakpoints), so rows sit under tiles.
 */
function TradeList({ entries }: Readonly<{ entries: readonly TradeEntry[] }>) {
  return (
    <ul className="grid min-w-0 gap-x-3 sm:grid-cols-2 xl:grid-cols-3">
      {entries.map(({ trade, group }) => (
        <li key={trade.slug} id={`trade-${trade.slug}`} className="min-w-0 scroll-mt-24 border-b border-border">
          <Link
            href={hireSearchHref({ trade: trade.label })}
            className="flex min-h-11 min-w-0 items-center justify-between gap-3 text-sm text-foreground hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="truncate font-medium">{tradeHeading(trade)}</span>
            <span className="flex shrink-0 items-center gap-1.5">
              {group ? (
                <span className="type-meta tabular-nums">
                  {formatCount(group.total)}
                  <span className="sr-only"> live</span>
                </span>
              ) : null}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Trades to browse, trades with people first. Only curated trades (a catalogue
 * skill or a professional title) get a tile, so member-written labels are never
 * promoted: live ones, most people first. Every other live trade, and tiles past
 * the first twelve, follow as plain rows with their number, never folded away.
 * Curated trades no live member lists yet come last, without a number, in a
 * disclosure that is open only when no trade has a live passport.
 */
function TradeTiles({
  groups,
  quiet,
  truncated,
  incomplete,
}: Readonly<{ groups: HireGroup[]; quiet: readonly HireTrade[]; truncated: boolean; incomplete: boolean }>) {
  const live: TradeEntry[] = groups.map((group) => ({ trade: group.trade, group }));
  const tiles = live.filter((entry) => entry.trade.curated).slice(0, TILE_LIMIT);
  const tiled = new Set(tiles.map((entry) => entry.trade.slug));
  const liveRows = live.filter((entry) => !tiled.has(entry.trade.slug));
  const waiting: TradeEntry[] = quiet.map((trade) => ({ trade, group: null }));
  const lowerBound = truncated || incomplete;
  // Quiet trades are passed only after a complete read, so with no live trade "none yet" is known.
  const hasLive = groups.length > 0;
  const numbers = lowerBound ? " Numbers count live members only, and are lower bounds." : " Numbers count live members only.";
  return (
    <section aria-labelledby="hire-trades" className="min-w-0">
      <HireSectionHead
        id="hire-trades"
        title="Browse by trade"
        meta={formatCountLine(groups.length, { one: "trade with live passports", other: "trades with live passports" })}
      >
        {hasLive ? "" : "No live passport gives both a trade and a city yet. "}
        A trade is a professional title, preferred role or skill on a public passport; the city is the one the member
        gives.
        {hasLive ? numbers : ""}
        {hasLive && waiting.length > 0 ? " Trades with no live passport yet are listed at the end." : ""}
      </HireSectionHead>
      {tiles.length > 0 ? (
        <ul className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tiles.map((entry) => (
            <TradeTile key={entry.trade.slug} entry={entry} />
          ))}
        </ul>
      ) : null}
      {liveRows.length > 0 ? (
        <div className="mt-3 min-w-0">
          <TradeList entries={liveRows} />
        </div>
      ) : null}
      {waiting.length > 0 ? (
        <details className="group/quiet mt-3 min-w-0" open={!hasLive}>
          <summary className={DISCLOSURE}>
            {formatCountLine(waiting.length, {
              one: "trade with no live passport yet",
              other: "trades with no live passport yet",
            })}
            <ChevronDown className="size-4 transition-transform group-open/quiet:rotate-180 motion-reduce:transition-none" aria-hidden />
          </summary>
          <div className="mt-2 min-w-0">
            <TradeList entries={waiting} />
          </div>
        </details>
      ) : null}
    </section>
  );
}

/** Said instead of the trade tiles when a complete read found no trade to list. */
function NoLiveTrades({ samples }: Readonly<{ samples: boolean }>) {
  return (
    <section aria-labelledby="hire-trades" className="min-w-0">
      <HireSectionHead id="hire-trades" title="Browse by trade">
        No live passport gives both a trade and a city yet, so no trade is listed here.
        {samples ? " The sample pages below show how these pages work." : ""} The full directories list every public
        passport.
      </HireSectionHead>
    </section>
  );
}

function CityChips({ cities }: Readonly<{ cities: HireCityCount[] }>) {
  const shown = cities.slice(0, CITY_LIMIT);
  const rest = cities.slice(CITY_LIMIT);
  const chip = ({ city, count }: HireCityCount) => (
    <li key={city.slug} className="max-w-full">
      <Link href={hireSearchHref({ city: city.label })} className={HIRE_CHIP}>
        <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate">{city.label}</span>
        <span className="type-meta tabular-nums">
          {formatCount(count)}
          <span className="sr-only"> live</span>
        </span>
      </Link>
    </li>
  );
  return (
    <section aria-labelledby="hire-cities" className="min-w-0">
      <HireSectionHead id="hire-cities" title="Cities" meta={formatCountLine(cities.length, { one: "city", other: "cities" })}>
        Live members who give the city and at least one trade. Someone with several trades counts once.
      </HireSectionHead>
      <ul className="mt-3.5 flex min-w-0 flex-wrap gap-2">{shown.map(chip)}</ul>
      {rest.length > 0 ? (
        <details className="group/cities mt-2 min-w-0">
          <summary className={DISCLOSURE}>
            <span className="group-open/cities:hidden">All {formatCount(cities.length)} cities</span>
            <span className="hidden group-open/cities:inline">Fewer cities</span>
            <ChevronDown className="size-4 transition-transform group-open/cities:rotate-180 motion-reduce:transition-none" aria-hidden />
          </summary>
          <ul className="mt-2 flex min-w-0 flex-wrap gap-2">{rest.map(chip)}</ul>
        </details>
      ) : null}
    </section>
  );
}

function DemoPairList({ pairs, label }: Readonly<{ pairs: HireDemoPair[]; label?: string }>) {
  return (
    <ul aria-label={label} className="flex min-w-0 flex-wrap gap-2">
      {pairs.map((pair) => (
        <li key={`${pair.trade.slug}/${pair.city.slug}`} className="max-w-full">
          <HireDemoPairChip href={hirePath(pair.trade.slug, pair.city.slug)} trade={tradeHeading(pair.trade)} city={pair.city.label} />
        </li>
      ))}
    </ul>
  );
}

const DEMO_PAGES_NOTE =
  "These pages hold demonstration records only, one per record under its main trade. They show how a hiring page works, are not real people, are not counted and are not indexed by search engines.";

/**
 * Sample pages. With the sample fold on they sit in one collapsed, labelled
 * band; with it off they render as before: a notice, the first few chips and a
 * native "Show all" disclosure. Both work without JavaScript.
 */
function SamplePages({ pairs, fold }: Readonly<{ pairs: HireDemoPair[]; fold: boolean }>) {
  if (fold) {
    return (
      <section id="hire-demo" aria-label="Sample pages" className="min-w-0 scroll-mt-24">
        <SampleFold count={pairs.length} noun={{ one: "hiring page", other: "hiring pages" }} title="Sample pages">
          <p className="mb-3 max-w-2xl text-sm leading-6 text-text-secondary">{DEMO_PAGES_NOTE}</p>
          <DemoPairList pairs={pairs} label="Sample pages" />
        </SampleFold>
      </section>
    );
  }
  const first = pairs.slice(0, HIRE_DEMO_PAIR_LIMIT);
  const rest = pairs.slice(HIRE_DEMO_PAIR_LIMIT);
  return (
    <section id="hire-demo" aria-labelledby="hire-demo-title" className="min-w-0 scroll-mt-24 space-y-3.5">
      <h2 id="hire-demo-title" className="type-title text-foreground">
        Demonstration pages
      </h2>
      <HireDemoNotice>{DEMO_PAGES_NOTE}</HireDemoNotice>
      <div className="min-w-0 space-y-2">
        <DemoPairList pairs={first} label="Demonstration pages" />
        {rest.length > 0 ? (
          <details className="group/demo min-w-0">
            <summary className={DISCLOSURE}>
              <span className="group-open/demo:hidden">Show all {pairs.length} demonstration pages</span>
              <span className="hidden group-open/demo:inline">Show fewer</span>
              <ChevronDown className="size-4 transition-transform group-open/demo:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <div className="mt-2">
              <DemoPairList pairs={rest} label="More demonstration pages" />
            </div>
          </details>
        ) : null}
      </div>
    </section>
  );
}

type DirectoryCounts = Readonly<{ professionals: number | null; gigWorkers: number | null }>;

/** The full directories. A live count shows only when the scan read the whole directory. */
function FullDirectories({ counts }: Readonly<{ counts: DirectoryCounts }>) {
  const items: ReadonlyArray<readonly [href: string, label: string, detail: string]> = [
    ["/professionals", "Professionals", hireDirectoryCountLine(counts.professionals) ?? "Office, design and site roles"],
    ["/gig-workers", "Gig workers", hireDirectoryCountLine(counts.gigWorkers) ?? "Skilled trades and crews"],
    ["/companies", "Companies", "Contractors, studios and brands"],
    ["/skills", "Skills", "Every listed skill"],
  ];
  return (
    <nav aria-labelledby="hire-directories" className="min-w-0">
      <h2 id="hire-directories" className="type-title text-foreground">
        Browse the full directories
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
        Every public passport is in the full directories, whether or not it gives a trade and a city.
      </p>
      <ul className="mt-3 grid min-w-0 grid-cols-2 gap-2.5 md:grid-cols-4">
        {items.map(([href, label, detail]) => (
          <li key={href} className="min-w-0">
            {/*
              The detail wraps rather than being cut (a phone tile is half the screen); h-full keeps a row's tiles
              one height. Content sits at the top so titles in a row line up, and the chevron stays centred.
            */}
            <Link
              href={href}
              className="surface-card lift group flex h-full min-h-16 min-w-0 items-start justify-between gap-2 px-3.5 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <span className="min-w-0">
                <span className="type-card block truncate text-foreground group-hover:text-brand">{label}</span>
                <span className="type-meta mt-0.5 block tabular-nums">{detail}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 self-center text-muted-foreground/60" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export type HireIndexViewProps = Readonly<{
  title: string;
  /** hireIndexCountLine: "12 live passports list a trade and a city.", or null. */
  countLine: string | null;
  lead: string;
  query: HireSearchQuery;
  searchOptions: Readonly<{ trades: readonly string[]; cities: readonly string[] }>;
  shortcuts: readonly HireSearchPair[];
  /** Set when a trade or a city was searched. */
  result: HireSearchResult | null;
  resultLine: string | null;
  preview: HireSearchPreview | null;
  /** Trades with live members, most first. */
  live: HireGroup[];
  /**
   * Curated trades no live member lists yet (curatedTradesWithoutLive), shown
   * without a number. Pass none after a failed or partial read, when "none
   * yet" would not be known.
   */
  quietTrades?: readonly HireTrade[];
  cities: HireCityCount[];
  demo: HireDemoPair[];
  /** The discovery-sample-fold switch. */
  sampleFold: boolean;
  directoryCounts: DirectoryCounts;
  actions: Readonly<{ heading: string; audience: string | null; city: string | null; member: HireMemberListing | null }>;
  truncated: boolean;
  incomplete?: boolean;
}>;

export function HireIndexView({
  title,
  countLine,
  lead,
  query,
  searchOptions,
  shortcuts,
  result,
  resultLine,
  preview,
  live,
  quietTrades = [],
  cities,
  demo,
  sampleFold,
  directoryCounts,
  actions,
  truncated,
  incomplete = false,
}: HireIndexViewProps) {
  // After a search the actions follow the results (the next step when no one fits); otherwise they follow the browse lists.
  const actionBand = (
    <HireActions heading={actions.heading} audience={actions.audience} city={actions.city} member={actions.member} />
  );
  return (
    <div className="min-w-0 space-y-9 sm:space-y-11">
      <div className="min-w-0 space-y-4 sm:space-y-5">
        <header className="min-w-0">
          <p className={MASTHEAD_EYEBROW}>Hire</p>
          <h1 className={cn(MASTHEAD_TITLE, "mt-1.5")}>{title}</h1>
          <p className={MASTHEAD_BODY}>
            {countLine ? <span className="font-medium tabular-nums text-foreground">{countLine} </span> : null}
            {lead}
          </p>
        </header>
        <HireSearchPanel
          query={query}
          tradeOptions={searchOptions.trades}
          cityOptions={searchOptions.cities}
          shortcuts={result ? [] : shortcuts}
        />
        {incomplete ? (
          <HireIncompleteNotice>
            Some records could not be loaded just now. Trades, cities or people may be missing, and every count on this
            page is a lower bound.
          </HireIncompleteNotice>
        ) : null}
      </div>

      {result ? <HireSearchResults result={result} line={resultLine} preview={preview} truncated={truncated} /> : null}
      {result ? actionBand : null}

      {live.length > 0 || quietTrades.length > 0 ? (
        <TradeTiles groups={live} quiet={quietTrades} truncated={truncated} incomplete={incomplete} />
      ) : null}
      {/* "None yet" only after a complete read, and not under a search that already said so. */}
      {live.length === 0 && quietTrades.length === 0 && !result && !incomplete && !truncated ? (
        <NoLiveTrades samples={demo.length > 0} />
      ) : null}
      {cities.length > 0 ? <CityChips cities={cities} /> : null}

      {result ? null : actionBand}

      {demo.length > 0 ? <SamplePages pairs={demo} fold={sampleFold} /> : null}

      <FullDirectories counts={directoryCounts} />
    </div>
  );
}
