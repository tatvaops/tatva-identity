import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminSectionNav } from "@/features/admin/admin-chrome";
import { AdminForumLinkForm } from "@/features/admin/admin-forms";
import { AdminEnvRow } from "@/features/admin/admin-ops";
import { EmptyState } from "@/components/states/empty-state";
import { Card } from "@/components/ui/card";
import { listAdminForumLinks } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { forumEnvStatus, vantageApiConfigured } from "@/lib/domain/forum-env";

export const metadata: Metadata = { title: "Forums" };

export default async function AdminForumsPage() {
  await requireOperatorPage("/admin/forums");
  const links = await listAdminForumLinks();
  const forum = forumEnvStatus();
  const live = vantageApiConfigured() && forum.signingKey && forum.writeToken;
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
        className={`mb-6 scroll-mt-24 p-5 ${live ? "border-success/30 bg-success/5" : "border-warning/35 bg-warning/5"}`}
      >
        <p className="text-sm font-semibold">{live ? "Vantage handoff is configured" : "Vantage handoff is not configured"}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {live
            ? "Public Discuss links can sign into Vantage when a mapping has a thread slug."
            : "Public Discuss stays honestly disabled until the keys below are set. You can still store mappings here for later."}
        </p>
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-white px-4 py-2">
          <AdminEnvRow label="Vantage API base" ok={Boolean(forum.apiBaseUrl)} detail={forum.apiBaseUrl ?? "unset"} />
          <AdminEnvRow label="Forum read token" ok={forum.readToken} />
          <AdminEnvRow label="Forum write token" ok={forum.writeToken} />
          <AdminEnvRow label="IDENTITI signing key" ok={forum.signingKey} />
          <AdminEnvRow label="Vantage origin" ok={Boolean(forum.vantageOrigin)} detail={forum.vantageOrigin} />
        </ul>
        <p className="mt-3 text-sm">
          <Link href="/admin/settings#vantage-forums" className="font-medium text-[#2437d4] hover:underline">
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
            <Link href="#mapping-form" className="text-sm font-medium text-[#2437d4] hover:underline">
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
