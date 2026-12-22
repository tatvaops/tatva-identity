import { BrandDirectory } from "@/features/identiti/brand-directory";
import { getCachedIdentitiBrands } from "@/lib/data/identiti";
import { hardDirectoryError } from "@/lib/data/query";
import { SAMPLE_FOLD_FEATURE } from "@/lib/domain/sample-records";
import { isFeatureEnabled } from "@/lib/features/flags";
import { QueryNotice } from "@/components/states/empty-state";
import type { Metadata } from "next";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Product brands",
  description:
    "Manufacturers and material brands for construction and interiors, each with a public business passport and product catalogue.",
};

export default async function ProductBrandsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; category?: string }>;
}) {
  const { q, city, category } = await searchParams;
  const clip = (value?: string) => (typeof value === "string" ? value.trim().slice(0, 80) || undefined : undefined);
  const [brands, foldSamples] = await Promise.all([getCachedIdentitiBrands("product_brand"), isFeatureEnabled(SAMPLE_FOLD_FEATURE)]);
  const noticeError = hardDirectoryError(brands.meta, brands.data.length);
  return (
    <>
      <QueryNotice configured={brands.meta.configured} error={noticeError} variant="page" />
      {noticeError ? null : (
        <BrandDirectory
          kind="product_brand"
          brands={brands.data}
          query={clip(q)}
          city={clip(city)}
          category={clip(category)}
          foldSamples={foldSamples}
        />
      )}
    </>
  );
}
