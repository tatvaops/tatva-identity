import Link from "next/link";
import { MapPin, Star } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { PhotoFrame } from "@/components/identity/media-photo";
import { InitialsAvatar } from "@/components/identity/visuals";
import { CARD_SHELL_LINKED, CARD_TITLE, CardMeta, STRETCHED_LINK } from "@/components/cards/entity-cards";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { IdentitiBrand } from "@/lib/data/identiti";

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
      <header className="max-w-3xl">
        <h1 className="type-page text-foreground">{title}</h1>
        <p className="mt-2 text-[15px] leading-7 text-text-secondary">{body}</p>
      </header>
      {brands.length === 0 ? (
        <EmptyState
          className="mt-6"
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
          <ul className="mt-3 grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
            {brands.map((brand) => (
              <li key={brand.id} className="min-w-0">
                <BrandCard brand={brand} href={`${hrefBase}/${brand.slug}`} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function BrandCard({ brand, href }: Readonly<{ brand: IdentitiBrand; href: string }>) {
  const category = brand.categoryLabel ?? (brand.type ? organisationTypeLabel(brand.type) : null);
  const summary = brand.tagline || brand.about;
  return (
    <article className={CARD_SHELL_LINKED}>
      <PhotoFrame
        src={brand.coverPath}
        alt=""
        className="aspect-[16/9] w-full"
        fallbackLabel={initialsFromName(brand.name)}
        fallbackHue={hueFromId(brand.id)}
        fallbackTone="office"
      />
      <div className="flex min-w-0 flex-1 flex-col px-4 pb-4 sm:px-5 sm:pb-5">
        <InitialsAvatar
          initials={initialsFromName(brand.name)}
          hue={250}
          size={48}
          src={brand.logoPath}
          className="-mt-6 rounded-md"
        />
        <h2 className="mt-3 min-w-0">
          <Link href={href} className={cn(CARD_TITLE, STRETCHED_LINK, "text-base sm:text-lg")}>
            {brand.name}
          </Link>
        </h2>
        {category ? <p className="type-meta mt-0.5">{category}</p> : null}
        {summary ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-text-secondary">{summary}</p> : null}
        <CardMeta
          className="mt-3"
          items={[
            brand.city
              ? { key: "city", icon: <MapPin className="size-3.5 shrink-0" aria-hidden />, label: brand.city }
              : null,
            brand.averageRating != null
              ? {
                  key: "rating",
                  icon: <Star className="size-3.5 shrink-0" aria-hidden />,
                  label: `Rated ${brand.averageRating.toFixed(1)}`,
                }
              : null,
            brand.verifiedReviewCount
              ? {
                  key: "reviews",
                  label: `${brand.verifiedReviewCount} verified ${brand.verifiedReviewCount === 1 ? "review" : "reviews"}`,
                }
              : null,
          ]}
        />
        <div className="mt-auto flex flex-wrap gap-1.5 pt-4 empty:hidden">
          <DemoBadge id={brand.id} />
          {brand.gstVerified ? <Badge variant="verify">GST verified</Badge> : null}
          {brand.kycVerified ? <Badge variant="verify">KYC verified</Badge> : null}
        </div>
      </div>
    </article>
  );
}
