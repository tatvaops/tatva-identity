import { JsonLd, organizationJsonLd } from "@/lib/seo/json-ld";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ServiceBrandView } from "@/features/identiti/service-brand-view";
import { QueryNotice } from "@/components/states/empty-state";
import { getAuthContext } from "@/lib/data/query";
import {
  getBrandAi,
  getBrandPerformance,
  getIdentitiBrand,
  listBrandStrengths,
  listBrandVideos,
  listBrandPeople,
  listIdentitiProjects,
  recordIdentitiEvent,
} from "@/lib/data/identiti";
import { listSavedItems } from "@/lib/data/workspace";
import { canonicalBrandPath } from "@/lib/domain/identiti-routes";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { organisationMetadata } from "@/lib/seo/metadata";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getIdentitiBrand(slug);
  if (!brand.data) return missingRecordMetadata("Service brand");
  return organisationMetadata(brand.data, { preferCover: true });
}

export default async function ServiceBrandPage({ params }: PageProps) {
  const { slug } = await params;
  const brand = await getIdentitiBrand(slug);
  if (brand.meta.error) return <QueryNotice configured={brand.meta.configured} error={brand.meta.error} />;
  if (!brand.data) {
    if (!brand.meta.configured) return <QueryNotice configured={false} error={null} />;
    notFound();
  }
  const elsewhere = canonicalBrandPath("service_brand", brand.data.passportKind, brand.data.slug);
  if (elsewhere) redirect(elsewhere);
  const current = brand.data;
  const session = await getAuthContext();
  const [projects, performance, strengths, videos, ai, saved, people] = await Promise.all([
    listIdentitiProjects(current.id),
    getBrandPerformance(current.id),
    listBrandStrengths(current.id),
    listBrandVideos(current.id),
    getBrandAi(current.id),
    session.userId ? listSavedItems(session.userId) : Promise.resolve({ data: [] }),
    listBrandPeople(current.id),
  ]);
  await recordIdentitiEvent("brand_profile_view", "organisation", current.id);
  return (
    <>
      <JsonLd data={organizationJsonLd(current)} />
    <ServiceBrandView
      brand={current}
      projects={projects}
      performance={performance}
      strengths={strengths}
      videos={videos}
      ai={ai}
      people={people}
      saved={saved.data.some((row) => row.entityKind === "organisation" && row.entityId === current.id)}
      signedIn={Boolean(session.userId)}
    />
    </>
  );
}
