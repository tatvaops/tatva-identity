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
import { getAuthContext } from "@/lib/data/query";
import { PhotoFrame } from "@/components/identity/media-photo";
import { getBrandProduct, getIdentitiBrand, listProductProjectUses, recordIdentitiEvent } from "@/lib/data/identiti";
import type { Metadata } from "next";
import { canonicalBrandPath } from "@/lib/domain/identiti-routes";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { productMetadata } from "@/lib/seo/metadata";
import { cn } from "@/lib/utils";

type ProductSeoRow = { id: string; slug: string; name: string; description: string | null; photo_url: string | null };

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
  if (!brand.data || brand.data.passportKind !== "product_brand") return missingRecordMetadata("Product");
  const item = (await getBrandProduct(brand.data.id, productId)) as ProductSeoRow | null;
  if (!item) return missingRecordMetadata("Product");
  return productMetadata(brand.data, item);
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}) {
  const { slug, productId } = await params;
  const brand = await getIdentitiBrand(slug);
  if (brand.meta.error) return <QueryNotice configured={brand.meta.configured} error={brand.meta.error} />;
  if (!brand.data) {
    if (!brand.meta.configured) return <QueryNotice configured={false} error={null} />;
    notFound();
  }
  const elsewhere = canonicalBrandPath("product_brand", brand.data.passportKind, brand.data.slug);
  if (elsewhere) redirect(elsewhere);
  const product = await getBrandProduct(brand.data.id, productId);
  if (!product) notFound();
  const session = await getAuthContext();
  const uses = (await listProductProjectUses(brand.data.id)).filter((row) => row.product?.id === product.id && row.project);
  await recordIdentitiEvent("product_profile_view", "product", product.id);
  const discuss = session.userId
    ? `/forum/new/product/${product.id}`
    : `/auth/sign-in?next=/product-brands/${slug}/products/${productId}`;
  return (
    <div className="space-y-4 pb-8 sm:space-y-5 sm:pb-10">
      <section className="overflow-hidden rounded-lg border border-border bg-white motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
        <PhotoFrame src={product.photo_url} alt={product.name} className="aspect-[16/10] w-full sm:aspect-[21/9]" />
        <div className="p-3.5 sm:p-4 lg:p-5">
          <p className="type-micro text-brand">{brand.data.name}</p>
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
          {typeof product.youtube_url === "string" && product.youtube_url.startsWith("https://") ? (
            <p className="mt-2">
              <a
                href={product.youtube_url}
                className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                target="_blank"
                rel="noreferrer"
              >
                Open product video
              </a>
            </p>
          ) : null}
          <div className="mt-3.5 flex flex-wrap gap-2.5 sm:mt-4 sm:gap-3">
            <Button asChild className="h-11 sm:h-9">
              <Link href={discuss}>Ask about this product</Link>
            </Button>
            <Button asChild variant="outline" className="h-11 sm:h-9">
              <Link href={`/forum/go/product/${product.id}`}>View product discussion</Link>
            </Button>
          </div>
        </div>
      </section>
      {uses.length > 0 ? (
        <section>
          <h2 className="type-section">Used on projects</h2>
          <DirectoryList className="mt-3">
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
        </section>
      ) : null}
      <section className="rounded-lg border border-border bg-white p-3.5 sm:p-5">
        <p className="type-micro text-brand">Specification</p>
        <p className="mt-1.5 text-sm leading-6 text-text-secondary sm:mt-2">
          {product.warranty_label ? `Warranty: ${product.warranty_label}. ` : ""}
          {product.unit_label ? `Sold as ${product.unit_label}. ` : ""}
          Availability is labelled as {productAvailabilityLabel(product.availability)}.
        </p>
        <Button className="mt-3 h-11 sm:mt-4 sm:h-9" variant="outline" asChild>
          <Link href={`/product-brands/${slug}`}>Back to brand</Link>
        </Button>
      </section>
    </div>
  );
}
