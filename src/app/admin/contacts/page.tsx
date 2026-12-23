import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { adminFilterHref, parseAdminQuery } from "@/features/admin/admin-list";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { listAdminGigApplications, listAdminJobApplications, listAdminVendorContacts } from "@/lib/admin/data";
import { applicationStatusLabel } from "@/lib/domain/application-lifecycle";
import { replyDelayLabel, STATUS_LABELS, type EnquiryStatus } from "@/lib/domain/enquiry";
import { labelFor } from "@/lib/domain/humanize";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Inbox" };

function haystack(...parts: Array<string | null | undefined>) {
  return parts.filter(Boolean).join(" ").toLowerCase();
}

/**
 * The thread kinds listed here: a structured enquiry, or an earlier free-text note sent to an organisation
 * (sending an enquiry turns that thread into an enquiry). Any other kind reads as words, never as a stored key.
 */
const CONTACT_KIND_LABELS: Readonly<Record<string, string>> = { enquiry: "Enquiry", organisation: "Message" };

function contactKindLabel(kind: string | null | undefined) {
  return labelFor(CONTACT_KIND_LABELS, kind, "—");
}

/** How soon the organisation first replied to a request, or that no reply is recorded yet. */
function replyNote(request: Readonly<{ status: EnquiryStatus; createdAt: string; firstReplyAt: string | null }>) {
  return (
    replyDelayLabel(request.createdAt, request.firstReplyAt) ??
    (request.status === "new" ? "No reply yet" : "No reply recorded")
  );
}

/**
 * A request is several labelled lines (what is asked, where, when, how to reply), already with numbers hidden.
 * Keep its line breaks. The note is at most 24rem wide (max-w-sm sits here: a <td> ignores max-width), and four lines
 * of that hold at most about 260 characters, so a shorter note is shown whole. A longer one shows four lines and opens
 * in place, so it can be read whole on a phone too.
 */
function LatestNote({ body }: Readonly<{ body: string }>) {
  if (body.split("\n").length <= 4 && body.length <= 260) {
    return <p className="max-w-sm break-words whitespace-pre-line">{body}</p>;
  }
  return (
    <details className="group max-w-sm">
      <summary className="cursor-pointer list-none rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {/* Hidden from screen readers, so the summary is named only by its "Show" label and the note is read once, below. */}
        <span aria-hidden="true" className="line-clamp-4 break-words whitespace-pre-line group-open:hidden">
          {body}
        </span>
        <span className="inline-flex min-h-11 items-center text-xs font-medium text-ops-link hover:underline sm:min-h-0 sm:pt-1">
          <span className="group-open:hidden">Show the full note</span>
          <span className="hidden group-open:inline">Show less</span>
        </span>
      </summary>
      <p className="break-words whitespace-pre-line">{body}</p>
    </details>
  );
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
  const [contactsAll, jobsAll, gigsAll] = await Promise.all([
    listAdminVendorContacts(),
    listAdminJobApplications(),
    listAdminGigApplications(),
  ]);
  const contacts = needle
    ? contactsAll.filter((row) =>
        haystack(
          row.sender?.full_name,
          row.sender?.handle,
          row.organisation?.name,
          row.title,
          row.kind,
          contactKindLabel(row.kind),
          row.latestBody,
        ).includes(needle),
      )
    : contactsAll;
  // The status is searchable as stored and as shown ("submitted" and "Applied").
  const jobs = needle
    ? jobsAll.filter((row) =>
        haystack(
          row.person?.full_name,
          row.person?.handle,
          row.job?.title,
          row.organisation?.name,
          row.status,
          applicationStatusLabel(row.status),
        ).includes(needle),
      )
    : jobsAll;
  const gigs = needle
    ? gigsAll.filter((row) =>
        haystack(
          row.person?.full_name,
          row.person?.handle,
          row.gig?.title,
          row.organisation?.name,
          row.status,
          applicationStatusLabel(row.status),
        ).includes(needle),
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
        title="Inbox"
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
              stickyActions={false}
              stackOnPhones
            >
              {contacts.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-3 text-muted-foreground">
                    {adminDate(row.latestAt)}
                    {/* On phones each enquiry is a card (stackOnPhones): the From, To, Kind and Request columns are
                        hidden there, so the card repeats them under the date, above the full-width note. */}
                    <div className="mt-1 text-foreground md:hidden">
                      {row.sender ? (
                        <p className="flex flex-wrap items-center gap-x-1.5">
                          <Link
                            href={`/admin/people/${row.sender.id}`}
                            className="inline-flex min-h-11 items-center font-medium hover:text-primary"
                          >
                            {row.sender.full_name}
                          </Link>
                          <span className="text-xs text-muted-foreground">@{row.sender.handle}</span>
                        </p>
                      ) : null}
                      <p className="flex flex-wrap items-center gap-x-1">
                        <span className="text-muted-foreground">To</span>
                        {row.organisation ? (
                          <Link
                            href={`/admin/organisations/${row.organisation.id}`}
                            className="inline-flex min-h-11 items-center hover:text-primary"
                          >
                            {row.organisation.name}
                          </Link>
                        ) : (
                          <span>{row.title ?? "—"}</span>
                        )}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{contactKindLabel(row.kind)}</Badge>
                        {showRequest && row.request ? (
                          <>
                            <Badge variant="outline">{STATUS_LABELS[row.request.status]}</Badge>
                            <span className="text-xs text-muted-foreground">{replyNote(row.request)}</span>
                          </>
                        ) : null}
                        {showRequest && !row.request ? <span className="text-xs text-muted-foreground">Earlier note</span> : null}
                      </p>
                    </div>
                  </td>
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
                    <Badge variant="outline">{contactKindLabel(row.kind)}</Badge>
                  </td>
                  {showRequest ? (
                    <td className="px-3 py-3">
                      {row.request ? (
                        <>
                          <Badge variant="outline">{STATUS_LABELS[row.request.status]}</Badge>
                          <p className="mt-1 text-xs text-muted-foreground">{replyNote(row.request)}</p>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">Earlier note</span>
                      )}
                    </td>
                  ) : null}
                  <td className="px-3 py-3 text-muted-foreground">
                    {row.latestBody ? <LatestNote body={row.latestBody} /> : "No message yet"}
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
            <AdminTable
              caption="Job applications"
              headers={["When", "Applicant", "Job", "Organisation", "Status"]}
              stickyActions={false}
            >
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
                    <Badge variant="outline">{applicationStatusLabel(row.status)}</Badge>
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
            <AdminTable
              caption="Gig applications"
              headers={["When", "Applicant", "Gig", "Organisation", "Status"]}
              stickyActions={false}
            >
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
                    <Badge variant="outline">{applicationStatusLabel(row.status)}</Badge>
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
