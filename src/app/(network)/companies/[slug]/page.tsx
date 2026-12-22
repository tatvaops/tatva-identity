import { JsonLd, organizationJsonLd } from "@/lib/seo/json-ld";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { CompanyProfileView } from "@/features/company/company-profile";
import { getIdentitiBrand } from "@/lib/data/identiti";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import {
  getOrganisationBySlug,
  listOrgPeople,
  listOrgServices,
  listOrgProjects,
  listOrgJobs,
  listOrgGigs,
  listOrgReviews,
  listOrgCredentials,
  listPostsByAuthor,
  listOrganisations,
} from "@/lib/data/network";
import { QueryNotice } from "@/components/states/empty-state";
import { RecordOrgView } from "@/features/company/record-org-view";
import { sectionFailures } from "@/features/company/company-record";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { organisationMetadata } from "@/lib/seo/metadata";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const org = await getOrganisationBySlug(slug);
  // A failed read is not a page to index.
  if (org.meta.error || !org.data) return missingRecordMetadata("Organisation");
  return organisationMetadata(org.data);
}

export default async function CompanyPage({ params }: PageProps) {
  const { slug } = await params;
  const typed = await getIdentitiBrand(slug);
  if (typed.data && typed.data.passportKind !== "other") {
    redirect(brandPublicHref(typed.data.passportKind, typed.data.slug));
  }
  const org = await getOrganisationBySlug(slug);
  if (org.meta.error) return <QueryNotice configured={org.meta.configured} error={org.meta.error} variant="page" />;
  if (!org.data) {
    if (!org.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    notFound();
  }
  const [people, services, projects, jobs, gigs, reviews, credentials, posts, allOrgs] = await Promise.all([
    listOrgPeople(org.data.id),
    listOrgServices(org.data.id),
    listOrgProjects(org.data.id),
    listOrgJobs(org.data.id),
    listOrgGigs(org.data.id),
    listOrgReviews(org.data.id),
    listOrgCredentials(org.data.id),
    listPostsByAuthor(undefined, org.data.id),
    listOrganisations(),
  ]);
  return (
    <>
      <JsonLd data={organizationJsonLd(org.data)} />
      <RecordOrgView organisationId={org.data.id} />
      <CompanyProfileView
        org={org.data}
        people={people.data}
        services={services.data}
        projects={projects.data}
        jobs={jobs.data}
        gigs={gigs.data}
        reviews={reviews.data}
        credentials={credentials.data}
        posts={posts.data}
        similar={allOrgs.data.filter((o) => o.id !== org.data!.id && o.type === org.data!.type)}
        // A failed read comes back as an empty list. Carry which ones failed so the view
        // shows a notice with retry instead of a false "nothing on record".
        unavailable={sectionFailures({ people, services, projects, jobs, gigs, reviews, credentials, posts, similar: allOrgs })}
      />
    </>
  );
}
