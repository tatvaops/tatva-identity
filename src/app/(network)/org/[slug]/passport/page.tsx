import { notFound, redirect } from "next/navigation";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { headers } from "next/headers";
import { PublicBusinessPassportView } from "@/features/company/public-business-passport";
import {
  getOrganisationBySlug,
  listOrgCredentials,
  listOrgPeople,
  listOrgProjects,
  listOrgServices,
} from "@/lib/data/organisation";
import { QueryNotice } from "@/components/states/empty-state";
import { sectionFailures } from "@/features/company/company-record";
import type { Metadata } from "next";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { organisationMetadata } from "@/lib/seo/metadata";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const org = await getOrganisationBySlug(slug);
  // A failed read is not a page to index.
  if (org.meta.error || !org.data) return missingRecordMetadata("Business passport");
  // Service and product brands redirect to their brand page, which is canonical.
  if (org.data.passportKind !== "other") return organisationMetadata(org.data);
  return organisationMetadata(org.data, {
    title: `${org.data.name} · Business passport`,
    path: `/org/${encodeURIComponent(org.data.slug)}/passport`,
  });
}

export default async function OrgPassportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const org = await getOrganisationBySlug(slug);
  if (org.meta.error) return <QueryNotice configured={org.meta.configured} error={org.meta.error} variant="page" />;
  if (!org.data) {
    // No data source is not "no such organisation".
    if (!org.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    notFound();
  }
  if (org.data.passportKind === "service_brand" || org.data.passportKind === "product_brand") {
    redirect(brandPublicHref(org.data.passportKind, org.data.slug));
  }
  const [services, credentials, projects, people] = await Promise.all([
    listOrgServices(org.data.id),
    listOrgCredentials(org.data.id),
    listOrgProjects(org.data.id),
    listOrgPeople(org.data.id),
  ]);
  const host = (await headers()).get("host");
  const origin = host ? `https://${host}` : "";
  return (
    <PublicBusinessPassportView
      org={org.data}
      services={services.data}
      credentials={credentials.data}
      projects={projects.data}
      people={people.data}
      origin={origin}
      // A failed read comes back as an empty list: the view says so instead of "nothing on record".
      unavailable={sectionFailures({ services, credentials, projects, people })}
    />
  );
}
