import Link from "next/link";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { ServiceRow, pricingLabel } from "@/features/search/service-row";
import { serviceTitles } from "@/features/search/service-titles";
import { FOCUS_RING, plural } from "@/features/search/utility-kit";
import { DirectoryAction, DirectoryToolbar } from "@/features/identiti/directory-kit";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { countLiveRows, liveCountLead, type SampleLine, type ToolbarSelect } from "@/features/identiti/directory-shared";
import { SampleListingsFold } from "@/features/identiti/org-card";
import { listPageHref } from "@/components/layout/page-count";
import { PageNav } from "@/components/layout/page-nav";
import { countLive } from "@/lib/data/count-live";
import { firstParam } from "@/lib/data/list-guards";
import { getCachedServices } from "@/lib/data/network";
import { hardDirectoryError, parsePageParam } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { SAMPLE_FOLD_FEATURE, partitionSamples } from "@/lib/domain/sample-records";
import { orderServicesDetailFirst, pageSlice } from "@/lib/domain/service-order";
import { isFeatureEnabled } from "@/lib/features/flags";
import type { OrgService } from "@/lib/types/identity";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Services",
  description: "Services that organisations publish on their business passports. Each one names who provides it.",
};

/** The loader returns at most this many rows; at the cap the page says so instead of calling it a total. */
const LOADER_CAP = 80;
/** Cards per page, as on /companies. */
const PAGE_SIZE = 24;

