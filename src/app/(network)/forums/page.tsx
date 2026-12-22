import { FORUM_LEAD, ForumsHubView, type ForumKindFilter } from "@/features/identiti/forums-view";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { getCachedIdentitiBrands } from "@/lib/data/identiti";
import { firstFailedRead, listForumHubLinks, listForumHubProducts } from "@/lib/data/forum-hub";
import { firstParam } from "@/lib/data/list-guards";
import { getAuthContext } from "@/lib/data/query";
import { QueryNotice } from "@/components/states/empty-state";
import { discussHandoffConfigured, forumEnvStatus, vantageApiConfigured } from "@/lib/domain/forum-env";
import { SAMPLE_FOLD_FEATURE } from "@/lib/domain/sample-records";
import { isFeatureEnabled } from "@/lib/features/flags";
import type { Metadata } from "next";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Brand forum",
  description:
    "Questions about quality, pricing, timelines and after-sales for brands and products, held in the open on Vantage Forums.",
};

const KINDS: ReadonlyArray<ForumKindFilter> = ["all", "live", "service_brand", "product_brand", "product"];

export default async function ForumsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; kind?: string | string[] }>;
}) {
  const params = await searchParams;
  // A repeated parameter (?q=a&q=b) arrives as an array: the first value is used.
  const query = firstParam(params.q) ?? "";
  const kindParam = firstParam(params.kind) as ForumKindFilter | undefined;
  const kind = kindParam && KINDS.includes(kindParam) ? kindParam : "all";
  const session = await getAuthContext();
  const [service, product, products, links, foldSamples] = await Promise.all([
    getCachedIdentitiBrands("service_brand"),
    getCachedIdentitiBrands("product_brand"),
    listForumHubProducts(),
    listForumHubLinks(),
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
  ]);
  const forum = forumEnvStatus();
  const discussLive = discussHandoffConfigured();
  const brands = [...service.data, ...product.data];
  // The hub states totals ("N brands and products are listed", the filter counts, "Discussions N").
  // If any of the four reads failed, a shorter list would be printed as the whole catalogue, so the
  // page says it could not load instead of showing a partial count as a fact.
  const hardError = firstFailedRead([service, product, products, links]);
  if (hardError || !service.meta.configured) {
    return (
      <div className="min-w-0">
        <DirectoryMasthead micro="Brand forum" title="Ask before you hire or buy" body={FORUM_LEAD} rule={false} />
        <QueryNotice configured={service.meta.configured} error={hardError} variant="inline" />
      </div>
    );
  }
  return (
    <ForumsHubView
      brands={brands}
      products={products.data}
      links={links.data}
      signedIn={Boolean(session.userId)}
      discussLive={discussLive}
      vantageOrigin={forum.vantageOrigin}
      hubApiLive={vantageApiConfigured()}
      writeTokenSet={forum.writeToken}
      query={query}
      kind={kind}
      foldSamples={foldSamples}
    />
  );
}
