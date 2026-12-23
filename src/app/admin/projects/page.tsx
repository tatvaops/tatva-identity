import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import {
  ADMIN_PAGE_SIZE,
  adminFilterHref,
  parseAdminCreateIntent,
  parseAdminPage,
  parseAdminQuery,
  parseAdminSource,
  parseAdminVerifiedFilter,
} from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { MediaPhoto } from "@/components/identity/media-photo";
import { Badge } from "@/components/ui/badge";
import { AdminCreateProjectForm } from "@/features/admin/admin-create-forms";
import { AdminProjectMediaForm } from "@/features/admin/admin-forms";
import { AdminStatusTabs } from "@/features/admin/admin-ops";
import { adminSetProjectVerified } from "@/lib/admin/actions";
import { listAdminChoices, listAdminProjects, loadAdminStats } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { projectStatusLabel } from "@/lib/domain/project-directory";

export const metadata: Metadata = { title: "Projects" };

export default async function AdminProjectsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; page?: string; create?: string; verified?: string; source?: string }>;
}>) {
  await requireOperatorPage("/admin/projects");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const verified = parseAdminVerifiedFilter(params.verified);
  const source = parseAdminSource(params.source);
  const [{ rows, total }, choices, stats] = await Promise.all([
    listAdminProjects(query, page, verified, source),
    listAdminChoices(),
    loadAdminStats(),
  ]);
  const openCreate =
    parseAdminCreateIntent(params.create) ||
    (rows.length === 0 && !query && verified === "all" && source === "all");
  const verifiedParam = verified === "all" ? undefined : verified;
  const sourceParam = source === "all" ? undefined : source;
  const keep = { q: query || undefined, verified: verifiedParam, source: sourceParam };
  return (
    <div>
      <AdminHeader
        title="Projects"
        body="Add projects with a cover photo and walkthrough video, and mark projects verified."
      />
      <AdminCreateProjectForm organisations={choices.organisations} defaultOpen={openCreate} />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/projects", { ...keep, verified: undefined }),
            label: "All",
            active: verified === "all",
            count: source === "all" ? stats?.projects : undefined,
          },
          {
            href: adminFilterHref("/admin/projects", { ...keep, verified: "yes" }),
            label: "Verified",
            active: verified === "yes",
          },
          {
            href: adminFilterHref("/admin/projects", { ...keep, verified: "no" }),
            label: "Unverified",
            active: verified === "no",
          },
        ]}
      />
      <AdminStatusTabs
        items={[
          {
            href: adminFilterHref("/admin/projects", { ...keep, source: undefined }),
            label: "Any source",
            active: source === "all",
          },
          {
            href: adminFilterHref("/admin/projects", { ...keep, source: "live" }),
            label: "Live",
            active: source === "live",
          },
          {
            href: adminFilterHref("/admin/projects", { ...keep, source: "demo" }),
            label: "Demo",
            active: source === "demo",
          },
        ]}
      />
      <AdminSearch
        action="/admin/projects"
        defaultValue={query}
        placeholder="Name, slug or city"
        label="Search projects"
        hidden={{ verified: verifiedParam, source: sourceParam }}
      />
      {rows.length === 0 ? (
        <EmptyState
          title={query || verified !== "all" || source !== "all" ? "No projects matched" : "No projects yet"}
          body={
            query || verified !== "all" || source !== "all"
              ? "Try a different name, slug, city, verification or source filter."
              : "Add a project above. It will appear on the public projects directory."
          }
          action={
            query || verified !== "all" || source !== "all" ? (
              <Link href="/admin/projects" className="text-sm font-medium text-ops-link hover:underline">
                Clear filters
              </Link>
            ) : (
              <Link href="/admin/projects?create=1#admin-create" className="text-sm font-medium text-ops-link hover:underline">
                Add a project
              </Link>
            )
          }
        />
      ) : (
        <>
          <AdminTable caption="Projects" headers={["Project", "City", "Status", "Verified", "Created", "Actions"]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link href={`/projects/${row.slug}`} className="font-medium hover:text-primary">
                      {row.name}
                    </Link>
                    <DemoBadge id={row.id} />
                  </div>
                  <p className="text-xs text-muted-foreground">Public page /projects/{row.slug}</p>
                </td>
                <td className="px-3 py-3 text-muted-foreground">{row.city ?? "—"}</td>
                <td className="px-3 py-3">{projectStatusLabel(row.status)}</td>
                <td className="px-3 py-3">{row.verified ? <Badge variant="verified">Verified</Badge> : "—"}</td>
                <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
                <td className="px-3 py-3">
                  <AdminActionButton
                    label={row.verified ? "Clear verified" : "Mark verified"}
                    action={adminSetProjectVerified.bind(null, row.id, !row.verified)}
                    confirm={row.verified ? `Clear the verified mark on ${row.name}?` : `Mark ${row.name} verified?`}
                    evidenceLabel="Evidence note"
                    confirmBody="This changes the public Verified badge on the project page immediately."
                    successMessage={row.verified ? "Project verified mark cleared" : "Project marked verified"}
                  />
                </td>
              </tr>
            ))}
          </AdminTable>
          <AdminPager
            page={page}
            total={total}
            pageSize={ADMIN_PAGE_SIZE}
            href="/admin/projects"
            query={query}
            params={{ verified: verifiedParam, source: sourceParam }}
            label="Project pages"
          />
          <h2 className="mt-8 text-lg font-semibold">Project media on this page</h2>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">
            Open a project to edit its cover, walkthrough video, value, QC notes and client note.
          </p>
          {/* Closed by default, so six full forms do not stack up below the table. */}
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {rows.map((row) => (
              <details key={`${row.id}-media`} className="group rounded-xl border border-border">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none"
                  />
                  {/* The stored cover only: no cover, or one that fails to load, shows nothing. */}
                  <MediaPhoto src={row.cover_image_url} alt="" className="size-9 shrink-0 rounded-md border border-border object-cover" />
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <DemoBadge id={row.id} />
                </summary>
                <div className="border-t border-border p-4">
                  <AdminProjectMediaForm
                    projectId={row.id}
                    coverImageUrl={row.cover_image_url}
                    youtubeUrl={row.youtube_url}
                    qcNotes={row.qc_notes}
                    testimonial={row.testimonial}
                    valueLabel={row.value_label}
                  />
                </div>
              </details>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
