import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader, AdminSectionNav, AdminTable, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import { AdminGrantForm, AdminMintCredentialForm } from "@/features/admin/admin-forms";
import { adminRevokeCredential, adminRevokeOperator, adminSetSeedEnabled } from "@/lib/admin/actions";
import { listAdminCredentials, listAdminOperators, loadAdminStats } from "@/lib/admin/data";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/identity/demo-badge";
import {
  bootstrapAdminHandles,
  bootstrapAdminUserIds,
  isPlatformAdminOpenIgnored,
  isPlatformAdminOpenToSignedIn,
} from "@/lib/admin/bootstrap";
import { forumEnvStatus } from "@/lib/domain/forum-env";
import { visionEnvStatus } from "@/lib/auth/tatva-vision";
import { whatsappSignInEnabled, whatsappSwitchOverride } from "@/lib/auth/whatsapp-switch";
import { tatvaProjectsEnvStatus } from "@/lib/tatva-ops/projects";
import { tatvaVendorsEnvStatus } from "@/lib/tatva-ops/vendors";
import { AdminEnvRow } from "@/features/admin/admin-ops";
import { requireOperatorPage } from "@/lib/admin/access";

export const metadata: Metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  await requireOperatorPage("/admin/settings");
  const [stats, operators, credentials, whatsappSwitchOn] = await Promise.all([
    loadAdminStats(),
    listAdminOperators(),
    listAdminCredentials(),
    // The same check sign-in itself makes: IDENTITI_WHATSAPP_SIGNIN when set, else the switch on /admin/features.
    whatsappSignInEnabled(),
  ]);
  const bootstrapHandles = bootstrapAdminHandles();
  const bootstrapIds = bootstrapAdminUserIds();
  const forum = forumEnvStatus();
  const vision = visionEnvStatus();
  const vendors = tatvaVendorsEnvStatus();
  const projects = tatvaProjectsEnvStatus();
  // Codes go out only when both hold (chooseSignInChannel). Tatva Vision being configured is not enough
  // on its own: the sign-in switch is on by default, but an operator can pause it, and then mobile sign-in is paused.
  const whatsappSending = whatsappSwitchOn && vision.enabled;
  const whatsappDetail =
    whatsappSwitchOverride() ??
    (whatsappSwitchOn
      ? "On at Features (on by default): members get their sign-in code on WhatsApp."
      : "Paused at Features: no WhatsApp codes are sent, so members cannot sign in with their mobile number.");
  return (
    <div>
      <AdminHeader
        title="Settings"
        body="Demonstration data, operator access, TatvaOps WhatsApp sign-in and Vantage Forums. Status comes from this deployment's environment and the switches on Features, never invented. Every write here is audited."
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
          Quote, payroll, Aadhaar capture, or invent live Vantage threads when keys are missing.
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
                <AdminActionButton
                  label={stats.seedEnabled ? "Hide demonstration data" : "Show demonstration data"}
                  variant={stats.seedEnabled ? "destructive" : "outline"}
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
            Only people in the operator list below (or a profile ID in PLATFORM_ADMIN_USER_IDS on first visit). Handles
            in PLATFORM_ADMIN_HANDLES work only until someone has been granted — handles can change owner.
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
            <AdminEnvRow label="Bootstrap profile IDs" ok={bootstrapIds.length > 0} detail={`${bootstrapIds.length} listed`} />
            <AdminEnvRow
              label="Bootstrap handles"
              ok={bootstrapHandles.length > 0 && operators.length === 0}
              detail={
                bootstrapHandles.length > 0 && operators.length > 0
                  ? `${bootstrapHandles.length} listed (inactive — an operator exists)`
                  : `${bootstrapHandles.length} listed`
              }
            />
          </ul>
          {isPlatformAdminOpenIgnored() ? (
            <p className="mt-3 text-sm text-amber-800">
              PLATFORM_ADMIN_OPEN is set on this deployment. Production builds ignore it, so it has no effect here.
              Remove it from the environment to avoid confusion.
            </p>
          ) : null}
        </Card>
      </div>
      <Card id="whatsapp-otp" className="mt-4 scroll-mt-24 p-5">
        <p className="text-sm font-semibold">WhatsApp sign-in (TatvaOps)</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Sign-in codes go out on WhatsApp only while the WhatsApp sign-in codes switch is on and Tatva Vision is
          configured. Host follows the Drawn2 stack rule (opsapi only on production Supabase when TATVA_STACK is not{" "}
          <code className="text-xs">dev</code>). Paths are the Users API — never retired{" "}
          <code className="text-xs">/vision/*</code>. Tokens stay on the stack that minted them.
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
            detail={vision.enabled ? "TATVA_VISION_OTP_ENABLED is on (default)" : "Disabled via TATVA_VISION_OTP_ENABLED=false"}
          />
          <AdminEnvRow
            label="TatvaOps stack"
            ok={vision.stack === "prod" || vision.readyForProd === false}
            detail={`${vision.stack} · ${vision.stackReason}`}
          />
          <AdminEnvRow label="Users API host" ok={Boolean(vision.baseUrl)} detail={vision.baseUrl} />
          <AdminEnvRow
            label="TATVA_USERS_API_BASE_URL"
            ok={!vision.customBaseIgnored}
            detail={
              vision.customBaseIgnored
                ? "Set but ignored for host selection (stack wins)"
                : "Unset (host from stack)"
            }
          />
          <AdminEnvRow label="Send OTP" ok detail={vision.sendPath} />
          <AdminEnvRow label="Verify OTP" ok detail={vision.verifyPath} />
          <AdminEnvRow label="Refresh" ok detail={vision.refreshPath} />
          <AdminEnvRow label="Me" ok detail={vision.mePath} />
          <AdminEnvRow
            label="Service token"
            ok={vendors.serviceTokenConfigured}
            detail={
              vendors.serviceTokenConfigured
                ? "TATVA_SERVICE_TOKEN set (vendor list, vendor detail, service catalog; as Bearer)"
                : "Not set — vendor detail stays closed; list/catalog still try this stack"
            }
          />
          <AdminEnvRow
            label="Vendor-service key"
            ok={vendors.vendorKeyConfigured}
            detail={
              vendors.vendorKeyConfigured
                ? "TATVA_VENDOR_API_KEY set (vendor address and image delete; as x-api-key)"
                : "Not set — vendor address lookup and image delete unavailable"
            }
          />
          <AdminEnvRow
            label="Users API key"
            ok={projects.usersKeyConfigured}
            detail={projects.usersKeyConfigured ? "TATVA_PM_USERS_API_KEY set" : "Optional — project address fallback"}
          />
        </ul>
      </Card>
      <Card id="vantage-forums" className="mt-4 scroll-mt-24 p-5">
        <p className="text-sm font-semibold">Vantage Forums</p>
        <p className="mt-1 text-sm text-muted-foreground">
          IDENTITI maps brands to Vantage. Secrets stay in server env. This card never prints key values and never
          pretends Discuss is live when keys are missing.
        </p>
        <ul className="mt-4 divide-y divide-border">
          <AdminEnvRow label="Forums origin" ok={Boolean(forum.vantageOrigin)} detail={forum.vantageOrigin} />
          <AdminEnvRow label="Return origin" ok={Boolean(forum.appOrigin)} detail={forum.appOrigin} />
          <AdminEnvRow label="Signing key (IDENTITI_FORUM_PRIVATE_KEY)" ok={Boolean(forum.signingKey)} />
          <AdminEnvRow label="Webhook write token (VANTAGE_FORUM_WRITE_TOKEN)" ok={Boolean(forum.writeToken)} />
          <AdminEnvRow
            label="Read API"
            ok={Boolean(forum.apiBaseUrl && forum.readToken)}
            detail={
              forum.apiBaseUrl && forum.readToken
                ? "Connected"
                : !forum.apiBaseUrl
                  ? "VANTAGE_API_BASE_URL unset"
                  : "VANTAGE_FORUM_READ_TOKEN unset"
            }
          />
          <AdminEnvRow
            label="Webhook URL"
            ok={Boolean(forum.appOrigin)}
            detail={`${forum.appOrigin}${forum.webhookPath}`}
          />
        </ul>
        {!forum.signingKey || !forum.writeToken || !forum.apiBaseUrl || !forum.readToken ? (
          <p className="mt-3 text-sm text-amber-800">
            Public Discuss stays disabled until signing key, write token, API base and read token are all set on this
            deployment. IDENTITI never invents a live thread or a fake “connected” state.
          </p>
        ) : null}
        <p className="mt-3 text-sm">
          <Link href="/admin/forums" className="font-medium text-ops-link hover:underline">
            Manage brand → thread mappings →
          </Link>
        </p>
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
                confirmBody="They are removed from the operator list. A profile ID pinned in PLATFORM_ADMIN_USER_IDS is admitted again on its next visit, so remove it there too."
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
    </div>
  );
}
