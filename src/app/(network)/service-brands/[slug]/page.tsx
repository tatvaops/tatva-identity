import { JsonLd, organizationJsonLd } from "@/lib/seo/json-ld";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ServiceBrandView } from "@/features/identiti/service-brand-view";
import { brandSectionFailures } from "@/features/identiti/brand-sections";
import { BrandOwnerChecklist, canEditBrandPage } from "@/features/identiti/brand-owner-tools";
import { BrandCatalogueSections } from "@/features/company/company-sections";
import { loadFailed } from "@/features/profile/section-load";
import { QueryNotice } from "@/components/states/empty-state";
import { enquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryOwnerStrip } from "@/features/enquiries/enquiry-owner-strip";
import { getEnquiryPageContext } from "@/lib/data/enquiries";
import { getAuthContext, MAX_PAGE_SIZE } from "@/lib/data/query";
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
import { listOrgCredentials, listOrgServices, listProjects } from "@/lib/data/network";
import { listSavedItems, userCanManageOrganisation } from "@/lib/data/workspace";
import { canonicalBrandPath } from "@/lib/domain/identiti-routes";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { organisationMetadata } from "@/lib/seo/metadata";
import { operatingYears, projectDelivery } from "./service-brand-facts";

type PageProps = { params: Promise<{ slug: string }> };

/**
 * Anyone on the brand's staff (owner, admin or recruiter) is not a visitor on its page,
 * so never gets the request actions; only owners and admins may edit it. The edit check
 * runs only for staff.
 */
async function viewerAccess(userId: string | null, organisationId: string) {
  const isStaff = await userCanManageOrganisation(userId, organisationId);
  return { isStaff, canEdit: isStaff ? await canEditBrandPage(userId, organisationId) : false };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getIdentitiBrand(slug);
  // A failed read is not a page to index.
  if (brand.meta.error || !brand.data) return missingRecordMetadata("Service brand");
  return organisationMetadata(brand.data, { preferCover: true });
}

export default async function ServiceBrandPage({ params }: PageProps) {
  const { slug } = await params;
  const brand = await getIdentitiBrand(slug);
  if (brand.meta.error) return <QueryNotice configured={brand.meta.configured} error={brand.meta.error} variant="page" />;
  if (!brand.data) {
    if (!brand.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    notFound();
  }
  const elsewhere = canonicalBrandPath("service_brand", brand.data.passportKind, brand.data.slug);
  if (elsewhere) redirect(elsewhere);
  const current = brand.data;
  const session = await getAuthContext();
  const [projects, projectFacts, performance, strengths, videos, ai, saved, people, access, enquiryContext, services, credentials] = await Promise.all([
    listIdentitiProjects(current.id),
    // The same projects with their status and the brand's role on each: only completed work
    // as main contractor counts as delivered.
    listProjects({ organisationId: current.id, pageSize: MAX_PAGE_SIZE }),
    getBrandPerformance(current.id),
    listBrandStrengths(current.id),
    listBrandVideos(current.id),
    getBrandAi(current.id),
    session.userId ? listSavedItems(session.userId) : Promise.resolve({ data: [] }),
    listBrandPeople(current.id),
    viewerAccess(session.userId, current.id),
    // Requests (switch "company-enquiries"): who receives them, the viewer's open one, the reply time.
    getEnquiryPageContext({
      target: { kind: "organisation", id: current.id },
      viewerId: session.userId,
      viewerCity: session.profile?.city ?? null,
    }),
    // What the owner lists under Services and credentials on the edit page.
    listOrgServices(current.id),
    listOrgCredentials(current.id),
  ]);
  const enquiry = enquiryButtonData(enquiryContext, {
    viewerId: session.userId,
    path: `/service-brands/${current.slug}`,
    staff: access.isStaff,
  });
  await recordIdentitiEvent("brand_profile_view", "organisation", current.id);
  return (
    <>
      <JsonLd data={organizationJsonLd(current)} />
    <ServiceBrandView
      brand={current}
      projects={projects.data}
      performance={performance.data}
      strengths={strengths.data}
      videos={videos.data}
      ai={ai}
      people={people.data}
      // A failed read comes back as an empty list: the view says so instead of "none yet".
      unavailable={brandSectionFailures({ projects, performance, strengths, videos, people })}
      // A failed role and status read claims nothing as delivered, and the header says the figure is missing.
      delivery={loadFailed(projectFacts.meta) ? null : projectDelivery(current.id, projectFacts.data, projectFacts.total)}
      // Counted on the server in India time, so the browser never recomputes it from its own clock.
      operatingYears={operatingYears(current.foundedYear, new Date())}
      saved={saved.data.some((row) => row.entityKind === "organisation" && row.entityId === current.id)}
      signedIn={Boolean(session.userId)}
      canEdit={access.canEdit}
      isStaff={access.isStaff}
      enquiry={enquiry}
      catalogue={
        <BrandCatalogueSections
          org={current}
          services={services.data}
          credentials={credentials.data}
          unavailable={{ services: loadFailed(services.meta), credentials: loadFailed(credentials.meta) }}
          canEdit={access.canEdit}
          isStaff={access.isStaff}
          signedIn={Boolean(session.userId)}
          enquiry={enquiry}
        />
      }
      ownerPanel={
        access.canEdit || enquiryContext.owner !== undefined ? (
          <>
            {enquiryContext.owner !== undefined ? <EnquiryOwnerStrip stats={enquiryContext.owner} /> : null}
            {access.canEdit ? <BrandOwnerChecklist brand={current} /> : null}
          </>
        ) : null
      }
    />
    </>
  );
}
