import Link from "next/link";
import { CompanyCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { FilterDrawer } from "@/components/layout/filter-drawer";
import { Input } from "@/components/ui/input";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PageNav } from "@/components/layout/page-nav";
import { listOrganisations } from "@/lib/data/network";
import { hardDirectoryError, hasMorePages } from "@/lib/data/query";
import { organisationTypes } from "@/lib/domain/workspace-schemas";

const ORG_TYPES: [string, string][] = [
  ["employer", "Employer"],
  ["service_provider", "Service provider"],
  ["vendor", "Vendor"],
  ["subcontractor", "Subcontractor"],
  ["staffing_agency", "Staffing agency"],
  ["general_contractor", "General contractor"],
  ["consultancy", "Consultancy"],
];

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
  const typeLabel = knownType ? (ORG_TYPES.find(([value]) => value === knownType)?.[1] ?? knownType.replaceAll("_", " ")) : undefined;
  const total = orgs.total;
  const active = [
    ["Search", query],
    ["Type", typeLabel],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  const filtered = active.length > 0;
  return (
    <div className="grid min-w-0 gap-x-6 gap-y-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <FilterDrawer title="Filters">
        <form method="get" className="h-fit space-y-3.5 rounded-lg border border-border bg-white p-3.5 sm:space-y-4 sm:p-4">
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Organisation</legend>
            <label className="sr-only" htmlFor="org-q">
              Search companies
            </label>
            <Input id="org-q" name="q" defaultValue={query} placeholder="Name, service or industry" className="h-11 lg:h-10" />
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">Type</legend>
            <label className="sr-only" htmlFor="org-type">
              Organisation type
            </label>
            <select
              id="org-type"
              name="type"
              defaultValue={knownType}
              className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10"
            >
              <option value="">Any type</option>
              {ORG_TYPES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </fieldset>
          <button
            type="submit"
            className="pressable h-11 w-full rounded-md bg-brand text-sm font-medium text-primary-foreground hover:bg-brand-hover lg:h-10"
          >
            Apply filters
          </button>
        </form>
      </FilterDrawer>
      <div className="min-w-0">
        <QueryNotice configured={orgs.meta.configured} error={noticeError} />
        {noticeError ? null : orgs.data.length > 0 || filtered ? (
          <div className="mb-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <p className="type-meta">
              {page > 1 ? `Page ${page} · ` : ""}Showing {orgs.data.length}
              {typeof total === "number" && total > orgs.data.length ? ` of ${total}` : ""}{" "}
              {(total ?? orgs.data.length) === 1 ? "organisation" : "organisations"}
              {filtered ? " for" : ""}
            </p>
            {active.map(([label, value]) => (
              <span
                key={label}
                className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-sm border border-border bg-white px-2 py-0.5 text-xs text-text-secondary"
              >
                <span className="text-muted-foreground">{label}:</span>
                <span className="truncate font-medium text-foreground">{value}</span>
              </span>
            ))}
            {filtered ? (
              <Link
                href="/companies"
                className="inline-flex min-h-11 items-center text-xs font-medium text-brand hover:underline sm:min-h-0"
              >
                Clear filters
              </Link>
            ) : null}
          </div>
        ) : null}
        {noticeError ? null : orgs.data.length === 0 && page > 1 ? (
          <EmptyState
            title="No more organisations on this page"
            body="Past the end of the list — go to the first page or change filters."
            action={
              <Link
                href="/companies"
                className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
              >
                First page
              </Link>
            }
          />
        ) : orgs.data.length === 0 ? (
          <EmptyState
            title={filtered ? "No matching organisations" : "No organisations yet"}
            body={
              filtered
                ? "No published organisation matches. Try a broader name, service, or type."
                : "Organisations appear once they publish a business passport. Verification shows after a check completes."
            }
            action={
              filtered ? null : (
                <Link
                  href="/companies/new"
                  className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0"
                >
                  Create organisation
                </Link>
              )
            }
          />
        ) : (
          <DirectoryList>
            {orgs.data.map((o) => (
              <DirectoryListItem key={o.id}>
                <CompanyCard org={o} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
        <PageNav
          path="/companies"
          page={page}
          total={total}
          hasMore={hasMorePages({ page, pageSize, total, received: orgs.data.length })}
          params={{ q: query, type: knownType }}
        />
      </div>
    </div>
  );
}
