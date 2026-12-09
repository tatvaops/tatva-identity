import { BrandDirectory } from "@/features/identiti/brand-directory";
import { getCachedIdentitiBrands } from "@/lib/data/identiti";
import { hardDirectoryError } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";

export const revalidate = 60;

export default async function ProductBrandsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; category?: string }>;
}) {
  const { q, city, category } = await searchParams;
  const brands = await getCachedIdentitiBrands("product_brand");
  const noticeError = hardDirectoryError(brands.meta, brands.data.length);
  return (
    <>
      <QueryNotice configured={brands.meta.configured} error={noticeError} />
      {noticeError ? null : (
        <BrandDirectory kind="product_brand" brands={brands.data} query={q} city={city} category={category} />
      )}
    </>
  );
}
