import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { AdminHeader, AdminSectionNav, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import { AdminGrantForm, AdminMintCredentialForm } from "@/features/admin/admin-forms";
import { adminRevokeCredential, adminRevokeOperator, adminSetSeedEnabled } from "@/lib/admin/actions";
import { listAdminCredentials, listAdminOperators, loadAdminStats } from "@/lib/admin/data";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/identity/demo-badge";
import { EmptyState } from "@/components/states/empty-state";
import {
  bootstrapAdminHandles,
  bootstrapAdminUserIds,
  isPlatformAdminOpenIgnored,
  isPlatformAdminOpenToSignedIn,
} from "@/lib/admin/bootstrap";
import { forumEnvStatus } from "@/lib/domain/forum-env";
import { visionEnvStatus } from "@/lib/auth/tatva-vision";
import { whatsappSignInEnabled, whatsappSwitchOverride } from "@/lib/auth/whatsapp-switch";
import { sessionsConfigured } from "@/lib/supabase/env";
import { tatvaVendorListPath } from "@/lib/tatva-ops/paths";
import { tatvaProjectsEnvStatus } from "@/lib/tatva-ops/projects";
import { listTatvaVendors, tatvaVendorsEnvStatus } from "@/lib/tatva-ops/vendors";
import { AdminEnvRow } from "@/features/admin/admin-ops";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Settings" };

/**
 * Environment variable names, API paths and the reason for the stack choice, for whoever sets up this deployment.
 * Folded away at the foot of a card, so the rows above read as plain status. No secret value is ever printed.
 */
function TechnicalDetails({ items }: Readonly<{ items: ReadonlyArray<readonly [label: string, value: string]> }>) {
  return (
    <details className="group mt-3 border-t border-border pt-1">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-sm font-medium text-text-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ops-accent)] sm:min-h-8 [&::-webkit-details-marker]:hidden">
        Technical details
        <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <dl className="divide-y divide-border text-sm">
        {items.map(([label, value]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1">
            <dt>{label}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere]">
              <code className="text-xs text-muted-foreground">{value}</code>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** What the live vendor directory check found. An answer keeps its HTTP status; only a network error or timeout throws. */
type VendorDirectoryCheck = "ok" | "refused" | "failed" | "unreachable";

/**
 * The Vendor directory row. Only "ok" is green, and each failure says where to look: a refused answer (401 or 403)
 * points at the token, any other answer at TatvaOps itself, and no answer at the network.
 */
function vendorDirectoryRow(check: VendorDirectoryCheck, serviceTokenSet: boolean) {
  if (check === "ok") return { statusLabel: "Reachable", detail: "Checked when this page opened" };
  if (check === "refused") {
    // Without the token the call carries no credential, so there is no token to call refused.
    return serviceTokenSet
      ? { statusLabel: "Token refused", detail: "TatvaOps refused the service token" }
      : { statusLabel: "Token needed", detail: "TatvaOps refused the check, and no service token is set" };
  }
  return {
    statusLabel: check === "failed" ? "Not loading" : "Unreachable",
    detail: "Could not load vendors from TatvaOps right now",
  };
}

export default async function AdminSettingsPage() {
  await requireOperatorPage("/admin/settings");
  const [stats, operators, credentials, whatsappSwitchOn, vendorDirectoryCheck] = await Promise.all([
    loadAdminStats(),
    listAdminOperators(),
    listAdminCredentials(),
    // The same check sign-in itself makes: IDENTITI_WHATSAPP_SIGNIN when set, else the switch on /admin/features.
    whatsappSignInEnabled(),
    // A live read of one vendor. The Service token row only says the variable is set, not that TatvaOps accepts it or
    // answers; members' nearby vendors come from this list. The answer's status is kept, so a refused token is not
    // reported as a network fault: only a network error or timeout, which throws, counts as unreachable.
    listTatvaVendors(1, 1).then(
      (result): VendorDirectoryCheck =>
        result.ok ? "ok" : result.status === 401 || result.status === 403 ? "refused" : "failed",
      (): VendorDirectoryCheck => "unreachable",
    ),
  ]);
  const bootstrapHandles = bootstrapAdminHandles();
  const bootstrapIds = bootstrapAdminUserIds();
  const forum = forumEnvStatus();
  const vision = visionEnvStatus();
  const vendors = tatvaVendorsEnvStatus();
  const vendorDirectory = vendorDirectoryRow(vendorDirectoryCheck, vendors.serviceTokenConfigured);
  const projects = tatvaProjectsEnvStatus();
  // Codes go out only when the switch is on, Tatva Vision is configured and sessions can start (chooseSignInChannel).
  // Tatva Vision being configured is not enough on its own: the sign-in switch is on by default, but an operator can
  // pause it, and then mobile sign-in is paused. Without sessions it is paused whatever the switch says (see the note).
  const whatsappSending = whatsappSwitchOn && vision.enabled && sessionsConfigured();
  const whatsappDetail =
    whatsappSwitchOverride() ??
    (whatsappSwitchOn
      ? "On at Features (on by default): members get their sign-in code on WhatsApp."
      : "Paused at Features: no WhatsApp codes are sent, so members cannot sign in with their mobile number.");
  return (
    <div>
      <AdminHeader
        title="Settings"
        body="Demonstration data, operator access, TatvaOps WhatsApp sign-in and Vantage Forums. Status comes from this deployment's settings, the switches on Features and a live check of the TatvaOps vendor directory. Every change here is audited."
      />
      <AdminSectionNav
        items={[
          { href: "#scope", label: "Scope" },
          { href: "#demo-data", label: "Demo data" },
          { href: "#access", label: "Access" },
          { href: "#whatsapp-otp", label: "TatvaOps / WhatsApp" },
          { href: "#vantage-forums", label: "Vantage Forums" },
          { href: "#grant-operator", label: "Grant operator" },
          { href: "#operators", label: "Operators" },
          { href: "#api-credentials", label: "API credentials" },
        ]}
      />
      <Card id="scope" className="mb-4 scroll-mt-24 border-border p-5">
        <p className="text-sm font-semibold">What this console covers</p>
        <p className="mt-1 text-sm text-muted-foreground">
          IDENTITI people, brands, projects, journals, careers listings, verifications, contacts, forums mappings and
          operator access. It does <span className="font-medium text-foreground">not</span> run Vertex Hire, Vertex
          Quote, payroll or Aadhaar capture.
        </p>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card id="demo-data" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Demonstration data</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Seed rows are labelled demonstration data. Turning this off hides them from public directories without deleting them.
          </p>
          {stats ? (
            <>
              <p className="mt-3 text-sm">Currently {stats.seedEnabled ? "visible" : "hidden"}.</p>
              <div className="mt-3">
                {/* Nothing is deleted and Show undoes it, so Hide is an outline button like Show, not a red one. */}
                <AdminActionButton
                  label={stats.seedEnabled ? "Hide demonstration data" : "Show demonstration data"}
                  action={adminSetSeedEnabled.bind(null, !stats.seedEnabled)}
                  confirm={
                    stats.seedEnabled
                      ? "Hide demonstration data across the whole site?"
                      : "Show demonstration data across the whole site?"
                  }
                  confirmBody={
                    stats.seedEnabled
                      ? "Every demonstration person, organisation, project, listing and post leaves public directories for all visitors. Nothing is deleted."
                      : "Every demonstration person, organisation, project, listing and post appears in public directories for all visitors, labelled Demo."
                  }
                  successMessage={stats.seedEnabled ? "Demonstration data hidden" : "Demonstration data visible"}
                />
              </div>
            </>
          ) : (
            <p className="mt-3 text-sm text-rose-700" role="alert">
              The current setting could not be loaded, so it cannot be changed from here right now.
            </p>
          )}
        </Card>
        <Card id="access" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Who can open this console</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Only people in the operator list below can open Operations. A profile ID pinned on this deployment is added to
            the list the first time that person opens it. A pinned handle can only add the first operator, because handles
            can change owner.
          </p>
          <ul className="mt-4 divide-y divide-border">
            <AdminEnvRow
              label="Access mode"
              ok={!isPlatformAdminOpenToSignedIn()}
              detail={
                isPlatformAdminOpenToSignedIn()
                  ? "Open mode — any signed-in account on this machine"
                  : "Named operators only (production-safe)"
              }
            />
            {/* Bootstrap is only how the first operator gets in: once one exists, an empty list needs no setup. */}
            <AdminEnvRow
              label="Bootstrap profile IDs"
              ok={operators.length > 0 || bootstrapIds.length > 0}
              statusLabel={operators.length > 0 && bootstrapIds.length === 0 ? "Not needed" : undefined}
              detail={`${bootstrapIds.length} listed`}
            />
            <AdminEnvRow
              label="Bootstrap handles"
              ok={operators.length > 0 || bootstrapHandles.length > 0}
              statusLabel={operators.length > 0 ? "Not needed" : undefined}
              detail={
                bootstrapHandles.length > 0 && operators.length > 0
                  ? `${bootstrapHandles.length} listed (inactive — an operator exists)`
                  : `${bootstrapHandles.length} listed`
              }
            />
          </ul>
          {isPlatformAdminOpenIgnored() ? (
            <p className="mt-3 text-sm text-amber-800">
              Open mode is requested on this deployment, but production builds ignore it, so it has no effect here.
              Remove the setting to avoid confusion.
            </p>
          ) : null}
          <TechnicalDetails
            items={[
              ["Bootstrap profile IDs", "PLATFORM_ADMIN_USER_IDS"],
              ["Bootstrap handles", "PLATFORM_ADMIN_HANDLES"],
              ["Open mode (development only)", "PLATFORM_ADMIN_OPEN"],
            ]}
          />
        </Card>
      </div>
      <Card id="whatsapp-otp" className="mt-4 scroll-mt-24 p-5">
        <p className="text-sm font-semibold">WhatsApp sign-in (TatvaOps)</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign-in codes go out on WhatsApp only while the WhatsApp sign-in codes switch is on, Tatva Vision is
          configured and this deployment can start sessions (a usable SUPABASE_SERVICE_ROLE_KEY).
        </p>
        <ul className="mt-4 divide-y divide-border">
          <AdminEnvRow
            label="WhatsApp sign-in codes"
            ok={whatsappSending}
            statusLabel={whatsappSending ? "On" : "Paused"}
            detail={whatsappDetail}
            href="/admin/features#area-settings"
            linkLabel="Open the switch on Features"
          />
          <AdminEnvRow
            label="Tatva Vision configured"
            ok={vision.enabled}
            detail={vision.enabled ? "On (the default)" : "Switched off on this deployment, so no WhatsApp codes are sent"}
          />
          <AdminEnvRow
            label="TatvaOps stack"
            ok={vision.stack === "prod" || vision.readyForProd === false}
            detail={
              vision.stack === "prod"
                ? "Production"
                : vision.readyForProd
                  ? "Development, on the production deployment"
                  : "Development"
            }
          />
          <AdminEnvRow label="Users API host" ok={Boolean(vision.baseUrl)} detail={vision.baseUrl} />
          {/* The host always follows the stack, so this setting never needs doing: a set value is only unused. */}
          <AdminEnvRow
            label="Custom Users API host"
            ok
            statusLabel={vision.customBaseIgnored ? "Not used" : "Not needed"}
            detail={
              vision.customBaseIgnored
                ? "Set, but not used: the host follows the TatvaOps stack"
                : "Not set: the host follows the TatvaOps stack"
            }
          />
          <AdminEnvRow
            label="Service token"
            ok={vendors.serviceTokenConfigured}
            detail={
              vendors.serviceTokenConfigured
                ? "Set: vendor list, vendor details and the service catalogue use it"
                : "Not set — vendor details stay closed"
            }
          />
          <AdminEnvRow
            label="Vendor directory"
            ok={vendorDirectoryCheck === "ok"}
            statusLabel={vendorDirectory.statusLabel}
            detail={vendorDirectory.detail}
          />
          <AdminEnvRow
            label="Vendor-service key"
            ok={vendors.vendorKeyConfigured}
            detail={
              vendors.vendorKeyConfigured
                ? "Set: vendor address lookup and image delete use it"
                : "Not set — vendor address lookup and image delete unavailable"
            }
          />
          {/* Optional: an unset key is not a setup gap. */}
          <AdminEnvRow
            label="Users API key"
            ok
            statusLabel={projects.usersKeyConfigured ? undefined : "Optional"}
            detail={
              projects.usersKeyConfigured
                ? "Set: used for the project address fallback"
                : "Not set — used only for the project address fallback"
            }
          />
        </ul>
        <TechnicalDetails
          items={[
            ["Sign-in switch override (on or off)", "IDENTITI_WHATSAPP_SIGNIN"],
            ["Switch Tatva Vision off", "TATVA_VISION_OTP_ENABLED=false"],
            ["Hold on the development stack", "TATVA_STACK=dev"],
            ["Why this stack", vision.stackReason],
            ["Custom Users API host", "TATVA_USERS_API_BASE_URL"],
            ["Send OTP", vision.sendPath],
            ["Verify OTP", vision.verifyPath],
            ["Refresh", vision.refreshPath],
            ["Me", vision.mePath],
            ["Service token (sent as Bearer)", "TATVA_SERVICE_TOKEN"],
            ["Vendor directory check", tatvaVendorListPath(1, 1)],
            ["Vendor-service key (sent as x-api-key)", "TATVA_VENDOR_API_KEY"],
            ["Users API key", "TATVA_PM_USERS_API_KEY"],
          ]}
        />
      </Card>
      <Card id="vantage-forums" className="mt-4 scroll-mt-24 p-5">
        <p className="text-sm font-semibold">Vantage Forums</p>
        <p className="mt-1 text-sm text-muted-foreground">IDENTITI maps brands to Vantage.</p>
        <ul className="mt-4 divide-y divide-border">
          <AdminEnvRow label="Forums origin" ok={Boolean(forum.vantageOrigin)} detail={forum.vantageOrigin} />
          <AdminEnvRow label="Return origin" ok={Boolean(forum.appOrigin)} detail={forum.appOrigin} />
          <AdminEnvRow label="Signing key" ok={Boolean(forum.signingKey)} />
          <AdminEnvRow label="Webhook write token" ok={Boolean(forum.writeToken)} />
          {/* As on Forums: the read API waits for Vantage partner hubs, so an empty hub address needs nothing yet.
              Only a hub address without its read token needs setup. */}
          {forum.apiBaseUrl ? (
            <AdminEnvRow
              label="Read API"
              ok={forum.readToken}
              detail={forum.readToken ? "Hub address and read token set" : "Read token not set"}
            />
          ) : (
            <AdminEnvRow label="Read API" ok statusLabel="Not needed yet" detail="Leave empty until partner hubs ship" />
          )}
          <AdminEnvRow
            label="Webhook URL"
            ok={Boolean(forum.appOrigin)}
            detail={`${forum.appOrigin}${forum.webhookPath}`}
          />
        </ul>
        {/* Public Discuss needs the signing key alone (discussHandoffConfigured), as the Forums page says. */}
        {forum.signingKey ? null : (
          <p className="mt-3 text-sm text-amber-800">
            Public Discuss stays off until the signing key is set. The write token and read API add the discussion
            webhook and thread lookups.
          </p>
        )}
        <p className="mt-3 text-sm">
          <Link href="/admin/forums" className="font-medium text-ops-link hover:underline">
            Manage brand → thread mappings →
          </Link>
        </p>
        <TechnicalDetails
          items={[
            ["Signing key", "IDENTITI_FORUM_PRIVATE_KEY"],
            ["Webhook write token", "VANTAGE_FORUM_WRITE_TOKEN"],
            ["Read API hub address", "VANTAGE_API_BASE_URL"],
            ["Read API token", "VANTAGE_FORUM_READ_TOKEN"],
          ]}
        />
      </Card>
      <Card id="grant-operator" className="mt-4 scroll-mt-24 border-brand/15 p-5">
        <p className="text-sm font-semibold">Grant an operator</p>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          Type their @handle (no secrets). They see Operations in the account menu after a refresh.
          Every grant is audited.
        </p>
        <AdminGrantForm />
      </Card>
      <h2 id="operators" className="mb-3 mt-8 scroll-mt-24 text-lg font-semibold">
        Operators
      </h2>
      <AdminTable caption="Operators" headers={["Person", "Granted by", "Since", "Actions"]}>
        {operators.map((row) => (
          <tr key={row.profile_id}>
            <td className="px-3 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {row.person ? (
                  <Link href={`/admin/people/${row.profile_id}`} className="font-medium hover:text-primary">
                    {row.person.full_name}
                  </Link>
                ) : (
                  row.profile_id
                )}
                <DemoBadge id={row.profile_id} />
              </div>
              <p className="text-xs text-muted-foreground">@{row.person?.handle}</p>
            </td>
            <td className="px-3 py-3 text-muted-foreground">{row.grantor?.full_name ?? "—"}</td>
            <td className="px-3 py-3 text-muted-foreground">{adminDate(row.created_at)}</td>
            <td className="px-3 py-3">
              <AdminActionButton
                label="Revoke"
                variant="destructive"
                confirm={`Revoke operations access for ${row.person?.full_name ?? "this person"}?`}
                confirmBody="They are removed from the operator list. A profile ID pinned on this deployment is admitted again on its next visit, so remove it from the deployment's admin list too."
                successMessage="Operator access revoked"
                action={adminRevokeOperator.bind(null, row.profile_id)}
              />
            </td>
          </tr>
        ))}
      </AdminTable>
      <Card id="api-credentials" className="mt-8 scroll-mt-24 p-5">
        <p className="text-sm font-semibold">Vantage API credentials</p>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          Only a hash is stored. The plaintext token is shown once. Use it as the Bearer token on the discussion-created webhook.
        </p>
        <AdminMintCredentialForm />
      </Card>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Minted credentials</h2>
      {credentials === null ? (
        <p className="text-sm text-rose-700" role="alert">
          The minted credentials could not be loaded, so none are listed here. Reload the page to try again.
        </p>
      ) : credentials.length === 0 ? (
        <EmptyState
          title="No API credentials listed"
          body="Mint one above when Vantage needs to call the discussion webhook."
        />
      ) : (
        <AdminTable caption="Minted Vantage API credentials" headers={["Name", "Scopes", "Last used", "Actions"]}>
          {credentials.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-3">
                {row.name}
                {row.revoked_at ? <p className="text-xs text-muted-foreground">Revoked {adminDate(row.revoked_at)}</p> : null}
              </td>
              <td className="px-3 py-3 text-muted-foreground">{(row.scopes ?? []).join(", ")}</td>
              <td className="px-3 py-3 text-muted-foreground">{row.last_used_at ? adminDate(row.last_used_at) : "—"}</td>
              <td className="px-3 py-3">
                {row.revoked_at ? null : (
                  <AdminActionButton
                    label="Revoke"
                    variant="destructive"
                    confirm={`Revoke the credential "${row.name}"?`}
                    confirmBody="Requests signed with this token are refused from now on. This cannot be undone; mint a new credential instead."
                    successMessage="Credential revoked"
                    action={adminRevokeCredential.bind(null, row.id)}
                  />
                )}
              </td>
            </tr>
          ))}
        </AdminTable>
      )}
    </div>
  );
}
