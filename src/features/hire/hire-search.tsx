import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, MapPin, Search, Wrench } from "lucide-react";
import {
  DirectoryLinkRow,
  DirectoryList,
  DirectoryListItem,
  DirectoryTrailing,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { Button } from "@/components/ui/button";
import {
  DemoTag,
  HIRE_CHIP,
  HIRE_TEXT_LINK,
  HirePersonRow,
  TradeMark,
} from "@/features/hire/hire-ui";
import { formatCount, formatCountLine } from "@/lib/domain/count-line";
import {
  hireDirectoryHref,
  hireSearchHeading,
  type HireSearchPair,
  type HireSearchQuery,
  type HireSearchResult,
} from "@/lib/hire/search";
import type { HirePerson } from "@/lib/hire/taxonomy";
import { cn } from "@/lib/utils";

const FIELD =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-white pl-9 pr-3 text-[15px] text-foreground shadow-[var(--shadow-xs)] outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-muted-foreground hover:border-border-strong focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none";

function SearchField({
  id,
  name,
  label,
  icon,
  value,
  placeholder,
  list,
  enterKeyHint,
}: Readonly<{
  id: string;
  name: "trade" | "city";
  label: string;
  icon: ReactNode;
  value: string;
  placeholder: string;
  list?: string;
  enterKeyHint: "next" | "search";
}>) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-foreground">
        {label}
      </label>
      <div className="relative min-w-0">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground [&_svg]:size-4">
          {icon}
        </span>
        <input
          id={id}
          name={name}
          type="search"
          defaultValue={value}
          placeholder={placeholder}
          list={list}
          maxLength={60}
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint={enterKeyHint}
          className={FIELD}
        />
      </div>
    </div>
  );
}

/**
 * Trade and city search. A plain GET form to /hire, so it works before any
 * script loads on a slow phone; next/form turns it into a client navigation
 * once it has. Suggestions are trades and cities that live members list.
 */
