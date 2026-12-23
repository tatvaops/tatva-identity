import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeader, AdminSectionNav, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import {
  AdminAiSourceForm,
  AdminContributorForm,
  AdminOperatorNoteForm,
  AdminOrganisationCheckControl,
  AdminOrgCredentialState,
  AdminOrganisationMediaForm,
  AdminPassportKindForm,
  AdminPerformanceForm,
  AdminProductForm,
  AdminProductUseForm,
  AdminProjectMediaForm,
  AdminStrengthForm,
  AdminVideoForm,
} from "@/features/admin/admin-forms";
import { AdminCreateOrgCredentialForm } from "@/features/admin/admin-create-forms";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DemoBadge } from "@/components/identity/demo-badge";
import { adminOrganisationPublicHref } from "@/features/admin/admin-list";
import { BUSINESS_CREDENTIAL_CATEGORIES, organisationTypeLabel, standardCategoryId } from "@/lib/domain/org-config";
import {
  adminHideOrganisation,
  adminRemoveOperatorNote,
  adminRemoveProjectContributor,
  adminSetProjectVerified,
} from "@/lib/admin/actions";
import { getAdminOrganisation } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { humanizeKey } from "@/lib/domain/humanize";

export const metadata: Metadata = { title: "Organisation" };

/**
 * A credential category in words. A category that names a standard check reads as that check's
 * label, the one the public verification ledger files it under ("pan" → "PAN", "trade_license" →
 * "Trade licence"). Any other stored key reads as words ("licence" → "Licence"). The field is free
 * text, so a category typed with capitals ("Fire NOC") stays as it was typed.
 */
function credentialCategoryText(category: string | null | undefined): string {
  if (!category) return "";
  const standardId = standardCategoryId(category);
  const standard = standardId ? BUSINESS_CREDENTIAL_CATEGORIES.find((entry) => entry.id === standardId) : undefined;
  if (standard) return standard.label;
  return category === category.toLowerCase() ? humanizeKey(category) : category;
}

