import Link from "next/link";
import { Plus } from "lucide-react";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { listPageHref } from "@/components/layout/page-count";
import { PageNav } from "@/components/layout/page-nav";
import { DirectoryAction, DirectoryHead, DirectoryTabs, DirectoryToolbar, ResultLine } from "@/features/identiti/directory-kit";
import {
  DIRECTORY_TEXT_LINK,
  countLabel,
  meaningfulSummary,
  organisationKindLabel,
} from "@/features/identiti/directory-shared";
import { OrgCard, OrgGrid, coverFirst, leadFeature, type FeatureMode } from "@/features/identiti/org-card";
import { listOrganisations } from "@/lib/data/network";
import { hardDirectoryError, hasMorePages } from "@/lib/data/query";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { organisationTypes } from "@/lib/domain/workspace-schemas";
import type { Organisation } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

const ORG_TYPES: [string, string][] = [
  ["employer", "Employer"],
  ["service_provider", "Service provider"],
  ["vendor", "Vendor"],
  ["subcontractor", "Subcontractor"],
  ["staffing_agency", "Staffing agency"],
  ["general_contractor", "General contractor"],
  ["consultancy", "Consultancy"],
];

/** Sibling directories shown as tabs under every organisation masthead. */
export const ORGANISATION_TABS = [
  { href: "/companies", label: "All organisations", shortLabel: "All" },
  { href: "/service-brands", label: "Service brands" },
  { href: "/product-brands", label: "Product brands" },
] as const;

function CompanyTile({ org, feature }: Readonly<{ org: Organisation; feature?: FeatureMode }>) {
  const place = [org.locality, org.city].filter(Boolean).join(", ") || org.state || null;
  return (
    <OrgCard
      id={org.id}
      name={org.name}
      href={brandPublicHref(org.passportKind ?? "other", org.slug)}
      logoPath={org.logoPath}
      coverPath={org.coverPath}
      kicker={organisationKindLabel(org.type)}
      place={place}
      facts={[
        org.industry,
        org.foundedYear ? `Since ${org.foundedYear}` : null,
        org.teamSizeLabel ? `${org.teamSizeLabel} team` : null,
      ]}
      summary={meaningfulSummary(org.tagline, org.about)}
      feature={feature}
    />
  );
}

export async function CompanyDirectory({
  query,
  type,
  page = 1,
}: Readonly<{
  query?: string;
  type?: string;
  page?: number;
}>) {
  const pageSize = 24;
  // Only known types reach the query; anything else in the URL is ignored.
  const knownType = type && (organisationTypes as readonly string[]).includes(type) ? type : undefined;
  const orgs = await listOrganisations(query, knownType, { page, pageSize });
  const noticeError = hardDirectoryError(orgs.meta, orgs.data.length);
  const total = orgs.total;
  const filtered = Boolean(query?.trim() || knownType);
  const pastEnd = page > 1 && orgs.data.length === 0;
  const filters = { q: query, type: knownType };
  const known = typeof total === "number" ? total : null;
  const body =
    known !== null && known > 0 && !filtered
      ? `${countLabel(known, "organisation", "organisations")} with a public business passport: employers, contractors, service brands and product brands.`
      : "Employers, contractors, service brands and product brands, each with a public business passport.";
  const first = (page - 1) * pageSize + 1;
  const last = (page - 1) * pageSize + orgs.data.length;
  const summary =
    known !== null && known > orgs.data.length
      ? `Showing ${first}–${last} of ${countLabel(known, "organisation", "organisations")}`
      : `Showing ${countLabel(known ?? orgs.data.length, "organisation", "organisations")}`;

  // Cover cards lead one shared grid; the first widens when they would leave a gap in the row.
  const groups = coverFirst(orgs.data);
  const lead = leadFeature(groups.withCover.length);

  return (
    <div className="min-w-0">
      <DirectoryHead
        eyebrow="Organisations"
        title="Business passports"
        body={body}
        action={
          <DirectoryAction href="/companies/new">
            <Plus aria-hidden />
            Create organisation
          </DirectoryAction>
        }
      >
        <DirectoryTabs tabs={ORGANISATION_TABS} label="Organisation directories" />
      </DirectoryHead>

      <DirectoryToolbar
        path="/companies"
        label="Filter organisations"
        className="mb-4"
        search={{ name: "q", label: "Search organisations", value: query?.trim(), placeholder: "Name, service or industry" }}
        selects={[{ name: "type", label: "Organisation type", short: "Type", value: knownType, anyLabel: "Any type", options: ORG_TYPES }]}
      />

      <QueryNotice configured={orgs.meta.configured} error={noticeError} variant="inline" />
      {/* Past the last page organisations may well match, so "No organisations match" would be wrong there. */}
      {noticeError || pastEnd ? null : orgs.data.length > 0 || filtered ? (
        <ResultLine summary={orgs.data.length === 0 ? "No organisations match" : summary} />
      ) : null}
      {noticeError ? null : pastEnd ? (
        <EmptyState
          title="No more organisations on this page"
          body="This is past the end of the list. Go back to the first page or change the filters."
          action={
            <Link href={listPageHref("/companies", filters)} className={DIRECTORY_TEXT_LINK}>
              First page
            </Link>
          }
        />
      ) : orgs.data.length === 0 ? (
        <EmptyState
          title={filtered ? "No matching organisations" : "No organisations yet"}
          body={
            filtered
              ? "No published organisation matches. Try a broader name, service or type."
              : "Organisations appear once they publish a business passport. Verification shows after a check completes."
          }
          action={
            filtered ? (
              <Link href="/companies" className={DIRECTORY_TEXT_LINK}>
                Clear filters
              </Link>
            ) : (
              <Link href="/companies/new" className={DIRECTORY_TEXT_LINK}>
                Create organisation
              </Link>
            )
          }
        />
      ) : (
        <OrgGrid label="Organisations">
          {groups.ordered.map((org, index) => (
            <li key={org.id} className={cn("min-w-0", index === 0 ? lead.span : "")}>
              <CompanyTile org={org} feature={index === 0 ? lead.mode : "none"} />
            </li>
          ))}
        </OrgGrid>
      )}
      <PageNav
        path="/companies"
        page={page}
        total={total}
        pageSize={pageSize}
        hasMore={hasMorePages({ page, pageSize, total, received: orgs.data.length })}
        params={filters}
      />
    </div>
  );
}
