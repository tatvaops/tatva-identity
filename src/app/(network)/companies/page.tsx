import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { listPageHref } from "@/components/layout/page-count";
import { PageNav } from "@/components/layout/page-nav";
import { ORGANISATION_TABS } from "@/features/company/company-directory";
import { DirectoryAction, DirectoryHead, DirectoryTabs, DirectoryToolbar, ResultLine } from "@/features/identiti/directory-kit";
import {
  DIRECTORY_TEXT_LINK,
  boardResultSummary,
  liveCountLead,
  meaningfulSummary,
  organisationKindLabel,
  readBoardPage,
  type SampleLine,
} from "@/features/identiti/directory-shared";
import { OrgCard, OrgGrid, SampleListingsFold, coverFirst, leadFeature, type FeatureMode } from "@/features/identiti/org-card";
import { countLive } from "@/lib/data/count-live";
import { listOrganisations } from "@/lib/data/network";
import { hardDirectoryError, parsePageParam } from "@/lib/data/query";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { SAMPLE_FOLD_FEATURE } from "@/lib/domain/sample-records";
import { organisationTypes } from "@/lib/domain/workspace-schemas";
import { isFeatureEnabled } from "@/lib/features/flags";
import type { Organisation } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Organisations",
  description:
    "Employers, contractors, service brands and product brands in construction, interiors and manufacturing, each with a public business passport.",
};

const PAGE_SIZE = 24;

const ORG_TYPES: [string, string][] = [
  ["employer", "Employer"],
  ["service_provider", "Service provider"],
  ["vendor", "Vendor"],
  ["subcontractor", "Subcontractor"],
  ["staffing_agency", "Staffing agency"],
  ["general_contractor", "General contractor"],
  ["consultancy", "Consultancy"],
];

function organisationHref(org: Organisation) {
  return brandPublicHref(org.passportKind ?? "other", org.slug);
}

function OrganisationTile({ org, feature }: Readonly<{ org: Organisation; feature?: FeatureMode }>) {
  const place = [org.locality, org.city].filter(Boolean).join(", ") || org.state || null;
  return (
    <OrgCard
      id={org.id}
      name={org.name}
      href={organisationHref(org)}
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

function sampleLine(org: Organisation): SampleLine {
  return { id: org.id, href: organisationHref(org), title: org.name, meta: organisationKindLabel(org.type) };
}

/**
 * Organisations: every business passport, live and curated first. While the
 * discovery-sample-fold switch is on, the machine-made sample organisations
 * fold into one band below the grid. The masthead counts live organisations
 * only.
 */
export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; page?: string }>;
}) {
  const { q, type, page: pageParam } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 80) || undefined : undefined;
  const page = parsePageParam(pageParam);
  // Only known types reach the query; anything else in the URL is ignored.
  const knownType = typeof type === "string" && (organisationTypes as readonly string[]).includes(type) ? type : undefined;
  const filtered = Boolean(query || knownType);
  const filters = { q: query, type: knownType };

  const fold = await isFeatureEnabled(SAMPLE_FOLD_FEATURE);
  const [board, live] = await Promise.all([
    readBoardPage((options) => listOrganisations(query, knownType, options), { page, pageSize: PAGE_SIZE, fold }),
    // The masthead states the directory's live size, so a filtered view does not need it.
    filtered ? Promise.resolve(null) : countLive("organisations"),
  ]);
  const { read, view } = board;
  // A page past the last one (an old link, or a directory that shrank) goes to the last page with rows.
  if (view.instead !== null) redirect(listPageHref("/companies", filters, view.instead));

  const noticeError = hardDirectoryError(read.meta, read.data.length);
  const listsDemo = view.sampleCount > 0 || view.rows.some((org) => isDemoRecordId(org.id));
  // The organisations the result line counts (samples left out), less the live ones: the Demo ones listed beside them.
  const demoListed = typeof live === "number" && typeof view.total === "number" ? view.total - live : null;
  const count = noticeError ? null : liveCountLead(live, "organisation", listsDemo, demoListed);
  const summary = boardResultSummary(view, { page, pageSize: PAGE_SIZE, noun: "organisation", filtered });
  const onlySamples = view.rows.length === 0 && view.samples.length > 0;
  // Cover cards lead one shared grid; the first widens when they would leave a gap in the row.
  const groups = coverFirst(view.rows);
  const lead = leadFeature(groups.withCover.length);

  return (
    <div className="min-w-0">
      <DirectoryHead
        eyebrow="Organisations"
        title="Business passports"
        count={count}
        body="Employers, contractors, service brands and product brands, each with a public business passport."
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
        search={{ name: "q", label: "Search organisations", value: query, placeholder: "Name, service or industry" }}
        selects={[{ name: "type", label: "Organisation type", short: "Type", value: knownType, anyLabel: "Any type", options: ORG_TYPES }]}
      />

      <QueryNotice configured={read.meta.configured} error={noticeError} variant="inline" />
      {noticeError || !summary ? null : (
        <ResultLine summary={summary}>
          {onlySamples && filtered ? (
            <Link href="/companies" className={cn(DIRECTORY_TEXT_LINK, "text-[13px]")}>
              Clear filters
            </Link>
          ) : null}
        </ResultLine>
      )}
      {noticeError || view.rows.length > 0 || onlySamples ? null : (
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
      )}
      {groups.ordered.length > 0 ? (
        <OrgGrid label="Organisations">
          {groups.ordered.map((org, index) => (
            <li key={org.id} className={cn("min-w-0", index === 0 ? lead.span : "")}>
              <OrganisationTile org={org} feature={index === 0 ? lead.mode : "none"} />
            </li>
          ))}
        </OrgGrid>
      ) : null}
      <PageNav path="/companies" page={page} total={view.pagerTotal} pageSize={PAGE_SIZE} hasMore={view.hasMore} params={filters} />
      {noticeError ? null : (
        <SampleListingsFold
          lines={view.samples.map(sampleLine)}
          noun="organisation"
          label="Sample organisations"
          open={view.rows.length === 0}
          className={onlySamples ? undefined : "mt-5"}
        />
      )}
    </div>
  );
}