export default async function AdminOrganisationPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperatorPage("/admin/organisations");
  const { id } = await params;
  const data = await getAdminOrganisation(id);
  if (!data) notFound();
  const { organisation, credentials, projects, ai, review, products, performance, strengths, videos, people, checks, reviewStats, contributors } =
    data;
  return (
    <div>
      <AdminHeader
        title={organisation.name}
        body={`${organisation.tagline || organisation.about || "Business passport"} · /${organisation.slug}`}
        badge={<DemoBadge id={organisation.id} />}
        back={{ href: "/admin/organisations", label: "Organisations" }}
      />
      <div className="mb-4 flex flex-wrap gap-3 text-sm">
        <Link href={adminOrganisationPublicHref(organisation.passport_kind, organisation.slug)} className="text-primary hover:underline">
          Open public company
        </Link>
        <span className="text-muted-foreground">
          {organisation.organisation_type ? organisationTypeLabel(organisation.organisation_type) : "Organisation"} ·{" "}
          {organisation.city} · {organisation.industry}
        </span>
        <span className="text-muted-foreground">Created {adminDate(organisation.created_at)}</span>
      </div>
      <AdminSectionNav
        items={[
          { href: "#discovery", label: "Discovery" },
          { href: "#verification", label: "Verification" },
          { href: "#credentials", label: "Credentials" },
          { href: "#projects", label: "Projects" },
          { href: "#products", label: "Products" },
          { href: "#media", label: "Media" },
          { href: "#operator-note", label: "Operator note" },
        ]}
      />
      <Card id="discovery" className="scroll-mt-24 p-5">
        <p className="text-sm font-semibold">Discovery</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Workplace phone and email stay on the organisation record for members. They are not shown here.
        </p>
        <div className="mt-3">
          <AdminActionButton
            label={organisation.admin_hidden ? "Unhide organisation" : "Hide from discovery"}
            action={adminHideOrganisation.bind(null, organisation.id, !organisation.admin_hidden)}
            confirm={
              organisation.admin_hidden
                ? `Return ${organisation.name} to public discovery?`
                : `Hide ${organisation.name} from public discovery?`
            }
            confirmBody={
              organisation.admin_hidden
                ? "The organisation page becomes discoverable again."
                : "The organisation page leaves public directories and search. Nothing is deleted."
            }
            successMessage={organisation.admin_hidden ? "Organisation visible again" : "Organisation hidden"}
          />
        </div>
        {organisation.admin_hidden ? <Badge variant="warning" className="mt-3">Hidden</Badge> : null}
        <div className="mt-4 border-t border-border pt-4">
          <AdminPassportKindForm organisationId={organisation.id} current={organisation.passport_kind} />
        </div>
      </Card>
      <Card id="verification" className="mt-4 scroll-mt-24 p-5">
        <p className="text-sm font-semibold">Business verification</p>
        <p className="mt-1 text-sm text-muted-foreground">
          GST and KYC checks set the public &quot;GST verified&quot; and &quot;KYC verified&quot; marks. Each change needs an evidence note and is kept in
          an operator-only history. A GSTIN, if recorded, never appears on a public page.
        </p>
        <div className="mt-3 flex flex-wrap items-start gap-4">
          {(["gst", "kyc"] as const).map((check) => {
            const current = check === "gst" ? Boolean(organisation.gst_verified) : Boolean(organisation.kyc_verified);
            return (
              <div key={check} className="space-y-1">
                <p className="text-sm">
                  {check.toUpperCase()}:{" "}
                  {current ? <Badge variant="verified">Verified</Badge> : <Badge variant="outline">Not verified</Badge>}
                </p>
                <AdminOrganisationCheckControl organisationId={organisation.id} organisationName={organisation.name} check={check} current={current} />
              </div>
            );
          })}
        </div>
        {!checks.available ? (
          <p className="mt-3 text-sm text-amber-800" role="status">
            The verification history could not be loaded. Apply the pending database migrations before recording checks.
          </p>
        ) : checks.history.length > 0 ? (
          <ul className="mt-4 divide-y divide-border text-sm">
            {checks.history.map((row) => (
              <li key={row.id} className="py-2">
                <p className="font-medium">
                  {row.check.toUpperCase()} {row.verified ? "recorded" : "revoked"} · {adminDate(row.recordedAt)}
                  {row.recordedBy ? ` · ${row.recordedBy}` : ""}
                  {row.gstinRecorded ? " · GSTIN recorded" : ""}
                </p>
                <p className="text-muted-foreground">{row.evidenceNote}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No checks recorded from the console yet.</p>
        )}
        <div className="mt-4 border-t border-border pt-4 text-sm">
          <p className="font-semibold">Rating shown publicly</p>
          <p className="mt-1 text-muted-foreground">
            {reviewStats.count > 0
              ? `${reviewStats.average?.toFixed(1)} from ${reviewStats.count} verified ${reviewStats.count === 1 ? "review" : "reviews"}, worked out from the reviews people left.`
              : "No verified reviews yet, so no rating is shown."}{" "}
            Ratings are never typed in.
          </p>
        </div>
      </Card>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card id="credentials" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Credentials</p>
          {credentials.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">None listed.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {credentials.map((cred) => (
                <li key={cred.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium">{cred.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {credentialCategoryText(cred.category)}
                      {cred.expiry_label ? ` · ${cred.expiry_label}` : ""}
                    </p>
                  </div>
                  <AdminOrgCredentialState id={cred.id} current={cred.verification_state} />
                </li>
              ))}
            </ul>
          )}
          <AdminCreateOrgCredentialForm organisationId={organisation.id} />
        </Card>
        <Card id="projects" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Linked projects</p>
          {projects.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No opted-in projects linked as client or main contractor.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {projects.map((project) => (
                <li key={project.id} className="flex items-center justify-between gap-3">
                  <div>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/projects/${project.slug}`} className="text-sm font-medium hover:text-primary">
                        {project.name}
                      </Link>
                      <DemoBadge id={project.id} />
                    </span>
                    <p className="text-xs text-muted-foreground">
                      {project.city} · {project.status}
                      {project.verified ? " · verified" : ""}
                    </p>
                  </div>
                  <AdminActionButton
                    label={project.verified ? "Clear verified" : "Mark verified"}
                    action={adminSetProjectVerified.bind(null, project.id, !project.verified)}
                    confirm={project.verified ? `Clear the verified mark on ${project.name}?` : `Mark ${project.name} verified?`}
                    evidenceLabel="Evidence note"
                    confirmBody="This changes the public Verified badge on the project page immediately."
                    successMessage={project.verified ? "Project verified mark cleared" : "Project marked verified"}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {/* Newspaper columns: three cards of different heights pack without a blank half. */}
      <div className="mt-4 gap-4 lg:columns-2 [&>*:not(:last-child)]:mb-4 [&>*]:break-inside-avoid">
        <Card className="p-5">
          <p className="text-sm font-semibold">Performance</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            Shown on the service brand page labelled &quot;Recorded by the Tatva team, not independently verified&quot;. These figures are never
            counted as trust evidence, and there is no typed quality rating: the brand&apos;s rating comes only from verified reviews.
            {performance?.verification_state ? ` Current label: ${String(performance.verification_state).replaceAll("_", " ")}.` : ""}
          </p>
          <AdminPerformanceForm
            organisationId={organisation.id}
            onTimePct={performance?.on_time_pct}
            completedProjects={performance?.completed_projects}
            ongoingProjects={performance?.ongoing_projects}
          />
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Showreel</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            A walkthrough video for the brand page.
            {videos.length > 0 ? ` ${videos.length} video${videos.length === 1 ? "" : "s"} listed.` : ""}
          </p>
          <AdminVideoForm organisationId={organisation.id} />
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Strengths</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {strengths.length > 0
              ? `Listed: ${strengths.map((row) => `${row.title}${row.operator_entered ? " (operator-entered)" : ""}`).join(" · ")}`
              : "None listed yet."}
          </p>
          <AdminStrengthForm organisationId={organisation.id} />
        </Card>
      </div>
      <Card className="mt-4 p-5">
        <p className="text-sm font-semibold">People on delivered work</p>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          Names someone on a project this brand already appears on. They are notified and appear on the project, the brand page and their passport
          only after they accept.
        </p>
        {contributors.length > 0 ? (
          <ul className="mb-4 divide-y divide-border text-sm">
            {contributors.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  {row.person ? (
                    <Link href={`/admin/people/${row.profileId}`} className="font-medium hover:text-primary">
                      {row.person.full_name}
                    </Link>
                  ) : (
                    "Unknown person"
                  )}
                  <span className="text-muted-foreground">
                    {" "}
                    · {row.roleTitle ?? "Contributor"} · {row.project?.name ?? "Project"}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {row.optedIn ? <Badge variant="success">Accepted</Badge> : <Badge variant="warning">Waiting for the person to accept</Badge>}
                  <AdminActionButton
                    label="Remove"
                    variant="destructive"
                    action={adminRemoveProjectContributor.bind(null, row.id)}
                    confirm={`Remove ${row.person?.full_name ?? "this person"} from ${row.project?.name ?? "this project"}?`}
                    confirmBody={
                      row.optedIn
                        ? "They leave the project page, the brand page and their passport's project list. This is audited."
                        : "The pending naming is withdrawn. This is audited."
                    }
                    successMessage="Removed from the project"
                  />
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <AdminContributorForm projects={projects} people={people} />
      </Card>
      <Card id="media" className="mt-4 scroll-mt-24 p-5">
        <p className="text-sm font-semibold">Brand media</p>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          Public cover and logo. Empty URLs hide the photo instead of leaving a blank box.
        </p>
        <AdminOrganisationMediaForm
          organisationId={organisation.id}
          coverPath={organisation.cover_path}
          logoPath={organisation.logo_path}
          website={organisation.website}
          categoryLabel={organisation.category_label}
          servingRegions={organisation.serving_regions}
        />
      </Card>
      <div id="products" className="mt-4 grid scroll-mt-24 items-start gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm font-semibold">Products</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Each product gets its own public page under this brand.</p>
          <div className="space-y-6 [&>form+form]:border-t [&>form+form]:border-border [&>form+form]:pt-6">
            {products.map((product) => (
              <AdminProductForm key={product.id} organisationId={organisation.id} product={product} />
            ))}
            <AdminProductForm organisationId={organisation.id} />
          </div>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Application proof</p>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">Link a product to a project this brand already appears on.</p>
          <AdminProductUseForm products={products} projects={projects} />
        </Card>
      </div>
      {projects.length > 0 ? (
        <Card className="mt-4 p-5">
          <p className="text-sm font-semibold">Project media</p>
          <div className="mt-4 grid items-start gap-6 lg:grid-cols-2">
            {projects.map((project) => (
              <div key={project.id} className="rounded-xl border border-border p-4">
                <p className="mb-3 text-sm font-medium">{project.name}</p>
                <AdminProjectMediaForm
                  projectId={project.id}
                  coverImageUrl={project.cover_image_url}
                  youtubeUrl={project.youtube_url}
                  qcNotes={project.qc_notes}
                  testimonial={project.testimonial}
                  valueLabel={project.value_label}
                />
              </div>
            ))}
          </div>
        </Card>
      ) : null}
      <Card className="mt-4 p-5">
        <p className="text-sm font-semibold">AI review pulse</p>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          The public AI pulse appears only when a model-generated summary links at least the minimum number of real source records. The console
          cannot write one; below the threshold nothing is shown.
        </p>
        <AdminAiSourceForm
          organisationId={organisation.id}
          source={ai?.ai_review_source ?? "vantage_forum"}
          enabled={ai?.ai_review_enabled ?? true}
        />
        {review?.origin === "model" ? (
          <p className="mt-3 text-sm text-muted-foreground">
            A model-generated summary is stored, linking {review.linkedSources} source{review.linkedSources === 1 ? "" : "s"}
            {ai?.minimum_source_count != null ? ` (minimum ${ai.minimum_source_count})` : ""}.
          </p>
        ) : null}
        <div id="operator-note" className="mt-6 scroll-mt-24 border-t border-border pt-4">
          <p className="text-sm font-semibold">Operator note</p>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">
            Shown on the brand page as &quot;A note from the Tatva team&quot;, never as AI and never with a source count.
          </p>
          {review?.origin === "model" ? (
            <p className="text-sm text-muted-foreground">A model-generated summary is live, so an operator note cannot be added.</p>
          ) : (
            <>
              <AdminOperatorNoteForm organisationId={organisation.id} summary={review?.summary} />
              {review ? (
                <div className="mt-3">
                  <AdminActionButton
                    label="Remove operator note"
                    variant="destructive"
                    action={adminRemoveOperatorNote.bind(null, organisation.id)}
                    confirm={`Remove the operator note from ${organisation.name}?`}
                    confirmBody="The note leaves the public brand page immediately. This is audited."
                    successMessage="Operator note removed"
                  />
                </div>
              ) : null}
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
