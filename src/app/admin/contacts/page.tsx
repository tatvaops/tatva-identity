import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { adminFilterHref, parseAdminQuery } from "@/features/admin/admin-list";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { listAdminGigApplications, listAdminJobApplications, listAdminVendorContacts } from "@/lib/admin/data";
import { replyDelayLabel, STATUS_LABELS } from "@/lib/domain/enquiry";
import { requireOperatorPage } from "@/lib/admin/access";
import { listAllTatvaVendors, tatvaVendorsEnvStatus } from "@/lib/tatva-ops/vendors";
import { resolveTatvaApiBaseUrl, resolveTatvaStack } from "@/lib/tatva-ops/stack";

export const metadata: Metadata = { title: "Contacts" };

function haystack(...parts: Array<string | null | undefined>) {
  return parts.filter(Boolean).join(" ").toLowerCase();
}

export default async function AdminContactsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; section?: string }>;
}>) {
  await requireOperatorPage("/admin/contacts");
  const params = await searchParams;
  const query = parseAdminQuery(params.q);
  const needle = query.toLowerCase();
  const section =
    params.section === "jobs" || params.section === "gigs" || params.section === "vendors"
      ? params.section
      : "all";
  const showVendors = section === "all" || section === "vendors";
  const vendorEnv = tatvaVendorsEnvStatus();
  const [contactsAll, jobsAll, gigsAll, tatvaVendors] = await Promise.all([
    listAdminVendorContacts(),
    listAdminJobApplications(),
    listAdminGigApplications(),
    showVendors
      ? listAllTatvaVendors().catch(() => ({ ok: false as const, error: "unreachable" as const }))
      : Promise.resolve({ ok: false as const, error: "not_shown" as const }),
  ]);
  const activeTatvaVendors = tatvaVendors.ok ? tatvaVendors.items.filter((vendor) => !vendor.isArchived) : [];
  const exampleTatvaVendor = activeTatvaVendors[0]?.companyName || activeTatvaVendors[0]?.fullName || null;
  const contacts = needle
    ? contactsAll.filter((row) =>
        haystack(row.sender?.full_name, row.sender?.handle, row.organisation?.name, row.title, row.kind, row.latestBody).includes(
          needle,
        ),
      )
    : contactsAll;
  const jobs = needle
    ? jobsAll.filter((row) =>
        haystack(row.person?.full_name, row.person?.handle, row.job?.title, row.organisation?.name, row.status).includes(needle),
      )
    : jobsAll;
  const gigs = needle
    ? gigsAll.filter((row) =>
        haystack(row.person?.full_name, row.person?.handle, row.gig?.title, row.organisation?.name, row.status).includes(needle),
      )
    : gigsAll;
  const showJobs = section === "all" || section === "jobs";
  const showGigs = section === "all" || section === "gigs";
  const sectionParam = section === "all" ? undefined : section;
  const keep = { q: query || undefined, section: sectionParam };
  // Where each request stands, once the enquiries table exists; left out while it cannot be read.
  const showRequest = contactsAll.some((row) => row.request !== undefined);
  return (
    <div>
      <AdminHeader
        title="Contacts & requests"
        body="When someone sends a request to a company, brand or service on IDENTITI, it lands here. Job and gig applications are listed separately. Requests are not quotes or bookings; hiring and quotes run in Tatva Vertex."
      />
      <AdminSearch
        action="/admin/contacts"
        defaultValue={query}
        placeholder="Person, brand, job, gig or note"
        label="Search contacts and applications"
        hidden={{ section: sectionParam }}
      />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/contacts", { ...keep, section: undefined }),
            label: "All",
            active: section === "all",
            count: contacts.length + jobs.length + gigs.length,
          },
          {
            href: adminFilterHref("/admin/contacts", { ...keep, section: "vendors" }),
            label: "Enquiries",
            active: section === "vendors",
            count: contacts.length,
          },
          {
            href: adminFilterHref("/admin/contacts", { ...keep, section: "jobs" }),
            label: "Job applications",
            active: section === "jobs",
            count: jobs.length,
          },
          {
            href: adminFilterHref("/admin/contacts", { ...keep, section: "gigs" }),
            label: "Gig applications",
            active: section === "gigs",
            count: gigs.length,
          },
        ]}
      />
      {showVendors ? (
        <section id="vendors" className="scroll-mt-24">
          <Card className="mb-4 p-4">
            <p className="text-sm font-semibold">TatvaOps vendor catalog</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Read-only lookup from {resolveTatvaApiBaseUrl()} ({resolveTatvaStack()}). Directory calls use the service
              token when it is set. Addresses use <code className="text-xs">x-api-key</code>, never the service token as
              Bearer. This is not a Vertex quote.
            </p>
            {tatvaVendors.ok ? (
              <p className="mt-2 text-sm">
                {activeTatvaVendors.length.toLocaleString("en-IN")} active vendors
                {exampleTatvaVendor ? ` · e.g. ${exampleTatvaVendor}` : ""}
                . Service token {vendorEnv.serviceTokenConfigured ? "set" : "unset"}; vendor key{" "}
                {vendorEnv.vendorKeyConfigured ? "set" : "unset"}.
              </p>
            ) : (
              <>
                <p className="mt-2 text-sm text-rose-700">Could not load vendors from TatvaOps right now.</p>
                {vendorEnv.serviceTokenConfigured ? null : (
                  <p className="mt-1 text-sm text-amber-800">Set TATVA_SERVICE_TOKEN to load the catalog.</p>
                )}
              </>
            )}
          </Card>
          <h2 className="mb-3 text-lg font-semibold">Enquiries</h2>
          {contacts.length === 0 ? (
            <EmptyState
              title={query ? "No enquiries matched" : "No enquiries yet"}
              body={
                query
                  ? "Try another name, brand or note fragment."
                  : "Requests sent from a company, brand or service page appear here, with phone numbers hidden."
              }
              action={
                query ? (
                  <Link
                    href={adminFilterHref("/admin/contacts", { section: sectionParam })}
                    className="text-sm font-medium text-ops-link hover:underline"
                  >
                    Clear search
                  </Link>
                ) : (
                  <Link href="/service-brands" className="text-sm font-medium text-ops-link hover:underline">
                    Open service brands
                  </Link>
                )
              }
            />
          ) : (
            <AdminTable
              caption="Enquiries"
              headers={["When", "From", "To", "Kind", ...(showRequest ? ["Request"] : []), "Latest note"]}
            >
              {contacts.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-3 text-muted-foreground">{adminDate(row.latestAt)}</td>
                  <td className="px-3 py-3">
                    {row.sender ? (
                      <Link href={`/admin/people/${row.sender.id}`} className="font-medium hover:text-primary">
                        {row.sender.full_name}
                      </Link>
                    ) : (
                      "—"
                    )}
                    <p className="text-xs text-muted-foreground">@{row.sender?.handle}</p>
                  </td>
                  <td className="px-3 py-3">
                    {row.organisation ? (
                      <Link href={`/admin/organisations/${row.organisation.id}`} className="hover:text-primary">
                        {row.organisation.name}
                      </Link>
                    ) : (
                      row.title ?? "—"
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant="outline">{row.kind}</Badge>
                  </td>
                  {showRequest ? (
                    <td className="px-3 py-3">
                      {row.request ? (
                        <>
                          <Badge variant="outline">{STATUS_LABELS[row.request.status]}</Badge>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {replyDelayLabel(row.request.createdAt, row.request.firstReplyAt) ??
                              (row.request.status === "new" ? "No reply yet" : "No reply recorded")}
                          </p>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">Earlier note</span>
                      )}
                    </td>
                  ) : null}
                  <td className="max-w-sm px-3 py-3 text-muted-foreground">
                    {row.latestBody ? row.latestBody.slice(0, 160) : "No message yet"}
                  </td>
                </tr>
              ))}
            </AdminTable>
          )}
        </section>
      ) : null}
      {showJobs ? (
        <section id="jobs" className={showVendors ? "mt-8 scroll-mt-24" : "scroll-mt-24"}>
          <h2 className="mb-3 text-lg font-semibold">Job applications</h2>
          {jobs.length === 0 ? (
            <EmptyState
              title={query ? "No job applications matched" : "No job applications"}
              body={query ? "Try another applicant, role or organisation." : "When someone applies to a job, the row appears here."}
              action={
                query ? (
                  <Link
                    href={adminFilterHref("/admin/contacts", { section: sectionParam })}
                    className="text-sm font-medium text-ops-link hover:underline"
                  >
                    Clear search
                  </Link>
                ) : (
                  <Link href="/admin/opportunities?create=job" className="text-sm font-medium text-ops-link hover:underline">
                    Publish a job
                  </Link>
                )
              }
            />
          ) : (
            <AdminTable caption="Job applications" headers={["When", "Applicant", "Job", "Organisation", "Status"]}>
              {jobs.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
                  <td className="px-3 py-3">
                    {row.person ? (
                      <Link href={`/admin/people/${row.person.id}`} className="font-medium hover:text-primary">
                        {row.person.full_name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {row.job ? (
                      <Link href={`/jobs/${row.job.id}`} className="hover:text-primary">
                        {row.job.title}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{row.organisation?.name ?? "—"}</td>
                  <td className="px-3 py-3">
                    <Badge variant="outline">{row.status}</Badge>
                  </td>
                </tr>
              ))}
            </AdminTable>
          )}
        </section>
      ) : null}
      {showGigs ? (
        <section id="gigs" className={showVendors || showJobs ? "mt-8 scroll-mt-24" : "scroll-mt-24"}>
          <h2 className="mb-3 text-lg font-semibold">Gig applications</h2>
          {gigs.length === 0 ? (
            <EmptyState
              title={query ? "No gig applications matched" : "No gig applications"}
              body={query ? "Try another applicant, gig or organisation." : "When someone applies to a gig, the row appears here."}
              action={
                query ? (
                  <Link
                    href={adminFilterHref("/admin/contacts", { section: sectionParam })}
                    className="text-sm font-medium text-ops-link hover:underline"
                  >
                    Clear search
                  </Link>
                ) : (
                  <Link href="/admin/opportunities?create=gig" className="text-sm font-medium text-ops-link hover:underline">
                    Publish a gig
                  </Link>
                )
              }
            />
          ) : (
            <AdminTable caption="Gig applications" headers={["When", "Applicant", "Gig", "Organisation", "Status"]}>
              {gigs.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
                  <td className="px-3 py-3">
                    {row.person ? (
                      <Link href={`/admin/people/${row.person.id}`} className="font-medium hover:text-primary">
                        {row.person.full_name}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {row.gig ? (
                      <Link href={`/gigs/${row.gig.id}`} className="hover:text-primary">
                        {row.gig.title}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{row.organisation?.name ?? "—"}</td>
                  <td className="px-3 py-3">
                    <Badge variant="outline">{row.status}</Badge>
                  </td>
                </tr>
              ))}
            </AdminTable>
          )}
        </section>
      ) : null}
    </div>
  );
}
