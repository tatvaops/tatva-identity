import { ForumsHubView } from "@/features/identiti/forums-view";
import { getCachedIdentitiBrands, listAllBrandProducts, listForumLinks } from "@/lib/data/identiti";
import { getAuthContext, hardDirectoryError } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";
import { discussHandoffConfigured, forumEnvStatus, vantageApiConfigured } from "@/lib/domain/forum-env";

export const revalidate = 60;

export default async function ForumsPage() {
  const session = await getAuthContext();
  const [service, product, products, links] = await Promise.all([
    getCachedIdentitiBrands("service_brand"),
    getCachedIdentitiBrands("product_brand"),
    listAllBrandProducts(),
    listForumLinks(),
  ]);
  const forum = forumEnvStatus();
  const discussLive = discussHandoffConfigured();
  const brands = [...service.data, ...product.data];
  const listMeta = service.meta.error ? service.meta : product.meta;
  const hardError = hardDirectoryError(listMeta, brands.length);
  return (
    <>
      <QueryNotice configured={service.meta.configured} error={hardError} />
      {hardError ? null : (
        <ForumsHubView
          brands={brands}
          products={products}
          links={links}
          signedIn={Boolean(session.userId)}
          discussLive={discussLive}
          vantageOrigin={forum.vantageOrigin}
          hubApiLive={vantageApiConfigured()}
          writeTokenSet={forum.writeToken}
        />
      )}
    </>
  );
}