export function HireSearchForm({
  idPrefix,
  query,
  tradeOptions = [],
  cityOptions = [],
  layout = "row",
}: Readonly<{
  idPrefix: string;
  query: HireSearchQuery;
  tradeOptions?: readonly string[];
  cityOptions?: readonly string[];
  layout?: "row" | "stack";
}>) {
  const tradeList = tradeOptions.length > 0 ? `${idPrefix}-trade-options` : undefined;
  const cityList = cityOptions.length > 0 ? `${idPrefix}-city-options` : undefined;
  return (
    <Form
      // Fields are uncontrolled: a new search (a chip, Back) remounts them so they show what was searched.
      key={JSON.stringify([query.trade, query.city])}
      action="/hire"
      role="search"
      aria-label="Search passports by trade and city"
      className={cn(
        "grid min-w-0 gap-3",
        layout === "row" && "sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto] sm:items-end",
      )}
    >
      <SearchField
        id={`${idPrefix}-trade`}
        name="trade"
        label="Trade or skill"
        icon={<Wrench />}
        value={query.trade}
        placeholder="For example, welder"
        list={tradeList}
        enterKeyHint="next"
      />
      <SearchField
        id={`${idPrefix}-city`}
        name="city"
        label="City"
        icon={<MapPin />}
        value={query.city}
        placeholder="For example, Pune"
        list={cityList}
        enterKeyHint="search"
      />
      <Button type="submit" size="touch" className={cn("w-full", layout === "row" && "sm:h-11 sm:w-auto sm:px-5")}>
        <Search aria-hidden />
        Search
      </Button>
      {tradeList ? (
        <datalist id={tradeList}>
          {tradeOptions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      ) : null}
      {cityList ? (
        <datalist id={cityList}>
          {cityOptions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      ) : null}
    </Form>
  );
}

/** The search card that leads /hire, with quick links to the pages that list the most live people. */
export function HireSearchPanel({
  query,
  tradeOptions,
  cityOptions,
  shortcuts,
}: Readonly<{
  query: HireSearchQuery;
  tradeOptions: readonly string[];
  cityOptions: readonly string[];
  shortcuts: readonly HireSearchPair[];
}>) {
  return (
    <div className="passport-directory-hero min-w-0 p-4 sm:p-5">
      <HireSearchForm idPrefix="hire-search" query={query} tradeOptions={tradeOptions} cityOptions={cityOptions} />
      {shortcuts.length > 0 ? (
        <div className="mt-4 border-t border-border pt-3.5">
          <p className="type-meta">Pages with the most live passports</p>
          <ul className="mt-2 flex min-w-0 flex-wrap gap-2">
            {shortcuts.map((pair) => (
              <li key={pair.href} className="max-w-full">
                <Link href={pair.href} className={HIRE_CHIP}>
                  <span className="truncate">{pair.title}</span>
                  <span className="type-meta tabular-nums">
                    {formatCount(pair.real)}
                    <span className="sr-only"> live</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function liveCount(real: number) {
  return formatCountLine(real, { one: "live passport", other: "live passports" });
}

/** One page in the results: its trade mark, title and live count. */
function PairRow({ pair, trailing }: Readonly<{ pair: HireSearchPair; trailing?: string }>) {
  return (
    <DirectoryLinkRow href={pair.href}>
      <TradeMark label={pair.trade.label} />
      <div className="min-w-0 flex-1">
        <p className={DIRECTORY_TITLE}>{pair.title}</p>
        <p className="type-meta mt-0.5 tabular-nums">{liveCount(pair.real)}</p>
      </div>
      <DirectoryTrailing>{trailing ? <span className="hidden text-sm font-medium text-brand sm:inline">{trailing}</span> : null}</DirectoryTrailing>
    </DirectoryLinkRow>
  );
}

function PairChips({ id, title, pairs }: Readonly<{ id: string; title: string; pairs: readonly HireSearchPair[] }>) {
  if (pairs.length === 0) return null;
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h3 id={id} className="type-card text-foreground">
        {title}
      </h3>
      <ul className="mt-2.5 flex min-w-0 flex-wrap gap-2">
        {pairs.map((pair) => (
          <li key={pair.href} className="max-w-full">
            <Link href={pair.href} className={HIRE_CHIP}>
              <span className="truncate">{pair.title}</span>
              <span className="type-meta tabular-nums">
                {formatCount(pair.real)}
                <span className="sr-only"> live</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type HireSearchPreview = Readonly<{ people: readonly HirePerson[] }>;

/**
 * Results of a /hire search. The best live page opens with a preview of its
 * first people; other live pages follow as rows. With no live answer it says
 * so in one sentence, then offers only live alternatives, the labelled sample
 * pages, and the full directories, which also list passports without a trade
 * or city.
 */
export function HireSearchResults({
  result,
  line,
  preview,
  truncated,
}: Readonly<{
  result: HireSearchResult;
  /** hireSearchLine: the plain "no live passport" sentence, or null. */
  line: string | null;
  /** People on the best page, when a trade and a city were both asked. */
  preview: HireSearchPreview | null;
  truncated: boolean;
}>) {
  const [top, ...rest] = result.live;
  const shownPeople = preview?.people ?? [];
  const more = top ? Math.max(0, top.real - shownPeople.length) : 0;
  const cityName = result.cityLabel ?? "that city";
  return (
    <section id="hire-results" aria-labelledby="hire-results-title" className="min-w-0 scroll-mt-24 space-y-5">
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="hire-results-title" className="type-title min-w-0 break-words text-foreground">
            {hireSearchHeading(result)}
          </h2>
          <Link href="/hire" className={HIRE_TEXT_LINK}>
            Clear search
          </Link>
        </div>
        {line ? (
          <p role="status" className="mt-1.5 max-w-2xl text-[15px] leading-6 text-text-secondary">
            {line}
          </p>
        ) : null}
        {truncated ? (
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            The directory is larger than one scan reads, so some people may be missing and counts are lower bounds.
          </p>
        ) : null}
      </div>

      {top ? (
        <DirectoryList aria-label={top.title}>
          <DirectoryListItem>
            <PairRow pair={top} trailing="Open page" />
          </DirectoryListItem>
          {shownPeople.map((person) => (
            <DirectoryListItem key={person.profile.id}>
              <HirePersonRow person={person} />
            </DirectoryListItem>
          ))}
          {shownPeople.length > 0 && more > 0 ? (
            <DirectoryListItem>
              <Link
                href={top.href}
                className="flex min-h-12 items-center justify-center gap-1 px-4 text-sm font-medium text-brand hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                See all {formatCount(top.real)}
                <span className="sr-only"> on {top.title}</span>
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </DirectoryListItem>
          ) : null}
        </DirectoryList>
      ) : null}

      {rest.length > 0 ? (
        <section aria-labelledby="hire-results-more" className="min-w-0">
          <h3 id="hire-results-more" className="type-card mb-2.5 text-foreground">
            {top && shownPeople.length > 0 ? "Also matching" : "More pages"}
          </h3>
          <DirectoryList aria-label="More matching pages">
            {rest.map((pair) => (
              <DirectoryListItem key={pair.href}>
                <PairRow pair={pair} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      ) : null}

      <PairChips id="hire-results-elsewhere" title="Same trade in other cities" pairs={result.elsewhere} />
      <PairChips id="hire-results-in-city" title={`Other trades in ${cityName}`} pairs={result.inCity} />

      {result.samples.length > 0 ? (
        <section aria-labelledby="hire-results-samples" className="min-w-0 rounded-xl border border-dashed border-border-strong bg-white/70 p-3.5 sm:p-4">
          <h3 id="hire-results-samples" className="type-card text-foreground">
            Sample {result.samples.length === 1 ? "page" : "pages"}
          </h3>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            Demonstration records only. They show how a hiring page works, are not real people and are not counted.
          </p>
          <ul className="mt-2.5 flex min-w-0 flex-wrap gap-2">
            {result.samples.map((pair) => (
              <li key={pair.href} className="max-w-full">
                <Link href={pair.href} className={cn(HIRE_CHIP, "border-dashed")}>
                  <span className="truncate">{pair.title}</span>
                  <DemoTag />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="surface-card min-w-0 p-3.5 sm:p-4">
        <p className="text-sm leading-6 text-text-secondary">
          The full directories also list passports that give no trade or city, and search names, headlines and about text.
        </p>
        <ul className="mt-2.5 flex min-w-0 flex-wrap gap-2">
          <li className="max-w-full">
            <Link href={hireDirectoryHref("/gig-workers", result)} className={HIRE_CHIP}>
              Search gig workers
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
          <li className="max-w-full">
            <Link href={hireDirectoryHref("/professionals", result)} className={HIRE_CHIP}>
              Search professionals
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
