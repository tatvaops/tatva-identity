import { listIdentitiBrands, listFeaturedProjects } from "@/lib/data/identiti";
import {
  listAllServices,
  listFeedPosts,
  listGigs,
  listJobs,
  listOrganisations,
  listPostsByAuthor,
  listPublicProfiles,
  searchNetwork,
} from "@/lib/data/network";
import { meaningfulSummary } from "@/features/identiti/directory-shared";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { gigFacts } from "@/lib/domain/opening-facts";
import { getAuthContext } from "@/lib/data/query";

export { listFeedPosts, listPostsByAuthor, searchNetwork };

export type DiscoverHit = {
  id: string;
  href: string;
  title: string;
  subtitle: string | null;
};

export type SearchDiscovery = {
  people: DiscoverHit[];
  companies: DiscoverHit[];
  serviceBrands: DiscoverHit[];
  productBrands: DiscoverHit[];
  projects: DiscoverHit[];
  jobs: DiscoverHit[];
  gigs: DiscoverHit[];
  services: DiscoverHit[];
};

export async function getSearchDiscovery(): Promise<SearchDiscovery> {
  const viewer = await getAuthContext();
  const [people, companies, serviceBrands, productBrands, projects, jobs, gigs, services] = await Promise.all([
    // Recently updated passports, not the alphabetically first; never the viewer.
    listPublicProfiles(
      { excludeIds: viewer.userId ? [viewer.userId] : [] },
      { pageSize: 4, order: "recent", withCount: false },
    ),
    listOrganisations(undefined, undefined, { pageSize: 4 }),
    listIdentitiBrands("service_brand"),
    listIdentitiBrands("product_brand"),
    listFeaturedProjects(),
    listJobs({}, { pageSize: 3 }),
    listGigs({}, { pageSize: 3 }),
    listAllServices(),
  ]);
  return {
    people: people.data.slice(0, 4).map((person) => ({
      id: person.id,
      href: personPublicHref(person.handle, person.occupationMode),
      title: person.fullName,
      subtitle: person.headline || person.city,
    })),
    companies: companies.data.slice(0, 4).map((org) => ({
      id: org.id,
      href: brandPublicHref(org.passportKind ?? "other", org.slug),
      title: org.name,
      subtitle: org.city || org.tagline,
    })),
    serviceBrands: serviceBrands.data.slice(0, 4).map((brand) => ({
      id: brand.id,
      href: brandPublicHref(brand.passportKind, brand.slug),
      title: brand.name,
      subtitle: meaningfulSummary(brand.tagline) || brand.city,
    })),
    productBrands: productBrands.data.slice(0, 4).map((brand) => ({
      id: brand.id,
      href: brandPublicHref(brand.passportKind, brand.slug),
      title: brand.name,
      subtitle: meaningfulSummary(brand.tagline) || brand.city,
    })),
    projects: projects.slice(0, 4).map((project) => ({
      id: project.id,
      href: `/projects/${project.slug}`,
      title: project.name,
      subtitle: [project.city, project.valueLabel].filter(Boolean).join(" · ") || null,
    })),
    jobs: jobs.data.slice(0, 3).map((job) => ({
      id: job.id,
      href: `/jobs/${job.id}`,
      title: job.title,
      subtitle: [job.city, job.employmentType.replaceAll("_", " ")].filter(Boolean).join(" · ") || null,
    })),
    gigs: gigs.data.slice(0, 3).map((gig) => {
      const facts = gigFacts(gig);
      return {
        id: gig.id,
        href: `/gigs/${gig.id}`,
        title: gig.title,
        subtitle: [facts.trade, facts.site, facts.pay].filter(Boolean).join(" · ") || null,
      };
    }),
    services: services.data.slice(0, 3).map((service) => ({
      id: service.id,
      href: service.organisationSlug
        ? brandPublicHref(service.passportKind ?? "other", service.organisationSlug)
        : "/services",
      title: service.name,
      subtitle: service.organisationName || service.locations.join(" · ") || null,
    })),
  };
}
