import {
  listFeaturedProjects,
  listGigWorkers,
  listIdentitiBrands,
  listProfessionals,
  type IdentitiBrand,
  type IdentitiProject,
} from "@/lib/data/identiti";
import { listFeedPosts, listGigs, listJobs } from "@/lib/data/network";
import type { GigPost, JobPost, Post, PublicProfile } from "@/lib/types/identity";

export const MARKETING_HOME_REVALIDATE = 60;

export type MarketingHomePayload = {
  serviceBrands: IdentitiBrand[];
  productBrands: IdentitiBrand[];
  professionals: PublicProfile[];
  gigWorkers: PublicProfile[];
  projects: IdentitiProject[];
  jobs: JobPost[];
  gigs: GigPost[];
  posts: Post[];
};

async function loadMarketingHomePayload(): Promise<MarketingHomePayload> {
  const [serviceBrands, productBrands, professionals, gigWorkers, projects, jobs, gigs, posts] = await Promise.all([
    listIdentitiBrands("service_brand", { limit: 8 }),
    listIdentitiBrands("product_brand", { limit: 8 }),
    listProfessionals({}, { pageSize: 10 }),
    listGigWorkers({}, { pageSize: 10 }),
    listFeaturedProjects(3),
    listJobs({}, { pageSize: 4, page: 1 }),
    listGigs({}, { pageSize: 4, page: 1 }),
    listFeedPosts({ pageSize: 4, page: 1 }),
  ]);
  return {
    serviceBrands: serviceBrands.data,
    productBrands: productBrands.data,
    professionals: professionals.data,
    gigWorkers: gigWorkers.data,
    projects,
    jobs: jobs.data,
    gigs: gigs.data,
    posts: posts.data,
  };
}

/** Public marketing shelf data — parallel fetches with tight caps (page ISR handles caching). */
export function getMarketingHomePayload(): Promise<MarketingHomePayload> {
  return loadMarketingHomePayload();
}