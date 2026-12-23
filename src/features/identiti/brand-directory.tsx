import Link from "next/link";
import { Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { ORGANISATION_TABS } from "@/features/company/company-directory";
import { DirectoryAction, DirectoryHead, DirectoryTabs, DirectoryToolbar, ResultLine } from "@/features/identiti/directory-kit";
import {
  DIRECTORY_TEXT_LINK,
  SAMPLE_NETWORK_LEAD,
  countLabel,
  demoNoun,
  meaningfulSummary,
  organisationKindLabel,
  showsRealChecks,
  type SampleLine,
} from "@/features/identiti/directory-shared";
import { OrgCard, OrgGrid, SampleListingsFold, coverFirst, leadFeature, type FeatureMode } from "@/features/identiti/org-card";
import type { IdentitiBrand } from "@/lib/data/identiti";
import { formatCount, formatCountLine } from "@/lib/domain/count-line";
import { isDemoRecordId } from "@/lib/domain/demo";
import { partitionSamples } from "@/lib/domain/sample-records";
import { cn } from "@/lib/utils";

type DirectoryKind = "service_brand" | "product_brand";

const COPY: Record<
  DirectoryKind,
  {
    eyebrow: string;
    title: string;
    body: string;
    plural: [string, string];
    hrefBase: string;
    sibling: { href: string; label: string };
    invite: string;
  }
> = {
  service_brand: {
    eyebrow: "Service brands",
    title: "Service brands",
    body: "Contractors, interior teams and allied services, judged by delivered work rather than a brochure.",
    plural: ["service brand", "service brands"],
    hrefBase: "/service-brands",
    sibling: { href: "/product-brands", label: "Product brands" },
    invite: "Publish a service brand",
  },
  product_brand: {
    eyebrow: "Product brands",
    title: "Product brands",
    body: "Materials and interior products organised by application, with proof from real sites.",
    plural: ["product brand", "product brands"],
    hrefBase: "/product-brands",
    sibling: { href: "/service-brands", label: "Service brands" },
    invite: "Publish a product brand",
  },
};

function categoryOf(brand: IdentitiBrand) {
  if (brand.categoryLabel?.trim()) return brand.categoryLabel.trim();
  return organisationKindLabel(brand.type);
}

/**
 * One chip for both checks so rows stay scannable. Demonstration brands get
 * none: a fictional record has no completed check.
 */
export function verificationLabel(brand: Pick<IdentitiBrand, "id" | "gstVerified" | "kycVerified">) {
  if (!showsRealChecks(brand.id)) return null;
  if (brand.gstVerified && brand.kycVerified) return "GST + KYC";
  if (brand.gstVerified) return "GST verified";
  if (brand.kycVerified) return "KYC verified";
  return null;
}

function distinctSorted(values: Array<string | null | undefined>) {
  return [...new Set(values.map((value) => value?.trim()).filter((value): value is string => Boolean(value)))].sort(
    (a, b) => a.localeCompare(b, "en", { sensitivity: "base" }),
  );
}

function matchesFilter(brand: IdentitiBrand, query?: string, city?: string, category?: string) {
  if (city && brand.city?.trim().toLowerCase() !== city.trim().toLowerCase()) return false;
  if (category) {
    const label = categoryOf(brand)?.toLowerCase() ?? "";
    if (label !== category.trim().toLowerCase()) return false;
  }
  if (query) {
    const needle = query.trim().toLowerCase();
    const haystack = [brand.name, brand.tagline, brand.about, categoryOf(brand), brand.city, brand.servingRegions, ...brand.capabilityChips]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

function ReviewLine({ brand }: Readonly<{ brand: IdentitiBrand }>) {
  // A demonstration brand has no real reviewers, so it shows no rating.
  if (brand.averageRating == null || !showsRealChecks(brand.id)) return null;
  const reviews = brand.verifiedReviewCount;
  return (
    <span className="inline-flex items-center gap-1 text-xs tabular-nums text-text-secondary">
      <Star className="size-3 fill-warning text-warning" aria-hidden />
      <span className="font-semibold text-foreground">{brand.averageRating.toFixed(1)}</span>
      {reviews > 0 ? (
        <span className="text-muted-foreground">
          ({reviews} verified {reviews === 1 ? "review" : "reviews"})
        </span>
      ) : null}
    </span>
  );
}

function BrandTile({ brand, href, feature }: Readonly<{ brand: IdentitiBrand; href: string; feature?: FeatureMode }>) {
  const verified = verificationLabel(brand);
  const chips = brand.capabilityChips.filter(Boolean).slice(0, 3);
  const place = [brand.locality, brand.city].filter(Boolean).join(", ") || brand.city;
  const summary = meaningfulSummary(brand.tagline, brand.about) ?? (chips.length > 0 ? chips.join(" · ") : null);
  const capability =
    brand.designCapability && brand.executionCapability
      ? "Design and execution"
      : brand.designCapability
        ? "Design"
        : brand.executionCapability
          ? "Execution"
          : null;

  return (
    <OrgCard
      id={brand.id}
      name={brand.name}
      href={href}
      logoPath={brand.logoPath}
      coverPath={brand.coverPath}
      kicker={categoryOf(brand)}
      place={place}
      facts={[
        brand.servingRegions ? `Serving ${brand.servingRegions}` : null,
        brand.foundedYear ? `Since ${brand.foundedYear}` : null,
      ]}
      summary={summary}
      feature={feature}
      badges={
        <>
          {verified ? <Badge variant="verify">{verified}</Badge> : null}
          {capability ? <Badge variant="outline">{capability}</Badge> : null}
          <ReviewLine brand={brand} />
        </>
      }
    />
  );
}

/**
 * One honest sentence of real counts for the masthead. It counts live brands
 * only: a demonstration brand (curated or sample) is never part of the
 * network's size and never counts as checked. A directory that lists only
 * demonstration brands says so instead of a number; an empty one says nothing.
 * Given `listed`, the brands the grid lists (the result line's count), it also
 * names the Demo brands listed beside the live ones, so the two lines agree.
 */
export function directoryFacts(
  brands: ReadonlyArray<Pick<IdentitiBrand, "id" | "city" | "gstVerified" | "kycVerified">>,
  plural: readonly [string, string],
  listed?: number,
) {
  const live = brands.filter((brand) => !isDemoRecordId(brand.id));
  const size = formatCountLine(live.length, { one: plural[0], other: plural[1] });
  if (!size) return brands.length > 0 ? SAMPLE_NETWORK_LEAD : null;
  const cities = distinctSorted(live.map((brand) => brand.city)).length;
  const verified = live.filter((brand) => verificationLabel(brand) !== null).length;
  const lead = cities > 1 ? `${size} across ${formatCountLine(cities, { one: "city", other: "cities" })}` : size;
  const demo = formatCountLine(typeof listed === "number" ? listed - live.length : 0, demoNoun({ one: plural[0], other: plural[1] }));
  const end = demo ? `, plus ${demo}.` : ".";
  if (verified === 0) return `${lead}${end}`;
  if (verified === live.length) return `${lead}, ${live.length === 1 ? "with" : "all with"} a completed GST or KYC check${end}`;
  return `${lead}, ${formatCount(verified)} with a completed GST or KYC check${end}`;
}

/**
 * The line above the grid. It counts the brands the grid lists (live and
 * curated, each labelled); sample brands are counted by their fold. Null when
 * there is nothing to say: no filters and nothing listed.
 */
export function brandResultSummary(
  input: Readonly<{
    /** Brands the grid lists with these filters. */
    listed: number;
    /** Matching sample brands, folded away. */
    samples: number;
    /** Brands the grid lists without filters. */
    boardListed: number;
    hasFilters: boolean;
    plural: readonly [string, string];
  }>,
): string | null {
  const { listed, samples, boardListed, hasFilters, plural } = input;
  if (listed === 0) {
    if (!hasFilters) return null;
    return samples > 0 ? "Only sample listings match" : `No ${plural[1]} match`;
  }
  if (hasFilters && listed !== boardListed) {
    return `Showing ${listed.toLocaleString("en-IN")} of ${countLabel(boardListed, plural[0], plural[1])}`;
  }
  return `Showing ${countLabel(listed, plural[0], plural[1])}`;
}

function sampleLine(brand: IdentitiBrand, hrefBase: string): SampleLine {
  return { id: brand.id, href: `${hrefBase}/${brand.slug}`, title: brand.name, meta: categoryOf(brand) };
}

export function BrandDirectory({
  kind,
  brands,
  query,
  city,
  category,
  foldSamples = false,
}: Readonly<{
  kind: DirectoryKind;
  brands: IdentitiBrand[];
  query?: string;
  city?: string;
  category?: string;
  /**
   * The discovery-sample-fold switch. On: machine-made sample brands leave the
   * grid for one "Sample listings" band below it, so live and curated brands
   * lead. Off: every brand stays in the grid, as before.
   */
  foldSamples?: boolean;
}>) {
  const copy = COPY[kind];
  const cities = distinctSorted(brands.map((brand) => brand.city));
  const categories = distinctSorted(brands.map(categoryOf));
  const search = query?.trim() || undefined;
  // Only values that exist in the list are treated as filters, so the selects always show the truth.
  const knownCity = cities.find((value) => value.toLowerCase() === city?.trim().toLowerCase());
  const knownCategory = categories.find((value) => value.toLowerCase() === category?.trim().toLowerCase());
  const filtered = brands.filter((brand) => matchesFilter(brand, search, knownCity, knownCategory));
  const hasFilters = Boolean(search || knownCity || knownCategory);
  // Live and curated brands fill the grid; sample filler folds below it while the switch is on.
  const shown = partitionSamples(filtered, { enabled: foldSamples });
  const boardListed = foldSamples ? partitionSamples(brands).primary.length : brands.length;
  const facts = directoryFacts(brands, copy.plural, boardListed);
  const summary = brandResultSummary({
    listed: shown.primary.length,
    samples: shown.samples.length,
    boardListed,
    hasFilters,
    plural: copy.plural,
  });
  const onlySamples = shown.primary.length === 0 && shown.samples.length > 0;
  // Cover cards lead one shared grid; the first widens when they would leave a gap in the row.
  const groups = coverFirst(shown.primary);
  const lead = leadFeature(groups.withCover.length);

  return (
    <div className="min-w-0">
      <DirectoryHead
        eyebrow={copy.eyebrow}
        title={copy.title}
        count={facts}
        body={copy.body}
        action={
          <DirectoryAction href="/companies/new">
            <Plus aria-hidden />
            {copy.invite}
          </DirectoryAction>
        }
      >
        <DirectoryTabs tabs={ORGANISATION_TABS} label="Organisation directories" />
      </DirectoryHead>

      {brands.length > 0 ? (
        <DirectoryToolbar
          path={copy.hrefBase}
          label={`Filter ${copy.plural[1]}`}
          className="mb-4"
          search={{ name: "q", label: `Search ${copy.plural[1]}`, value: search, placeholder: "Name, city or capability" }}
          selects={[
            { name: "city", label: "City", value: knownCity, anyLabel: "Any city", options: cities.map((value) => [value, value] as const) },
            {
              name: "category",
              label: "Category",
              value: knownCategory,
              anyLabel: "Any category",
              options: categories.map((value) => [value, value] as const),
            },
          ]}
        />
      ) : null}

      {summary ? (
        <ResultLine summary={summary}>
          {onlySamples && hasFilters ? (
            <Link href={copy.hrefBase} className={cn(DIRECTORY_TEXT_LINK, "text-[13px]")}>
              Clear filters
            </Link>
          ) : null}
        </ResultLine>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No matching brands" : "No brands published yet"}
          body={
            hasFilters
              ? "Nothing matches these filters. Try another city or category, or clear them."
              : "Brands appear once an organisation publishes its passport with delivered work. Verification shows only after a check completes."
          }
          action={
            hasFilters ? (
              <Link href={copy.hrefBase} className={DIRECTORY_TEXT_LINK}>
                Clear filters
              </Link>
            ) : (
              <Link href="/companies/new" className={DIRECTORY_TEXT_LINK}>
                Publish an organisation
              </Link>
            )
          }
        />
      ) : null}

      {groups.ordered.length > 0 ? (
        <OrgGrid label={copy.title}>
          {groups.ordered.map((brand, index) => (
            <li key={brand.id} className={cn("min-w-0", index === 0 ? lead.span : "")}>
              <BrandTile brand={brand} href={`${copy.hrefBase}/${brand.slug}`} feature={index === 0 ? lead.mode : "none"} />
            </li>
          ))}
        </OrgGrid>
      ) : null}

      <SampleListingsFold
        lines={shown.samples.map((brand) => sampleLine(brand, copy.hrefBase))}
        noun={copy.plural[0]}
        label={`Sample ${copy.plural[1]}`}
        open={shown.primary.length === 0}
        className={onlySamples ? undefined : "mt-5"}
      />
    </div>
  );
}
