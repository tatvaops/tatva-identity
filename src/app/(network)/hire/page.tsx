import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { livePeopleCount } from "@/app/(network)/people/people-proof-data";
import { HireIndexView } from "@/features/hire/hire-index-view";
import { QueryNotice } from "@/components/states/empty-state";
import { hardDirectoryError } from "@/lib/data/query";
import { SAMPLE_FOLD_FEATURE } from "@/lib/domain/sample-records";
import { entityMetadata } from "@/lib/domain/seo";
import { getHireData, type HireData } from "@/lib/hire/data";
import { readHireMemberListing } from "@/lib/hire/member";
import { hireActionsHeading, hireIndexCountLine, hireSearchAudience } from "@/lib/hire/present";
import {
  hasHireSearch,
  hireSearchHeading,
  hireSearchLine,
  hireSearchOptions,
  parseHireSearch,
  searchHireIndex,
  topHirePairs,
  type HireSearchQuery,
  type HireSearchResult,
} from "@/lib/hire/search";
import {
  countLivePeople,
  curatedTradesWithoutLive,
  groupHireIndex,
  hireListedPeople,
  hirePageIndexable,
  listDemoHirePairs,
  liveHireCities,
  matchHirePeople,
} from "@/lib/hire/taxonomy";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

export const revalidate = 60;

const TITLE = "Hire by trade and city";
const NEUTRAL_DESCRIPTION = "Public IDENTITI passports grouped by trade and city.";
const LEAD = "Search public passports by the trade and city members give. Sample records are labelled and never counted.";
/** People shown under the best result before "See all". */
const PREVIEW_PEOPLE = 3;

type SearchParams = Promise<Record<"trade" | "city", string | string[] | undefined>>;

function describe(livePeople: number, trades: number, cities: number) {
  // Zero here means "nothing to group", not "nobody is listed": the people directories can list live
  // passports that name no trade or no public city, and those are not counted on this page.
  if (livePeople === 0) {
    return "Public IDENTITI passports grouped by trade and city. No live passport names both a trade and a city yet, so there is nothing to group.";
  }
  return `${livePeople} public IDENTITI ${livePeople === 1 ? "passport" : "passports"} grouped by trade and city: ${trades} ${trades === 1 ? "trade" : "trades"} across ${cities} ${cities === 1 ? "city" : "cities"}.`;
}

async function load() {
  const data = await getHireData();
  const live = groupHireIndex(data.index, "live");
  // One pair per demonstration record, so a record's skills are not listed as further trades.
  const demo = listDemoHirePairs(data.people, data.index, data.catalogueSkills);
  const livePeople = countLivePeople(data.people, data.catalogueSkills);
  const liveCities = new Set(live.flatMap((group) => group.cities.map((item) => item.city.slug))).size;
  return { data, live, demo, livePeople, liveCities };
}

/** Whether every word a search would print comes from the index rather than from the address bar. */
function searchNamesKnownPlaces(result: HireSearchResult): boolean {
  const trade = !result.query.trade || result.trades.some((match) => match.exact);
  const city = !result.query.city || result.cities.length === 1;
  return trade && city;
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const query = parseHireSearch(await searchParams);
  const { data, live, livePeople, liveCities } = await load();
  if (hasHireSearch(query)) {
    // A search is a view of /hire, not a page of its own: never indexed, canonical /hire, and the
    // title repeats typed text only when it names a trade or city on the index.
    const result = searchHireIndex(data.index, query);
    return entityMetadata({
      title: searchNamesKnownPlaces(result) ? hireSearchHeading(result) : TITLE,
      description: NEUTRAL_DESCRIPTION,
      path: "/hire",
      index: false,
      type: "website",
    });
  }
  return entityMetadata({
    title: TITLE,
    // Counts from a partial read are not repeated where a search engine or a share card would quote them.
    description: data.error ? NEUTRAL_DESCRIPTION : describe(livePeople, live.length, liveCities),
    path: "/hire",
    index: !data.error && hirePageIndexable(livePeople),
    type: "website",
  });
}

/** The first people on the best live page, when the search points at one page. */
function searchPreview(data: HireData, query: HireSearchQuery, result: HireSearchResult | null) {
  const top = result?.live[0];
  if (!result || !top) return null;
  if (!(query.trade && query.city) && result.live.length > 1) return null;
  const matches = matchHirePeople(data.people, top.trade.slug, top.city.slug, data.catalogueSkills);
  return { people: hireListedPeople(matches).slice(0, PREVIEW_PEOPLE) };
}

export default async function HireIndexPage({ searchParams }: { searchParams: SearchParams }) {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.hirePages))) notFound();
  const query = parseHireSearch(await searchParams);
  const [{ data, live, demo, livePeople }, sampleFold, professionals, gigWorkers] = await Promise.all([
    load(),
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
    // The live counts the directory mastheads print (countLive), so the two pages agree.
    livePeopleCount("professionals"),
    livePeopleCount("gig_workers"),
  ]);
  // A failed read with nothing to show is an error; a partial read still renders what loaded.
  const noticeError = hardDirectoryError({ configured: data.configured, error: data.error }, data.people.length);
  if (noticeError) return <QueryNotice configured={data.configured} error={noticeError} />;

  const incomplete = Boolean(data.error);
  const result = hasHireSearch(query) ? searchHireIndex(data.index, query) : null;
  const audience = hireSearchAudience(result);
  const city = result?.cityLabel ?? null;
  const member = await readHireMemberListing(data);
  return (
    <>
      <QueryNotice configured={data.configured} error={null} />
      <HireIndexView
        title={TITLE}
        // A failed read prints no count; a scan cut short prints a lower bound and says so.
        countLine={incomplete ? null : hireIndexCountLine(livePeople, { atLeast: data.truncated })}
        lead={LEAD}
        query={query}
        searchOptions={hireSearchOptions(data.index)}
        shortcuts={topHirePairs(data.index)}
        result={result}
        resultLine={result ? hireSearchLine(result, { incomplete: incomplete || data.truncated }) : null}
        preview={searchPreview(data, query, result)}
        live={live}
        // "No live passport yet" is only known after a complete read.
        quietTrades={incomplete || data.truncated ? [] : curatedTradesWithoutLive(data.index)}
        cities={liveHireCities(data.people, data.index, data.catalogueSkills)}
        demo={demo}
        sampleFold={sampleFold}
        directoryCounts={{ professionals, gigWorkers }}
        actions={{ heading: hireActionsHeading(audience, city), audience, city, member }}
        truncated={data.truncated}
        incomplete={incomplete}
      />
    </>
  );
}
