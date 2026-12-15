import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminSectionNav } from "@/features/admin/admin-chrome";
import { AdminForumLinkForm } from "@/features/admin/admin-forms";
import { AdminEnvRow } from "@/features/admin/admin-ops";
import { EmptyState } from "@/components/states/empty-state";
import { Card } from "@/components/ui/card";
import { listAdminForumLinks } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { discussHandoffConfigured, forumEnvStatus, vantageApiConfigured } from "@/lib/domain/forum-env";

export const metadata: Metadata = { title: "Forums" };

export default async function AdminForumsPage() {
  await requireOperatorPage("/admin/forums");
  const links = await listAdminForumLinks();
  const forum = forumEnvStatus();
  const discussLive = discussHandoffConfigured();
  const hubApiLive = vantageApiConfigured();
  return (
    <div>
      <AdminHeader
        title="Forum mappings"
        body="Map IDENTITI brands and products to Vantage thread slugs. IDENTITI never hosts the discussion and never invents threads."
      />
      <AdminSectionNav
        items={[
          { href: "#status", label: "Handoff status" },
          { href: "#mapping-form", label: "Add mapping" },
          { href: "#mappings", label: "Saved mappings" },
        ]}
      />
      <Card
        id="status"
        className={`mb-6 scroll-mt-24 p-5 ${discussLive ? "border-success/30 bg-success/5" : "border-warning/35 bg-warning/5"}`}
      >
        <p className="text-sm font-semibold">
          {discussLive ? "Discuss handoff is configured" : "Discuss handoff is not configured"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {discussLive
            ? "Public Start discussion can mint a signed Vantage context JWT. Hub API and write token are separate."
            : "Public Discuss stays honestly disabled until IDENTITI_FORUM_PRIVATE_KEY is set. You can still store mappings here for later."}
        </p>
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-white px-4 py-2">
          <AdminEnvRow label="IDENTITI signing key" ok={forum.signingKey} />
          <AdminEnvRow label="Forum write token" ok={forum.writeToken} />
          <AdminEnvRow
            label="Vantage hub API"
            ok={hubApiLive}
            detail={hubApiLive ? forum.apiBaseUrl ?? "set" : "leave empty until partner hubs ship"}
          />
          <AdminEnvRow label="Forum read token" ok={forum.readToken} />
          <AdminEnvRow label="Vantage origin" ok={Boolean(forum.vantageOrigin)} detail={forum.vantageOrigin} />
        </ul>
        <p className="mt-3 text-sm">
          <Link href="/admin/settings#vantage-forums" className="font-medium text-ops-link hover:underline">
            Open Settings for the full integration checklist →
          </Link>
        </p>
      </Card>
      <Card id="mapping-form" className="mb-6 scroll-mt-24 p-5">
        <p className="mb-3 text-sm font-semibold">Add or update a mapping</p>
        <AdminForumLinkForm />
      </Card>
      <div id="mappings" className="scroll-mt-24">
      {links.length === 0 ? (
        <EmptyState
          title="No forum mappings yet"
          body="Attach a Vantage thread slug to a brand or product when one exists. Without VANTAGE_* keys, public Discuss remains disabled."
          action={
            <Link href="#mapping-form" className="text-sm font-medium text-ops-link hover:underline">
              Add a mapping
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {links.map((link) => (
            <Card key={link.id} className="p-5">
              <p className="text-sm font-medium">
                {link.entity_type} · {link.entity_id}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {link.thread_slug || "no slug"} · {link.status}
              </p>
              <div className="mt-3">
                <AdminForumLinkForm
                  id={link.id}
                  entityType={link.entity_type}
                  entityId={link.entity_id}
                  threadSlug={link.thread_slug ?? ""}
                  canonicalUrl={link.canonical_url ?? ""}
                  status={link.status}
                />
              </div>
            </Card>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
