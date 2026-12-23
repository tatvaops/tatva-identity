import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminSectionNav } from "@/features/admin/admin-chrome";
import { AdminForumLinkEditor, AdminForumLinkForm } from "@/features/admin/admin-forms";
import { AdminEnvRow } from "@/features/admin/admin-ops";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { OrgMonogram } from "@/components/identity/visuals";
import { Card } from "@/components/ui/card";
import { listAdminForumLinks, listAdminForumTargets } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { isDemoRecordId } from "@/lib/domain/demo";
import { discussHandoffConfigured, forumEnvStatus, vantageApiConfigured } from "@/lib/domain/forum-env";
import { humanizeKey, labelFor } from "@/lib/domain/humanize";

export const metadata: Metadata = { title: "Forums" };

const ENTITY_TYPE_LABELS: Readonly<Record<string, string>> = {
  service_brand: "Service brand",
  product_brand: "Product brand",
  product: "Product",
};

export default async function AdminForumsPage() {
  await requireOperatorPage("/admin/forums");
  const [links, targets] = await Promise.all([listAdminForumLinks(), listAdminForumTargets()]);
  const forum = forumEnvStatus();
  const discussLive = discussHandoffConfigured();
  const hubApiLive = vantageApiConfigured();
  return (
    <div>
      <AdminHeader title="Forums" body="Link brands and products to their Vantage discussion threads." />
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
            ? "Members can start a discussion about a brand or product from the public Forums page. The read API and webhook write token are set up separately."
            : "Public discussions stay off until the signing key is added to this deployment. You can still save mappings for later."}
        </p>
        {/* The same names as the Vantage Forums card on Settings, so one setting reads the same on both pages. */}
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-white px-4 py-2">
          <AdminEnvRow label="Signing key" ok={forum.signingKey} />
          <AdminEnvRow label="Webhook write token" ok={forum.writeToken} />
          {/* The read API (and its token) waits for Vantage partner hubs, so an empty hub address needs nothing yet. */}
          {forum.apiBaseUrl ? (
            <AdminEnvRow label="Read API" ok={hubApiLive} detail={forum.apiBaseUrl} />
          ) : (
            <AdminEnvRow
              label="Read API"
              ok
              statusLabel="Not needed yet"
              detail="Leave empty until partner hubs ship"
            />
          )}
          {forum.apiBaseUrl ? (
            <AdminEnvRow label="Read API token" ok={forum.readToken} />
          ) : (
            <AdminEnvRow
              label="Read API token"
              ok
              statusLabel={forum.readToken ? "Ready" : "Not needed yet"}
              detail={forum.readToken ? undefined : "Used only with the read API"}
            />
          )}
          <AdminEnvRow label="Forums origin" ok={Boolean(forum.vantageOrigin)} detail={forum.vantageOrigin} />
        </ul>
        <p className="mt-3 text-sm">
          <Link href="/admin/settings#vantage-forums" className="font-medium text-ops-link hover:underline">
            Open Settings for the full integration checklist →
          </Link>
        </p>
      </Card>
      <Card id="mapping-form" className="mb-6 scroll-mt-24 p-5">
        <p className="mb-3 text-sm font-semibold">Add a mapping</p>
        <AdminForumLinkForm targets={targets} />
      </Card>
      <div id="mappings" className="scroll-mt-24">
      {links.length === 0 ? (
        <EmptyState
          title="No forum mappings yet"
          body={
            discussLive
              ? "Attach a Vantage thread slug to a brand or product when one exists."
              : "Attach a Vantage thread slug to a brand or product when one exists. Public discussions stay off until the signing key is added."
          }
          action={
            <Link href="#mapping-form" className="text-sm font-medium text-ops-link hover:underline">
              Add a mapping
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {links.map((link) => {
            const typeLabel = labelFor(ENTITY_TYPE_LABELS, link.entity_type, "Brand or product");
            // A name only when the record was read; a failed read never says the record is gone.
            const title =
              link.entityName ?? (link.entityMissing ? `${typeLabel} no longer available` : `${typeLabel} name could not be loaded`);
            const demoId = [link.entity_id, link.ownerId].find((value) => isDemoRecordId(value)) ?? null;
            return (
              <Card key={link.id} className="p-5">
                <div className="flex items-start gap-3">
                  <OrgMonogram name={link.brandName ?? link.entityName} size={40} src={link.logoPath} loading="lazy" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                      {title}
                      <DemoBadge id={demoId} />
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {typeLabel}
                      {link.brandName ? ` of ${link.brandName}` : ""} · {link.entity_id}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                      {link.thread_slug ? `Thread ${link.thread_slug}` : "No thread yet"} · {humanizeKey(link.status)}
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  {/* The edit form, with its list of every brand or product, is mounted only once it is opened. */}
                  <AdminForumLinkEditor
                    id={link.id}
                    entityType={link.entity_type}
                    entityId={link.entity_id}
                    entityName={link.entityName}
                    threadSlug={link.thread_slug ?? ""}
                    canonicalUrl={link.canonical_url ?? ""}
                    status={link.status}
                    targets={targets}
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
