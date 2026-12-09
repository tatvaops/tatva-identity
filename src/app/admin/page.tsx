import type { Metadata } from "next";
import { AdminHeader, AdminStat, adminDate } from "@/features/admin/admin-chrome";
import { AdminNextSteps, AdminVolumeToggle } from "@/features/admin/admin-ops";
import { EmptyState } from "@/components/states/empty-state";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { countAdminViews, listAdminVerifications, loadAdminStats } from "@/lib/admin/data";
import { buildAdminQueues } from "@/lib/admin/overview";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DemoBadge } from "@/components/identity/demo-badge";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Operations overview" };

export default async function AdminOverviewPage() {
  await requireOperatorPage("/admin");
  const [stats, views, pending] = await Promise.all([
    loadAdminStats(),
    countAdminViews(),
    listAdminVerifications("pending"),
  ]);
  if (!stats) {
    return (
      <EmptyState title="Operations data is unavailable" body="Sign in as a platform operator with service-role access configured." />
    );
  }
  const queues = buildAdminQueues(stats);
  return (
    <div>
      <AdminHeader
        title="Operations overview"
        body="Start with the queues below. Publish people, organisations, projects and listings when you are ready — hire, quote and Vertex history stay out of this console."
      />
      <AdminNextSteps queues={queues} />
      <section className="mb-8" aria-labelledby="verification-preview">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="verification-preview" className="text-lg font-semibold">
            Verification queue
          </h2>
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/verifications">Open full queue</Link>
          </Button>
        </div>
        {pending.rows.length === 0 ? (
          <EmptyState
            title="No pending checks"
            body="When someone requests identity, employment or trade verification, it appears here first."
            action={
              <Link href="/admin/verifications?create=1#admin-create" className="text-sm font-medium text-[#2437d4] hover:underline">
                File a verification request
              </Link>
            }
          />
        ) : (
          <ul className="space-y-2">
            {pending.rows.slice(0, 6).map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-white px-4 py-3 text-sm">
                <div>
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    {row.person?.full_name ?? "Person"}
                    <DemoBadge id={row.profile_id} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    @{row.person?.handle} · {row.kind} · {adminDate(row.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="warning">{row.status}</Badge>
                  <Button asChild size="sm">
                    <Link
                      href={
                        row.person?.handle
                          ? `/admin/verifications?q=${encodeURIComponent(row.person.handle)}#request-${row.id}`
                          : `/admin/verifications#request-${row.id}`
                      }
                    >
                      Review
                    </Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm font-semibold">Demonstration data</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Seed rows are labelled demonstration data. They are {stats.seedEnabled ? "visible" : "hidden"} in public directories.
          </p>
          <Link href="/admin/settings" className="mt-3 inline-block text-sm font-medium text-[#2437d4] hover:underline">
            Open settings →
          </Link>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Hidden from discovery</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {stats.hiddenPeople} people and {stats.hiddenOrganisations} organisations are held out of public search.
          </p>
        </Card>
      </div>
      <AdminVolumeToggle>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStat label="People" value={stats.people} href="/admin/people" />
          <AdminStat label="Organisations" value={stats.organisations} href="/admin/organisations" />
          <AdminStat label="Projects" value={stats.projects} href="/admin/projects" />
          <AdminStat label="Open jobs" value={stats.openJobs} href="/admin/opportunities" />
          <AdminStat label="Open gigs" value={stats.openGigs} href="/admin/opportunities" />
          <AdminStat label="Visible posts" value={stats.posts} href="/admin/moderation" />
          <AdminStat label="Operators" value={stats.operators} href="/admin/settings" />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <AdminStat label="Profile views (7d)" value={views.profileViews} href="/admin/activity" />
          <AdminStat label="Organisation views (7d)" value={views.orgViews} href="/admin/activity" />
          <AdminStat label="Search appearances (7d)" value={views.searchAppearances} href="/admin/activity" />
        </div>
      </AdminVolumeToggle>
    </div>
  );
}