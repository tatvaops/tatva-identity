import { BrandDirectory } from "@/features/identiti/brand-directory";
import { getCachedIdentitiBrands } from "@/lib/data/identiti";
import { QueryNotice } from "@/components/states/empty-state";

export const revalidate = 60;

export default async function ServiceBrandsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; city?: string; category?: string }>;
}) {
  const { q, city, category } = await searchParams;
  const brands = await getCachedIdentitiBrands("service_brand");
  return (
    <>
      <QueryNotice configured={brands.meta.configured} error={brands.meta.error} />
      <BrandDirectory
        kind="service_brand"
        brands={brands.data}
        query={q}
        city={city}
        category={category}
      />
    </>
  );
}
