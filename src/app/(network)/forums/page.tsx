import { ForumsHubView } from "@/features/identiti/forums-view";
import { listAllBrandProducts, listForumLinks, listIdentitiBrands } from "@/lib/data/identiti";
import { getAuthContext } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";
import { forumEnvStatus, vantageApiConfigured } from "@/lib/domain/forum-env";

export const revalidate = 60;

export default async function ForumsPage() {
  const session = await getAuthContext();
  const [service, product, products, links] = await Promise.all([
    listIdentitiBrands("service_brand"),
    listIdentitiBrands("product_brand"),
    listAllBrandProducts(),
    listForumLinks(),
  ]);
  const forum = forumEnvStatus();
  const discussLive = vantageApiConfigured() && forum.signingKey && forum.writeToken;
  const brands = [...service.data, ...product.data];
  const listError = service.meta.error ?? product.meta.error;
  // Fail honestly once when both brand lists are empty and a fetch failed.
  const hardError = brands.length === 0 && listError ? listError : null;
  return (
    <>
      <QueryNotice configured={service.meta.configured} error={hardError} />
      <ForumsHubView
        brands={brands}
        products={products}
        links={links}
        signedIn={Boolean(session.userId)}
        discussLive={discussLive}
      />
    </>
  );
}
