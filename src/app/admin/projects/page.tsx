import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminPager, AdminSearch, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import { ADMIN_PAGE_SIZE, parseAdminCreateIntent, parseAdminPage, parseAdminQuery } from "@/features/admin/admin-list";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { AdminCreateProjectForm } from "@/features/admin/admin-create-forms";
import { AdminProjectMediaForm } from "@/features/admin/admin-forms";
import { adminSetProjectVerified } from "@/lib/admin/actions";
import { listAdminChoices, listAdminProjects } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Projects" };

export default async function AdminProjectsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; page?: string; create?: string }>;
}>) {
  await requireOperatorPage("/admin/projects");
  const params = await searchParams;
  const page = parseAdminPage(params.page);
  const query = parseAdminQuery(params.q);
  const [{ rows, total }, choices] = await Promise.all([listAdminProjects(query, page), listAdminChoices()]);
  const openCreate = parseAdminCreateIntent(params.create) || (rows.length === 0 && !query);
  return (
    <div>
      <AdminHeader
        title="Projects"
        body="Add a live project with cover photo and YouTube walkthrough, or mark an existing one verified. This does not write Vertex work history."
      />
      <AdminCreateProjectForm organisations={choices.organisations} defaultOpen={openCreate} />
      <AdminSearch action="/admin/projects" defaultValue={query} placeholder="Name, slug or city" label="Search projects" />
      {rows.length === 0 ? (
        <EmptyState
          title={query ? "No projects matched" : "No projects yet"}
          body={query ? "Try a different name, slug or city." : "Add a project above. It will appear on the public projects directory."}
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
                <td className="px-3 py-3">{row.status}</td>
                <td className="px-3 py-3">{row.verified ? <Badge variant="success">Verified</Badge> : "—"}</td>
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
          <AdminPager page={page} total={total} pageSize={ADMIN_PAGE_SIZE} href="/admin/projects" query={query} label="Project pages" />
          <h2 className="mb-3 mt-8 text-lg font-semibold">Project media on this page</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {rows.map((row) => (
              <div key={`${row.id}-media`} className="rounded-xl border border-border p-4">
                <p className="mb-3 flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {row.name}
                  <DemoBadge id={row.id} />
                </p>
                <AdminProjectMediaForm
                  projectId={row.id}
                  coverImageUrl={row.cover_image_url}
                  youtubeUrl={row.youtube_url}
                  qcNotes={row.qc_notes}
                  testimonial={row.testimonial}
                  valueLabel={row.value_label}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
