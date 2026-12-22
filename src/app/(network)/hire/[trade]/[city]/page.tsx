import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QueryNotice } from "@/components/states/empty-state";
import { HireLandingView } from "@/features/hire/hire-landing-view";
import { SAMPLE_FOLD_FEATURE } from "@/lib/domain/sample-records";
import { entityMetadata, missingRecordMetadata } from "@/lib/domain/seo";
import { getHireData, listCompaniesInCity } from "@/lib/hire/data";
import { readHireMemberListing } from "@/lib/hire/member";
import { hireLandingFacts } from "@/lib/hire/present";
import { JsonLd } from "@/lib/seo/json-ld";
import { hireItemListJsonLd } from "@/lib/hire/structured-data";
import {
  buildHireIntro,
  findCity,
  findCombo,
  findTrade,
  hireIntroCounts,
  hireIntroLead,
  hireListedPeople,
  hirePairIndexable,
  hirePageTitle,
  hirePath,
  isHireSlug,
  matchHirePeople,
  relatedHireLinks,
} from "@/lib/hire/taxonomy";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

export const revalidate = 60;

/** Companies read for the city. Live ones lead (six shown); sample filler folds below them. */
const COMPANY_READ = 12;

type Params = Promise<{ trade: string; city: string }>;

/**
 * Resolves a trade and city pair against what public passports actually list.
 * "missing" covers malformed slugs, unknown trades or cities, and pairs no
 * public member matches. "unavailable" is a failed read, which must not turn
 * into a 404 for a page that exists. A pair found after a partial read is
 * "found" with `incomplete` set: it renders what loaded, says so, is never
 * indexed and emits no structured data.
 */
async function resolve(params: Params) {
  const { trade: tradeSlug, city: citySlug } = await params;
  if (!isHireSlug(tradeSlug) || !isHireSlug(citySlug)) return { state: "missing" as const };
  const data = await getHireData();
  if (!data.configured) return { state: "unavailable" as const, data };
  const trade = findTrade(data.index, tradeSlug);
  const city = findCity(data.index, citySlug);
  if (!trade || !city || !findCombo(data.index, trade.slug, city.slug)) {
    // After a failed or partial read "not in the index" proves nothing, so do not answer 404.
    return data.error ? { state: "unavailable" as const, data } : { state: "missing" as const };
  }
  const matches = matchHirePeople(data.people, trade.slug, city.slug, data.catalogueSkills);
  const counts = hireIntroCounts(matches);
  const title = hirePageTitle(trade, city);
  const incomplete = Boolean(data.error);
  const realCount = counts.professionals + counts.gigWorkers;
  return {
    state: "found" as const,
    data,
    trade,
    city,
    matches,
    counts,
    title,
    path: hirePath(trade.slug, city.slug),
    intro: buildHireIntro({ trade, city, ...counts }),
    incomplete,
    indexable: hirePairIndexable(trade, realCount, !incomplete),
  };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const page = await resolve(params);
  if (page.state !== "found") return missingRecordMetadata("Hire");
  return entityMetadata({
    title: page.title,
    // Counts from a partial read are not repeated where a search engine or a share card would quote them.
    description: page.incomplete ? `${page.title} on IDENTITI: public passports by trade and city.` : page.intro,
    path: page.path,
    index: page.indexable,
    type: "website",
  });
}

export default async function HireLandingPage({ params }: { params: Params }) {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.hirePages))) notFound();
  const page = await resolve(params);
  if (page.state === "missing") notFound();
  if (page.state === "unavailable") return <QueryNotice configured={page.data.configured} error={page.data.error} variant="page" />;
  const [companies, sampleFold, member] = await Promise.all([
    listCompaniesInCity(page.city, COMPANY_READ),
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
    readHireMemberListing(page.data),
  ]);
  return (
    <>
      {page.incomplete ? null : (
        <JsonLd
          data={hireItemListJsonLd({
            name: `${page.title} on IDENTITI`,
            path: page.path,
            // Only the rows the page renders, so the list never names someone who is not on it.
            people: hireListedPeople(page.matches).map((person) => person.profile),
          })}
        />
      )}
      <HireLandingView
        trade={page.trade}
        city={page.city}
        title={page.title}
        lead={hireIntroLead({ trade: page.trade, city: page.city, ...page.counts })}
        facts={hireLandingFacts(page.counts)}
        matches={page.matches}
        related={relatedHireLinks(page.data.index, page.trade.slug, page.city.slug)}
        companies={companies}
        truncated={page.data.truncated}
        incomplete={page.incomplete}
        sampleFold={sampleFold}
        member={member}
      />
    </>
  );
}
