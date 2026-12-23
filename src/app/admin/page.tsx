import type { Metadata } from "next";
import { AdminHeader, AdminStat, adminDate } from "@/features/admin/admin-chrome";
import { AdminHealthStrip, AdminNextSteps, AdminVolumeToggle } from "@/features/admin/admin-ops";
import { verificationKindLabel } from "@/features/admin/admin-trust";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { countAdminViews, listAdminVerifications, loadAdminStats } from "@/lib/admin/data";
import { buildAdminHealth, buildAdminQueues } from "@/lib/admin/overview";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { DemoBadge } from "@/components/identity/demo-badge";
import { requireOperatorPage } from "@/lib/admin/access";
import { discussHandoffConfigured } from "@/lib/domain/forum-env";
import { humanizeKey } from "@/lib/domain/humanize";
import { TatvaOpsAd } from "@/features/marketing/tatvaops-ad";
import { currentTatvaOpsAppOrigin } from "@/lib/tatva-ops/stack";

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
  const forum = {
    mappings: stats.forumMappings,
    configured: discussHandoffConfigured(),
  };
  const queues = buildAdminQueues(stats, forum);
  const health = buildAdminHealth(stats, forum);
  // A count whose query failed reads 0 in stats; its tile shows a dash and says so instead.
  const failed = new Set(stats.unavailable ?? []);
  const tile = (key: string, value: number): { value: number | string; hint?: string } =>
    failed.has(key) ? { value: "—", hint: "Count unavailable" } : { value };
  return (
    <div>
      <AdminHeader
        title="Operations overview"
        body="Queues, directory health and publishing shortcuts."
      />
      {failed.size ? (
        <p role="status" className="mb-4 rounded-md border border-warning/35 bg-warning/10 px-3.5 py-2.5 text-sm text-amber-950">
          Some counts could not be loaded, so queues and checks below may read 0 or look clear when they are not. Reload
          before relying on them.
        </p>
      ) : null}
      <div className="mb-6">
        <TatvaOpsAd placement="admin" variant="panel" opsOrigin={currentTatvaOpsAppOrigin()} />
      </div>
      <AdminHealthStrip chips={health} />
      <AdminNextSteps queues={queues} />
      <section className="mb-6" aria-labelledby="verification-preview">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 id="verification-preview" className="text-base font-semibold tracking-tight">
            Verification queue
          </h2>
          <Button asChild size="sm" variant="outline" className="h-11 sm:h-8">
            <Link href="/admin/verifications">Open full queue</Link>
          </Button>
        </div>
        {pending.rows.length === 0 ? (
          <EmptyState
            title="No pending checks"
            body="When someone requests identity, employment or trade verification, it appears here first."
            action={
              <Link href="/admin/verifications?create=1#admin-create" className="text-sm font-medium text-ops-link hover:underline">
                File a verification request
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-white">
            {pending.rows.slice(0, 6).map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    {row.person?.full_name ?? row.organisation?.name ?? "Record no longer available"}
                    <DemoBadge id={row.profile_id ?? row.organisation_id} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {row.person ? `@${row.person.handle}` : row.organisation ? "Organisation" : "Unknown"} ·{" "}
                    {verificationKindLabel(row.kind)} · {adminDate(row.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="warning">{humanizeKey(row.status)}</Badge>
                  <Button asChild size="sm" className="h-11 sm:h-8">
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
      <AdminVolumeToggle>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <AdminStat label="People" {...tile("people", stats.people)} href="/admin/people" />
          <AdminStat label="Brands / orgs" {...tile("organisations", stats.organisations)} href="/admin/organisations" />
          <AdminStat label="Projects" {...tile("projects", stats.projects)} href="/admin/projects" />
          <AdminStat label="Open jobs" {...tile("openJobs", stats.openJobs)} href="/admin/opportunities" />
          <AdminStat label="Open gigs" {...tile("openGigs", stats.openGigs)} href="/admin/opportunities" />
          <AdminStat label="Visible posts" {...tile("posts", stats.posts)} href="/admin/moderation" />
          <AdminStat label="Forum mappings" {...tile("forumMappings", stats.forumMappings)} href="/admin/forums" />
          <AdminStat label="Operators" {...tile("operators", stats.operators)} href="/admin/settings#operators" />
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <AdminStat label="Profile views (7d)" value={views.profileViews} href="/admin/activity" />
          <AdminStat label="Organisation views (7d)" value={views.orgViews} href="/admin/activity" />
          <AdminStat label="Search appearances (7d)" value={views.searchAppearances} href="/admin/activity" />
        </div>
        {(stats.hiddenPeople > 0 || stats.hiddenOrganisations > 0) && (
          <p className="mt-2 text-xs text-muted-foreground">
            Hidden from discovery: {stats.hiddenPeople} people, {stats.hiddenOrganisations} organisations.
          </p>
        )}
      </AdminVolumeToggle>
    </div>
  );
}