const TEXT_LINK = cn("inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING);

function distinct(values: ReadonlyArray<string | null | undefined>) {
  const seen = new Map<string, string>();
  for (const value of values) {
    const text = value?.trim();
    if (text && !seen.has(text.toLowerCase())) seen.set(text.toLowerCase(), text);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

/** A service is demonstration content when its organisation is (curated services keep their own random ids). */
function isDemoService(service: OrgService) {
  return isDemoRecordId(service.organisationId) || isDemoRecordId(service.id);
}

function sampleLine(service: OrgService): SampleLine {
  const { title, secondary } = serviceTitles(service);
  return {
    id: service.id,
    href: service.organisationSlug ? brandPublicHref(service.passportKind ?? "other", service.organisationSlug) : null,
    title,
    meta: secondary,
    demoId: service.organisationId,
  };
}

/**
 * The masthead's live size: services of live organisations. Counted on the
 * rows in hand when the loader returned every service, and with a head count
 * when it stopped at its cap. A search shows no network size.
 */
function liveServiceCount(all: readonly OrgService[], searching: boolean, failed: boolean): Promise<number | null> {
  if (searching || failed) return Promise.resolve(null);
  if (all.length < LOADER_CAP) return Promise.resolve(countLiveRows(all, (service) => service.organisationId));
  return countLive("organisation_services", {}, { idColumn: "organisation_id", anon: true });
}

/** City and pricing selects, each shown only when there is a choice to make (or one is already applied). */
function filterSelects(all: readonly OrgService[], city?: string, pricing?: string): ToolbarSelect[] {
  const cities = distinct(all.flatMap((service) => service.locations));
  const pricingModels = distinct(all.map((service) => service.pricingModel));
  const selects: ToolbarSelect[] = [];
  if (cities.length > 1 || city) {
    selects.push({
      name: "city",
      label: "City",
      value: city,
      anyLabel: "Any city",
      options: distinct([...cities, city]).map((value) => [value, value] as const),
    });
  }
  if (pricingModels.length > 1 || pricing) {
    selects.push({
      name: "pricing",
      label: "Pricing",
      value: pricing,
      anyLabel: "Any pricing",
      options: distinct([...pricingModels, pricing]).map((value) => [value, pricingLabel(value) ?? value] as const),
    });
  }
  return selects;
}

/**
 * The line above the cards. It counts listed services (live and curated);
 * the sample fold counts its own. Null when only samples are listed and no
 * filter is applied: the open fold speaks for itself.
 */
function servicesSummary(
  input: Readonly<{
    paged: Readonly<{ first: number; last: number }>;
    listed: number;
    visible: number;
    loaded: number;
    filtered: boolean;
    onlySamples: boolean;
    pastEnd: boolean;
    /** The loader stopped at its cap, so `loaded` is not the directory's size. */
    capped: boolean;
  }>,
): string | null {
  const { paged, listed, visible, loaded, filtered } = input;
  if (input.onlySamples) return filtered ? "Only sample listings match" : null;
  if (visible === 0 || input.pastEnd) {
    return filtered ? `${listed} of ${loaded} ${plural(loaded, "service")}` : `${loaded} ${plural(loaded, "service")}`;
  }
  const first = input.capped && !filtered ? "the first " : "";
  const matched = filtered ? ` matching (${loaded} loaded)` : "";
  return `${paged.first}\u2013${paged.last} of ${first}${listed} ${plural(listed, "service")}${matched}. Described services first, then A to Z.`;
}

function ServicesEmpty({ filtered }: Readonly<{ filtered: boolean }>) {
  return (
    <EmptyState
      title={filtered ? "No services match these filters" : "No services published yet"}
      body={
        filtered
          ? "No published catalogue matches. Clear a filter or try a shorter word."
          : "A service appears here when an organisation adds it to its business passport."
      }
      action={
        filtered ? (
          <Link href="/services" className={TEXT_LINK}>
            Show all services
          </Link>
        ) : null
      }
    />
  );
}

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; city?: string | string[]; pricing?: string | string[]; page?: string | string[] }>;
}) {
  const params = await searchParams;
  // A repeated parameter (?q=a&q=b) arrives as an array: the first value is used.
  const query = firstParam(params.q);
  const city = firstParam(params.city);
  const pricing = firstParam(params.pricing);
  const [services, fold] = await Promise.all([getCachedServices(query), isFeatureEnabled(SAMPLE_FOLD_FEATURE)]);
  const noticeError = hardDirectoryError(services.meta, services.data.length);

  const all = services.data;
  const live = await liveServiceCount(all, Boolean(query), Boolean(noticeError));
  const loaded = fold ? partitionSamples(all).primary.length : all.length;
  // The services the summary counts, less the live ones: the Demo ones listed beside them, named so the numbers agree.
  // Only when every service was loaded; at the cap the live count is a head count of the whole directory.
  const demoListed = typeof live === "number" && all.length < LOADER_CAP ? loaded - live : null;
  const count = liveCountLead(live, "service", all.some(isDemoService), demoListed);

  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const matching = all.filter((service) => {
    if (city && !service.locations.some((place) => same(place, city))) return false;
    if (pricing && !(service.pricingModel && same(service.pricingModel, pricing))) return false;
    return true;
  });
  const filtered = Boolean(query || city || pricing);
  // Live and curated services are listed; machine-made sample services fold below them while the switch is on.
  const { primary, samples } = partitionSamples(matching, { enabled: fold });
  // Services that say what they are (a description or pricing of their own) lead; the rest follow A to Z.
  const ordered = orderServicesDetailFirst(primary);
  const paged = pageSlice(ordered, parsePageParam(params.page), PAGE_SIZE);
  const visible = paged.rows;
  const folded = paged.page === 1 ? samples : [];
  const pastEnd = paged.page > 1 && visible.length === 0 && matching.length > 0;
  const onlySamples = visible.length === 0 && folded.length > 0;

  const summary = servicesSummary({
    paged,
    listed: primary.length,
    visible: visible.length,
    loaded,
    filtered,
    onlySamples,
    pastEnd,
    capped: all.length >= LOADER_CAP,
  });
  // The fold sits under the cards; with no cards it follows the toolbar or the summary line.
  let foldGap: string | undefined = "mt-5";
  if (onlySamples) foldGap = summary ? undefined : "mt-3";

  return (
    <div className="min-w-0">
      <DirectoryMasthead
        micro="Services"
        title="Services on offer"
        count={count}
        body="Catalogues that organisations publish on their business passports. Each service names who provides it."
        actionTone="quiet"
        rule={false}
      >
        <DirectoryAction href="/companies/new">List your services</DirectoryAction>
      </DirectoryMasthead>
      <QueryNotice configured={services.meta.configured} error={noticeError} variant="inline" />
      {noticeError ? null : (
        <>
          <DirectoryToolbar
            path="/services"
            label="Filter services"
            search={{ name: "q", label: "Search services", value: query, placeholder: "Search by service or description" }}
            selects={filterSelects(all, city, pricing)}
          />
          {summary ? (
            <div className="mb-3 mt-3 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1" aria-live="polite">
              <p className="text-[13px] tabular-nums text-muted-foreground">{summary}</p>
              {onlySamples && filtered ? (
                <Link href="/services" className={cn(TEXT_LINK, "text-[13px]")}>
                  Clear filters
                </Link>
              ) : null}
            </div>
          ) : null}
          {pastEnd ? (
            <EmptyState
              title="No more services on this page"
              body="This is past the end of the list. Go back to the first page or change the filters."
              action={
                <Link href={listPageHref("/services", { q: query, city, pricing })} className={TEXT_LINK}>
                  First page
                </Link>
              }
            />
          ) : null}
          {!pastEnd && visible.length === 0 && !onlySamples ? <ServicesEmpty filtered={filtered} /> : null}
          {visible.length > 0 ? (
            <ul aria-label="Services" className="grid min-w-0 gap-2.5 md:grid-cols-2 md:gap-3 xl:grid-cols-3">
              {visible.map((service) => (
                <li key={service.id} className="flex min-w-0">
                  <ServiceRow service={service} className="w-full" />
                </li>
              ))}
            </ul>
          ) : null}
          <PageNav
            path="/services"
            page={paged.page}
            hasMore={paged.hasMore}
            params={{ q: query, city, pricing }}
            total={primary.length}
            pageSize={PAGE_SIZE}
          />
          <SampleListingsFold
            lines={folded.map(sampleLine)}
            noun="service"
            label="Sample services"
            open={visible.length === 0}
            className={foldGap}
          />
        </>
      )}
    </div>
  );
}
