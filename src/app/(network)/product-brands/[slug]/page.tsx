import { JsonLd, organizationJsonLd } from "@/lib/seo/json-ld";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ProductBrandView } from "@/features/identiti/product-brand-view";
import { brandSectionFailures } from "@/features/identiti/brand-sections";
import { BrandOwnerChecklist, canEditBrandPage } from "@/features/identiti/brand-owner-tools";
import { BrandCatalogueSections } from "@/features/company/company-sections";
import { loadFailed } from "@/features/profile/section-load";
import { QueryNotice } from "@/components/states/empty-state";
import { enquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryOwnerStrip } from "@/features/enquiries/enquiry-owner-strip";
import { getEnquiryPageContext } from "@/lib/data/enquiries";
import { getAuthContext } from "@/lib/data/query";
import { getBrandAi, getIdentitiBrand, listBrandPeople, listBrandProducts, listBrandVideos, listIdentitiProjects, listProductProjectUses, recordIdentitiEvent } from "@/lib/data/identiti";
import { listOrgCredentials, listOrgServices } from "@/lib/data/network";
import { listSavedItems, userCanManageOrganisation } from "@/lib/data/workspace";
import { canonicalBrandPath } from "@/lib/domain/identiti-routes";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { organisationMetadata } from "@/lib/seo/metadata";

type PageProps = { params: Promise<{ slug: string }> };

/**
 * Anyone on the brand's staff (owner, admin or recruiter) is not a visitor on its page,
 * so never gets the contact actions; only owners and admins may edit it. The edit check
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
  if (brand.meta.error || !brand.data) return missingRecordMetadata("Product brand");
  return organisationMetadata(brand.data, { preferCover: true });
}

export default async function ProductBrandPage({ params }: PageProps) {
  const { slug } = await params;
  const brand = await getIdentitiBrand(slug);
  if (brand.meta.error) return <QueryNotice configured={brand.meta.configured} error={brand.meta.error} variant="page" />;
  if (!brand.data) {
    if (!brand.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    notFound();
  }
  const elsewhere = canonicalBrandPath("product_brand", brand.data.passportKind, brand.data.slug);
  if (elsewhere) redirect(elsewhere);
  const session = await getAuthContext();
  const [products, projects, uses, ai, saved, videos, people, access, enquiryContext, services, credentials] = await Promise.all([
    listBrandProducts(brand.data.id),
    listIdentitiProjects(brand.data.id),
    listProductProjectUses(brand.data.id),
    getBrandAi(brand.data.id),
    session.userId ? listSavedItems(session.userId) : Promise.resolve({ data: [] }),
    listBrandVideos(brand.data.id),
    listBrandPeople(brand.data.id),
    viewerAccess(session.userId, brand.data.id),
    // Requests (switch "company-enquiries"): who receives them, the viewer's open one, the reply time.
    getEnquiryPageContext({
      target: { kind: "organisation", id: brand.data.id },
      viewerId: session.userId,
      viewerCity: session.profile?.city ?? null,
    }),
    // What the owner lists under Services and credentials on the edit page.
    listOrgServices(brand.data.id),
    listOrgCredentials(brand.data.id),
  ]);
  const enquiry = enquiryButtonData(enquiryContext, {
    viewerId: session.userId,
    path: `/product-brands/${brand.data.slug}`,
    staff: access.isStaff,
  });
  await recordIdentitiEvent("brand_profile_view", "organisation", brand.data.id);
  return (
    <>
      <JsonLd data={organizationJsonLd(brand.data)} />
    <ProductBrandView
      brand={brand.data}
      products={products.data}
      uses={uses.data}
      projects={projects.data}
      videos={videos.data}
      people={people.data}
      ai={ai}
      // A failed read comes back as an empty list: the view says so instead of "none yet".
      unavailable={brandSectionFailures({ products, uses, projects, videos, people })}
      saved={saved.data.some((row) => row.entityKind === "organisation" && row.entityId === brand.data!.id)}
      signedIn={Boolean(session.userId)}
      canEdit={access.canEdit}
      isStaff={access.isStaff}
      enquiry={enquiry}
      catalogue={
        <BrandCatalogueSections
          org={brand.data}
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
            {access.canEdit ? <BrandOwnerChecklist brand={brand.data} /> : null}
          </>
        ) : null
      }
    />
    </>
  );
}
