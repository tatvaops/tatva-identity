import Link from "next/link";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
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
import { initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { IdentitiBrand } from "@/lib/data/identiti";
import { PassportDirectoryHero } from "@/features/identiti/people-directory";

export function BrandDirectory({
  title,
  body,
  brands,
  hrefBase,
}: Readonly<{
  title: string;
  body: string;
  brands: IdentitiBrand[];
  hrefBase: string;
}>) {
  return (
    <div className="min-w-0">
      <PassportDirectoryHero micro={title} title={title} body={body} />
      {brands.length === 0 ? (
        <EmptyState
          className="mt-2"
          title="No brands published yet"
          body="Brands appear here once an organisation publishes its passport with delivered work. Nothing is listed until it is real, and verification is shown only after a check completes."
          action={
            <Link
              href="/companies/new"
              className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
            >
              Publish an organisation
            </Link>
          }
        />
      ) : (
        <>
          <p className="type-meta mt-5">
            Showing {brands.length} {brands.length === 1 ? "brand" : "brands"}
          </p>
          <DirectoryList className="mt-3">
            {brands.map((brand) => (
              <DirectoryListItem key={brand.id}>
                <BrandRow brand={brand} href={`${hrefBase}/${brand.slug}`} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </>
      )}
    </div>
  );
}

function BrandRow({ brand, href }: Readonly<{ brand: IdentitiBrand; href: string }>) {
  const category = brand.categoryLabel ?? (brand.type ? organisationTypeLabel(brand.type) : null);
  const summary = brand.tagline || brand.about;
  return (
    <article className={DIRECTORY_ROW_LINKED}>
      <InitialsAvatar
        initials={initialsFromName(brand.name)}
        hue={250}
        size={40}
        src={brand.logoPath}
        className="rounded-md"
      />
      <div className="min-w-0 flex-1">
        <h2 className="min-w-0">
          <Link href={href} className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}>
            {brand.name}
          </Link>
        </h2>
        <DirectoryMeta
          items={[
            category,
            brand.city,
            brand.averageRating != null ? `Rated ${brand.averageRating.toFixed(1)}` : null,
            brand.verifiedReviewCount
              ? `${brand.verifiedReviewCount} verified ${brand.verifiedReviewCount === 1 ? "review" : "reviews"}`
              : null,
          ]}
        />
        {summary ? <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{summary}</p> : null}
        <div className={cn("mt-1.5 flex flex-wrap gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={brand.id} />
          {brand.gstVerified ? <Badge variant="verify">GST verified</Badge> : null}
          {brand.kycVerified ? <Badge variant="verify">KYC verified</Badge> : null}
        </div>
      </div>
      <DirectoryTrailing />
    </article>
  );
}
