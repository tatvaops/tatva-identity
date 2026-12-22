import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { QueryNotice } from "@/components/states/empty-state";
import { enquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryCta } from "@/features/enquiries/enquiry-cta";
import { getEnquiryPageContext } from "@/lib/data/enquiries";
import { getAuthContext } from "@/lib/data/query";
import { PhotoFrame } from "@/components/identity/media-photo";
import { publicVideoHref } from "@/lib/media/public-url";
import { DemoBadge } from "@/components/identity/demo-badge";
import { FactList, IdentitiSection } from "@/features/identiti/identiti-chrome";
import { getBrandProduct, getIdentitiBrand, listProductProjectUses, recordIdentitiEvent } from "@/lib/data/identiti";
import { itemReadState } from "@/features/identiti/brand-sections";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import type { Metadata } from "next";
import { isDemoRecordId } from "@/lib/domain/demo";
import { canonicalBrandPath } from "@/lib/domain/identiti-routes";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { productMetadata } from "@/lib/seo/metadata";
import { cn } from "@/lib/utils";

const PRODUCT_AVAILABILITY: Record<string, string> = {
  in_stock: "In stock",
  made_to_order: "Made to order",
  out_of_stock: "Out of stock",
  discontinued: "Discontinued",
  on_request: "On request",
};

function productAvailabilityLabel(value: string) {
  return PRODUCT_AVAILABILITY[value] ?? value.replaceAll("_", " ");
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}): Promise<Metadata> {
  const { slug, productId } = await params;
  const brand = await getIdentitiBrand(slug);
  // A failed read is not a page to index.
  if (brand.meta.error || !brand.data || brand.data.passportKind !== "product_brand") return missingRecordMetadata("Product");
  const item = await getBrandProduct(brand.data.id, productId);
  // A failed read is not a page to index either.
  if (!item.data) return missingRecordMetadata("Product");
  return productMetadata(brand.data, item.data);
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}) {
  const { slug, productId } = await params;
  const brand = await getIdentitiBrand(slug);
  if (brand.meta.error) return <QueryNotice configured={brand.meta.configured} error={brand.meta.error} variant="page" />;
  if (!brand.data) {
    if (!brand.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    notFound();
  }
  const elsewhere = canonicalBrandPath("product_brand", brand.data.passportKind, brand.data.slug);
  if (elsewhere) redirect(elsewhere);
  const productRead = await getBrandProduct(brand.data.id, productId);
  // Only a read that completed and found nothing is a 404. An outage says so and offers a retry.
  const productState = itemReadState(productRead);
  if (productState === "failed") {
    return <QueryNotice configured={productRead.meta.configured} error={productRead.meta.error} variant="page" />;
  }
  const product = productRead.data;
  if (!product) notFound();
  const session = await getAuthContext();
  const [usesRead, enquiryContext] = await Promise.all([
    listProductProjectUses(brand.data.id),
    // Requests (switch "company-enquiries") go to the brand, about this product.
    getEnquiryPageContext({
      target: { kind: "organisation", id: brand.data.id },
      viewerId: session.userId,
      viewerCity: session.profile?.city ?? null,
    }),
  ]);
  const enquiry = enquiryButtonData(enquiryContext, { viewerId: session.userId, path: `/product-brands/${slug}/products/${productId}` });
  const usesFailed = Boolean(usesRead.meta.error);
  const uses = usesRead.data.filter((row) => row.product?.id === product.id && row.project);
  await recordIdentitiEvent("product_profile_view", "product", product.id);
  // An https link as saved, or an older upload still stored as a storage path. A demonstration
  // brand's seeded link is a placeholder, so it is not offered (the brand page does the same).
  const videoHref = isDemoRecordId(brand.data.id) ? null : publicVideoHref(product.youtube_url);
  const discuss = session.userId
    ? `/forum/new/product/${product.id}`
    : `/auth/sign-in?next=/product-brands/${slug}/products/${productId}`;
  return (
    <div className="content-wrap space-y-4 pb-8 sm:space-y-5 sm:pb-10">
      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-xs)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
        <PhotoFrame src={product.photo_url} alt={product.name} className="aspect-[16/10] w-full sm:aspect-[21/9]" />
        <div className="p-3.5 sm:p-4 lg:p-5">
          {/* A product of a demonstration brand is a demonstration record too: label it like the brand page does. */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <p className="type-micro min-w-0 break-words text-brand">{brand.data.name}</p>
            <DemoBadge id={brand.data.id} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5 sm:mt-2 sm:gap-2">
            <Badge variant="outline">{product.application_family}</Badge>
            {product.category ? <Badge variant="outline">{product.category}</Badge> : null}
          </div>
          <h1 className="type-display mt-2 break-words text-[1.55rem] font-semibold tracking-tight sm:mt-2.5 sm:text-[1.95rem]">{product.name}</h1>
          {product.description ? (
            <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary sm:mt-2.5 sm:text-base">{product.description}</p>
          ) : null}
          {product.indicative_price_label ? (
            <p className="mt-2 text-sm font-medium text-foreground sm:mt-2.5">{product.indicative_price_label}</p>
          ) : null}
          {videoHref ? (
            <p className="mt-2">
              <a
                href={videoHref}
                className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                target="_blank"
                rel="noreferrer"
              >
                Open product video
              </a>
            </p>
          ) : null}
          <div className="mt-3.5 flex flex-wrap gap-2.5 sm:mt-4 sm:gap-3">
            {enquiry ? (
              <EnquiryCta
                target={{ kind: "organisation", id: brand.data.id, name: brand.data.name, productId: product.id }}
                viewerId={enquiry.viewerId}
                path={enquiry.path}
                state={enquiry.state}
                label="Ask the brand about this product"
                defaultAsk="details"
                defaultNeed={product.name}
                primary
                placeSuggestions={brand.data.serviceAreas}
              />
            ) : null}
            <Button asChild variant={enquiry ? "outline" : "default"} className="h-11 sm:h-9">
              <Link href={discuss}>{enquiry ? "Ask in the forum" : "Ask about this product"}</Link>
            </Button>
            <Button asChild variant="outline" className="h-11 sm:h-9">
              <Link href={`/forum/go/product/${product.id}`}>View product discussion</Link>
            </Button>
          </div>
        </div>
      </section>
      {usesFailed ? (
        <SectionUnavailable what="the projects this product was used on" />
      ) : uses.length > 0 ? (
        <IdentitiSection boxed eyebrow="Evidence" title="Used on projects">
          <DirectoryList>
            {uses.map((row) => (
              <DirectoryListItem key={row.id}>
                <article className={DIRECTORY_ROW_LINKED}>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/projects/${row.project!.slug}`}
                      className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}
                    >
                      {row.project!.name}
                    </Link>
                    <DirectoryMeta items={[row.application, row.location]} />
                  </div>
                  <DirectoryTrailing />
                </article>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </IdentitiSection>
      ) : null}
      <IdentitiSection boxed eyebrow="Specification" title="As listed by the brand">
        <div className="max-w-xl">
          <FactList
            rows={[
              { label: "Warranty", value: product.warranty_label },
              { label: "Sold per", value: product.unit_label },
              { label: "Availability", value: productAvailabilityLabel(product.availability) },
            ]}
          />
        </div>
        <Button className="mt-3 h-11 sm:mt-4 sm:h-9" variant="outline" asChild>
          <Link href={`/product-brands/${slug}`}>Back to brand</Link>
        </Button>
      </IdentitiSection>
    </div>
  );
}
