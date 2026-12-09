import Link from "next/link";
import { Star } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { FilterDrawer } from "@/components/layout/filter-drawer";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/section";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ABOVE,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { cn } from "@/lib/utils";
import type { IdentitiBrand } from "@/lib/data/identiti";
import { BrandMark } from "@/features/identiti/brand-mark";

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
    eyebrow: "IDENTITI · Service brands",
    title: "Service brands",
    body: "Contractors, interior teams and allied services — judged by delivered work, not a brochure.",
    plural: ["service brand", "service brands"],
    hrefBase: "/service-brands",
    sibling: { href: "/product-brands", label: "Product brands" },
    invite: "Publish a service brand",
  },
  product_brand: {
    eyebrow: "IDENTITI · Product brands",
    title: "Product brands",
    body: "Materials and interior products organised by application, with proof from real sites.",
    plural: ["product brand", "product brands"],
    hrefBase: "/product-brands",
    sibling: { href: "/service-brands", label: "Service brands" },
    invite: "Publish a product brand",
  },
};

const fieldLabel = "text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground";

function categoryOf(brand: IdentitiBrand) {
  if (brand.categoryLabel?.trim()) return brand.categoryLabel.trim();
  if (!brand.type) return null;
  const label = organisationTypeLabel(brand.type);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** One chip for both checks so rows stay scannable. */
function verificationLabel(brand: IdentitiBrand) {
  if (brand.gstVerified && brand.kycVerified) return "GST + KYC";
  if (brand.gstVerified) return "GST verified";
  if (brand.kycVerified) return "KYC verified";
  return null;
}

/** Hide seed fluff; keep real taglines and capability copy. */
function brandSummary(brand: IdentitiBrand) {
  const raw = (brand.tagline || brand.about || "").trim();
  if (!raw) return null;
  if (/fictional|demonstration network|demonstration organisation|demo[- ]?net/i.test(raw)) {
    return null;
  }
  return raw;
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

function BrandFilters({
  query,
  city,
  category,
  cities,
  categories,
}: Readonly<{
  query?: string;
  city?: string;
  category?: string;
  cities: string[];
  categories: string[];
}>) {
  return (
    <form method="get" className="h-fit space-y-3.5 rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:space-y-4 sm:p-4">
      <fieldset className="space-y-2">
        <legend className={fieldLabel}>Search</legend>
        <label className="sr-only" htmlFor="brand-q">
          Search brands
        </label>
        <Input
          id="brand-q"
          name="q"
          defaultValue={query}
          placeholder="Name, city, capability"
          className="h-11 lg:h-10"
        />
      </fieldset>
      <fieldset className="space-y-2">
        <legend className={fieldLabel}>City</legend>
        <label className="sr-only" htmlFor="brand-city">
          City
        </label>
        <select
          id="brand-city"
          name="city"
          defaultValue={city ?? ""}
          className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10"
        >
          <option value="">Any city</option>
          {cities.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className={fieldLabel}>Category</legend>
        <label className="sr-only" htmlFor="brand-category">
          Category
        </label>
        <select
          id="brand-category"
          name="category"
          defaultValue={category ?? ""}
          className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10"
        >
          <option value="">Any category</option>
          {categories.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </fieldset>
      <button
        type="submit"
        className="pressable h-11 w-full rounded-full bg-brand text-sm font-medium text-primary-foreground shadow-[var(--shadow-cta)] hover:bg-brand-hover lg:h-10"
      >
        Apply filters
      </button>
    </form>
  );
}

function DirectoryStats({ brands }: Readonly<{ brands: IdentitiBrand[] }>) {
  const cities = distinctSorted(brands.map((brand) => brand.city)).length;
  const verified = brands.filter((brand) => brand.gstVerified || brand.kycVerified).length;
  const categories = distinctSorted(brands.map(categoryOf)).length;
  const items = [
    { label: "Listed", value: String(brands.length) },
    cities > 0 ? { label: "Cities", value: String(cities) } : null,
    categories > 0 ? { label: "Categories", value: String(categories) } : null,
    verified > 0 ? { label: "Verified", value: String(verified) } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  if (items.length < 2) return null;

  return (
    <dl
      className={cn(
        "mb-4 grid overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-xs)] sm:mb-5",
        items.length === 2 && "grid-cols-2",
        items.length === 3 && "grid-cols-3",
        items.length >= 4 && "grid-cols-2 sm:grid-cols-4",
      )}
    >
      {items.map((item, index) => (
        <div
          key={item.label}
          className={cn(
            "min-w-0 border-border px-3.5 py-2.5 sm:px-4 sm:py-3",
            index > 0 && "border-l",
            items.length >= 4 && index === 2 && "border-t sm:border-t-0",
            items.length >= 4 && index === 3 && "border-t sm:border-t-0",
          )}
        >
          <dt className="type-micro text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 font-display text-lg font-semibold tracking-tight tabular-nums text-foreground">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ReviewLine({ brand }: Readonly<{ brand: IdentitiBrand }>) {
  if (brand.averageRating == null) return null;
  const reviews = brand.verifiedReviewCount;
  return (
    <span className="inline-flex items-center gap-1 text-xs tabular-nums text-text-secondary">
      <Star className="size-3 fill-brand text-brand" aria-hidden />
      <span className="font-semibold text-foreground">{brand.averageRating.toFixed(1)}</span>
      {reviews > 0 ? (
        <span className="text-muted-foreground">
          · {reviews} {reviews === 1 ? "review" : "reviews"}
        </span>
      ) : null}
    </span>
  );
}

function BrandRow({ brand, href }: Readonly<{ brand: IdentitiBrand; href: string }>) {
  const category = categoryOf(brand);
  const verified = verificationLabel(brand);
  const summary = brandSummary(brand);
  const chips = brand.capabilityChips.filter(Boolean).slice(0, 3);
  const place = [brand.locality, brand.city].filter(Boolean).join(", ") || brand.city;

  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <BrandMark id={brand.id} name={brand.name} src={brand.logoPath} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="min-w-0">
            <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH, "text-[15px] sm:text-[16px]")}>
              {brand.name}
            </Link>
          </h2>
          <span className={cn("inline-flex flex-wrap items-center gap-1.5", DIRECTORY_ABOVE)}>
            <DemoBadge id={brand.id} />
            {verified ? <Badge variant="verify">{verified}</Badge> : null}
          </span>
        </div>
        <DirectoryMeta
          items={[
            category,
            place,
            brand.servingRegions ? `Serving ${brand.servingRegions}` : null,
            brand.activeCities != null && brand.activeCities > 0 ? `${brand.activeCities} active cities` : null,
          ]}
        />
        {summary ? (
          <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{summary}</p>
        ) : chips.length > 0 ? (
          <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{chips.join(" · ")}</p>
        ) : null}
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 empty:hidden", DIRECTORY_ABOVE)}>
          <ReviewLine brand={brand} />
          {brand.designCapability ? <Badge variant="outline">Design</Badge> : null}
          {brand.executionCapability ? <Badge variant="outline">Execution</Badge> : null}
        </div>
      </div>
      <DirectoryTrailing />
    </article>
  );
}

export function BrandDirectory({
  kind,
  brands,
  query,
  city,
  category,
}: Readonly<{
  kind: DirectoryKind;
  brands: IdentitiBrand[];
  query?: string;
  city?: string;
  category?: string;
}>) {
  const copy = COPY[kind];
  const cities = distinctSorted(brands.map((brand) => brand.city));
  const categories = distinctSorted(brands.map(categoryOf));
  const filtered = brands.filter((brand) => matchesFilter(brand, query, city, category));
  const active = [
    ["Search", query],
    ["City", city],
    ["Category", category],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  const hasFilters = active.length > 0;

  return (
    <div className="min-w-0">
      <PageHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        body={copy.body}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={copy.sibling.href}
              className="inline-flex h-9 items-center rounded-md border border-border bg-white px-3 text-sm font-medium text-foreground hover:border-border-strong hover:bg-surface-muted"
            >
              {copy.sibling.label}
            </Link>
            <Link
              href="/companies/new"
              className="inline-flex h-9 items-center rounded-full bg-brand px-4 text-sm font-medium text-white shadow-[var(--shadow-cta)] hover:bg-brand-hover"
            >
              {copy.invite}
            </Link>
          </div>
        }
      />

      {brands.length > 0 ? <DirectoryStats brands={brands} /> : null}

      <div className="grid min-w-0 gap-x-6 gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-y-5">
        <FilterDrawer title="Filters">
          <BrandFilters query={query} city={city} category={category} cities={cities} categories={categories} />
        </FilterDrawer>

        <div className="min-w-0">
          {filtered.length > 0 || hasFilters ? (
            <div className="mb-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:mb-3">
              <p className="type-meta">
                Showing {filtered.length}
                {hasFilters && filtered.length !== brands.length ? ` of ${brands.length}` : ""}{" "}
                {filtered.length === 1 ? copy.plural[0] : copy.plural[1]}
                {hasFilters ? " for" : ""}
              </p>
              {active.map(([label, value]) => (
                <span
                  key={label}
                  className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-sm border border-border bg-white px-2 py-0.5 text-xs text-text-secondary"
                >
                  <span className="text-muted-foreground">{label}:</span>
                  <span className="truncate font-medium text-foreground">{value}</span>
                </span>
              ))}
              {hasFilters ? (
                <Link
                  href={copy.hrefBase}
                  className="inline-flex min-h-11 items-center text-xs font-medium text-brand hover:underline sm:min-h-0"
                >
                  Clear filters
                </Link>
              ) : null}
            </div>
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
                  <Link
                    href={copy.hrefBase}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                  >
                    Clear filters
                  </Link>
                ) : (
                  <Link
                    href="/companies/new"
                    className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                  >
                    Publish an organisation
                  </Link>
                )
              }
            />
          ) : (
            <DirectoryList aria-label={copy.title} className="border-brand/15 shadow-[var(--shadow-card)]">
              {filtered.map((brand) => (
                <DirectoryListItem key={brand.id}>
                  <BrandRow brand={brand} href={`${copy.hrefBase}/${brand.slug}`} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </div>
      </div>
    </div>
  );
}
