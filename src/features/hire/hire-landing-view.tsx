import Link from "next/link";
import { CompanyCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { SampleFold } from "@/components/states/sample-fold";
import { HireActions } from "@/features/hire/hire-actions";
import { HireSearchForm } from "@/features/hire/hire-search";
import {
  DemoTag,
  HIRE_TEXT_LINK,
  HireBreadcrumb,
  HireDemoNotice,
  HireFactChips,
  HireIncompleteNotice,
  HireLinkChips,
  HirePeopleSection,
  HirePersonRow,
} from "@/features/hire/hire-ui";
import { MASTHEAD_BODY, MASTHEAD_EYEBROW, MASTHEAD_TITLE } from "@/features/identiti/directory-masthead";
import { isDemoRecordId } from "@/lib/domain/demo";
import { partitionSamples } from "@/lib/domain/sample-records";
import type { HireCompany } from "@/lib/hire/data";
import { hireActionsHeading, hireAudience, type HireFact, type HireMemberListing } from "@/lib/hire/present";
import { hireSearchHref } from "@/lib/hire/search";
import {
  HIRE_SECTION_LIMIT,
  hireListingRule,
  tradeHeading,
  type HireCity,
  type HireMatches,
  type HirePerson,
  type HireRelatedLink,
  type HireTrade,
} from "@/lib/hire/taxonomy";
import { cn } from "@/lib/utils";

/** Companies listed in the city before sample filler (folded) is counted. */
const COMPANY_LIMIT = 6;

/**
 * Where a list longer than one section continues. The directories can filter
 * by skill and city, so a skill trade links to that. They have no filter on
 * professional title or preferred role (their text search reads name, headline
 * and about), so a role trade links to the city alone and the label says so.
 */
function directoryMore(base: "/professionals" | "/gig-workers", noun: string, trade: HireTrade, city: HireCity) {
  const params = new URLSearchParams();
  if (trade.kind === "skill") params.set("skill", trade.label);
  params.set("city", city.label);
  return {
    href: `${base}?${params.toString()}`,
    label: trade.kind === "skill" ? `Search ${noun} by this skill in ${city.label}` : `Browse all ${noun} in ${city.label}`,
  };
}

function CompaniesInCity({
  city,
  companies,
  sampleFold,
}: Readonly<{ city: HireCity; companies: HireCompany[]; sampleFold: boolean }>) {
  // Machine-made filler ("Demonstration studio 4 — Pune") folds away; live and curated records lead.
  const { primary, samples } = partitionSamples(companies, {
    enabled: sampleFold,
    candidate: ({ org }) => ({ id: org.id, name: org.name, slug: org.slug }),
  });
  const shown = primary.slice(0, COMPANY_LIMIT);
  const folded = samples.slice(0, COMPANY_LIMIT);
  if (shown.length === 0 && folded.length === 0) return null;
  const rows = (items: HireCompany[]) =>
    items.map(({ org, demo }) => (
      <DirectoryListItem key={org.id}>
        {/* CompanyCard labels a demonstration id itself; this line is only for one it cannot recognise. */}
        {demo && !isDemoRecordId(org.id) ? (
          <p className="flex flex-wrap items-center gap-2 px-3.5 pt-3 text-xs text-text-secondary sm:px-4">
            <DemoTag about="demonstration record" />
            <span>Demonstration company, not a real business.</span>
          </p>
        ) : null}
        <CompanyCard org={org} />
      </DirectoryListItem>
    ));
  return (
    <section aria-labelledby="hire-companies" className="min-w-0 space-y-2.5">
      <h2 id="hire-companies" className="type-title min-w-0 break-words text-foreground">
        Companies in {city.label}
      </h2>
      {shown.length > 0 ? <DirectoryList aria-label={`Companies in ${city.label}`}>{rows(shown)}</DirectoryList> : null}
      <SampleFold count={folded.length} noun={{ one: "company", other: "companies" }} title="Sample companies">
        <DirectoryList aria-label={`Sample companies in ${city.label}`}>{rows(folded)}</DirectoryList>
      </SampleFold>
      <p className="text-sm">
        <Link href="/companies" className={HIRE_TEXT_LINK}>
          All companies
        </Link>
      </p>
    </section>
  );
}

const DEMO_PEOPLE_NOTE =
  "Not real people. Shown so the page can be previewed; never counted and never included in search engine data.";

/**
 * Demonstration people on the page. With the sample fold on they sit in one
 * labelled band, open when they are all the page has; with it off they render
 * as their own section, as before.
 */
function SampleRecords({ people, fold, open }: Readonly<{ people: HirePerson[]; fold: boolean; open: boolean }>) {
  if (people.length === 0) return null;
  if (!fold) return <HirePeopleSection id="hire-demo" title="Demonstration records" note={DEMO_PEOPLE_NOTE} people={people} />;
  return (
    <section id="hire-demo" aria-label="Sample records" className="min-w-0 scroll-mt-24">
      <SampleFold
        count={people.length}
        noun={{ one: "passport", other: "passports" }}
        title="Sample records"
        defaultOpen={open}
        contentClassName="space-y-3"
      >
        <p className="text-sm leading-6 text-text-secondary">{DEMO_PEOPLE_NOTE}</p>
        <DirectoryList aria-label="Sample records">
          {people.slice(0, HIRE_SECTION_LIMIT).map((person) => (
            <DirectoryListItem key={person.profile.id}>
              <HirePersonRow person={person} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      </SampleFold>
    </section>
  );
}

export function HireLandingView({
  trade,
  city,
  title,
  lead,
  facts = [],
  matches,
  related,
  companies,
  truncated,
  incomplete = false,
  sampleFold = false,
  member = null,
}: Readonly<{
  trade: HireTrade;
  city: HireCity;
  title: string;
  /** hireIntroLead: one sentence with the live count. */
  lead: string;
  /** hireLandingFacts: count chips. */
  facts?: readonly HireFact[];
  matches: HireMatches;
  related: { cities: HireRelatedLink[]; trades: HireRelatedLink[] };
  companies: HireCompany[];
  truncated: boolean;
  incomplete?: boolean;
  /** The discovery-sample-fold switch. */
  sampleFold?: boolean;
  /** The signed-in member's own listing; null for a visitor. */
  member?: HireMemberListing | null;
}>) {
  const heading = tradeHeading(trade);
  const live = matches.professionals.length + matches.gigWorkers.length;
  const demo = [...matches.demoProfessionals, ...matches.demoGigWorkers];
  const cityQuery = `?city=${encodeURIComponent(city.label)}`;
  const moreProfessionals = directoryMore("/professionals", "professionals", trade, city);
  const moreGigWorkers = directoryMore("/gig-workers", "gig workers", trade, city);
  const audience = hireAudience(trade);
  return (
    <div className="min-w-0">
      <HireBreadcrumb
        items={[
          { label: "Hire", href: "/hire" },
          { label: heading, href: hireSearchHref({ trade: trade.label }) },
          { label: city.label },
        ]}
      />
      <header className="mb-5 min-w-0 border-b border-border pb-5 sm:mb-6 sm:pb-6">
        <p className={MASTHEAD_EYEBROW}>Hire · {city.label}</p>
        <h1 className={cn(MASTHEAD_TITLE, "mt-1.5")}>{title}</h1>
        <p className={MASTHEAD_BODY}>{lead}</p>
        <HireFactChips facts={facts} className="mt-3.5" />
      </header>
      {incomplete ? (
        <div className="mb-5">
          <HireIncompleteNotice>
            Some records could not be loaded just now. People may be missing from this page, and the counts above are
            lower bounds. This page is not indexed by search engines while that is so.
          </HireIncompleteNotice>
        </div>
      ) : null}
      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <div className="min-w-0 space-y-7">
          {live === 0 ? (
            <HireDemoNotice>
              Every record on this page is a demonstration record. They show how a hiring page works and are not real
              people. This page is not indexed by search engines.
            </HireDemoNotice>
          ) : null}
          <HirePeopleSection
            id="hire-professionals"
            title="Professionals"
            people={matches.professionals}
            moreHref={matches.professionals.length > HIRE_SECTION_LIMIT ? moreProfessionals.href : undefined}
            moreLabel={moreProfessionals.label}
          />
          <HirePeopleSection
            id="hire-gig-workers"
            title="Gig workers"
            people={matches.gigWorkers}
            moreHref={matches.gigWorkers.length > HIRE_SECTION_LIMIT ? moreGigWorkers.href : undefined}
            moreLabel={moreGigWorkers.label}
          />
          <SampleRecords people={demo} fold={sampleFold} open={live === 0} />
          <p className="max-w-2xl text-[13px] leading-5 text-muted-foreground">
            <span className="font-medium text-text-secondary">How this page is built. </span>
            {hireListingRule(trade, city, matches)}
            {truncated ? " The directory is larger than one scan reads, so this list may be incomplete." : ""}
          </p>
          <CompaniesInCity city={city} companies={companies} sampleFold={sampleFold} />
        </div>
        <aside className="min-w-0 space-y-7 lg:self-start">
          <HireActions
            layout="stack"
            headingId="hire-landing-actions"
            heading={hireActionsHeading(audience, city.label)}
            audience={audience}
            city={city.label}
            member={member}
          />
          <section aria-labelledby="hire-search-again" className="surface-card min-w-0 p-4 sm:p-5">
            <h2 id="hire-search-again" className="type-card mb-3 text-foreground">
              Search another trade or city
            </h2>
            <HireSearchForm idPrefix="hire-landing-search" query={{ trade: trade.label, city: city.label }} layout="stack" />
          </section>
          <HireLinkChips id="hire-other-cities" title={`${heading} in other cities`} links={related.cities} />
          <HireLinkChips id="hire-other-trades" title={`Other trades in ${city.label}`} links={related.trades} />
          <nav aria-labelledby="hire-more">
            <h2 id="hire-more" className="type-card text-foreground">
              More in {city.label}
            </h2>
            <ul className="mt-1.5 space-y-0.5 text-sm">
              <li>
                <Link href={`/professionals${cityQuery}`} className={HIRE_TEXT_LINK}>
                  All professionals in {city.label}
                </Link>
              </li>
              <li>
                <Link href={`/gig-workers${cityQuery}`} className={HIRE_TEXT_LINK}>
                  All gig workers in {city.label}
                </Link>
              </li>
              <li>
                <Link href="/hire" className={HIRE_TEXT_LINK}>
                  All trades and cities
                </Link>
              </li>
            </ul>
          </nav>
        </aside>
      </div>
    </div>
  );
}
