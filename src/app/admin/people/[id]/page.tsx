import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminHeader, AdminSectionNav, adminDate } from "@/features/admin/admin-chrome";
import { AdminActionButton } from "@/features/admin/admin-action";
import { AdminCreateCertificationForm, AdminCreateExperienceForm, AdminEditPersonForm } from "@/features/admin/admin-create-forms";
import { AdminCertificationState, AdminPortfolioForm, AdminProfileMediaForm, AdminReviewForm, AdminSkillFactForm, AdminSupervisorReviewForm } from "@/features/admin/admin-forms";
import { occupationLabel } from "@/lib/domain/classification";
import { applicationStatusLabel } from "@/lib/domain/application-lifecycle";
import { humanizeKey } from "@/lib/domain/humanize";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { verificationApproval, verificationKindLabel } from "@/features/admin/admin-trust";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DemoBadge } from "@/components/identity/demo-badge";
import { adminHideProfile, adminRemoveWorkConfirmation, adminSetProfileVerification } from "@/lib/admin/actions";
import { getAdminPerson, type AdminWorkConfirmation, type AdminWorkConfirmations } from "@/lib/admin/data";
import { requireOperatorPage } from "@/lib/admin/access";
import { isRelationship, RELATIONSHIP_LINE } from "@/lib/domain/work-confirmation";

export const metadata: Metadata = { title: "Person" };

function workConfirmationParty(row: AdminWorkConfirmation): string {
  if (row.direction === "given") return `For ${row.other?.name ?? "a member"}`;
  if (row.status === "pending") return `Sent to ${row.sentToLabel ?? "no label"} · link ends ${adminDate(row.expiresAt)}`;
  if (!row.other) return "Not answered";
  return `${row.status === "declined" ? "Declined" : "Answered"} by ${row.other.name}`;
}

function WorkConfirmationRow({ row }: Readonly<{ row: AdminWorkConfirmation }>) {
  const relationship = row.relationship && isRelationship(row.relationship) ? RELATIONSHIP_LINE[row.relationship] : null;
  const answer = [relationship, row.role].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">
          {row.direction === "received" ? "Asked by this person" : "Given by this person"} · {row.itemKind === "experience" ? "Role" : "Work photo"} ·{" "}
          {humanizeKey(row.status)}
          {row.status === "confirmed" && !row.shown ? " · hidden by the member" : ""}
        </p>
        <p className="mt-0.5 text-sm font-medium break-words">{row.itemLabel}</p>
        <p className="text-xs text-muted-foreground">
          {row.other ? (
            <Link href={`/admin/people/${row.other.id}`} className="text-primary hover:underline">
              {workConfirmationParty(row)}
            </Link>
          ) : (
            workConfirmationParty(row)
          )}
          {row.answeredAt ? ` · ${adminDate(row.answeredAt)}` : ` · asked ${adminDate(row.createdAt)}`}
        </p>
        {answer ? <p className="text-xs text-muted-foreground">{answer}</p> : null}
        {row.note ? <p className="mt-1 text-sm break-words text-muted-foreground">&ldquo;{row.note}&rdquo;</p> : null}
      </div>
      <AdminActionButton
        label="Remove"
        variant="destructive"
        action={adminRemoveWorkConfirmation.bind(null, row.id)}
        confirm="Remove this work confirmation?"
        confirmBody="It leaves both people's pages at once and cannot be undone. Neither person is told."
        evidenceLabel="Why it is removed"
        successMessage="Confirmation removed"
      />
    </li>
  );
}

/** Shown only while work confirmations by link are live; otherwise the page is as before. */
function WorkConfirmationsCard({ data }: Readonly<{ data: AdminWorkConfirmations }>) {
  if (data.state === "off") return null;
  let body: ReactNode;
  if (data.state === "unavailable") {
    body = <p className="mt-3 text-sm text-muted-foreground">Could not load confirmations. Refresh to try again.</p>;
  } else if (data.rows.length === 0) {
    body = <p className="mt-3 text-sm text-muted-foreground">This person has not asked for or given a confirmation.</p>;
  } else {
    body = (
      <ul className="mt-3 divide-y divide-border border-t border-border">
        {data.rows.map((row) => (
          <WorkConfirmationRow key={row.id} row={row} />
        ))}
      </ul>
    );
  }
  return (
    <Card id="confirmations" className="scroll-mt-24 p-5">
      <p className="text-sm font-semibold">Work confirmations by link</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Asked for or given by this person. Each one is the confirming person&apos;s own statement, not an operator check, and it changes no label.
      </p>
      {body}
    </Card>
  );
}

export default async function AdminPersonPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOperatorPage("/admin/people");
  const { id } = await params;
  const data = await getAdminPerson(id);
  if (!data) notFound();
  const { profile, requests, certifications, projects, jobApplications, gigApplications, posts, workConfirmations } = data;
  return (
    <div>
      <AdminHeader
        title={profile.full_name}
        body={`@${profile.handle} · operator record. Public profile never includes documents, rates or Aadhaar.`}
        badge={<DemoBadge id={profile.id} />}
        back={{ href: "/admin/people", label: "People" }}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href={personPublicHref(profile.handle, profile.occupation_mode ?? "white_collar")} className="text-sm text-primary hover:underline">
          Open public profile
        </Link>
        <Link href={`/passport/${profile.handle}`} className="text-sm text-primary hover:underline">
          Public passport
        </Link>
      </div>
      <AdminSectionNav
        items={[
          { href: "#identity", label: "Identity" },
          { href: "#verifications", label: "Verifications" },
          { href: "#portfolio", label: "Work photos" },
          { href: "#credentials", label: "Credentials" },
          ...(workConfirmations.state === "off" ? [] : [{ href: "#confirmations", label: "Confirmations" }]),
          { href: "#applications", label: "Applications" },
          { href: "#posts", label: "Posts" },
        ]}
      />
      {/* Newspaper columns: cards of any height pack without blank halves, and phones keep this order. */}
      <div className="gap-4 lg:columns-2 [&>*:not(:last-child)]:mb-4 [&>*]:break-inside-avoid">
        <Card id="identity" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Identity</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Edits write to the public passport immediately. Phone, Aadhaar and bank details stay off this form.</p>
          <AdminEditPersonForm profile={profile} />
          <p className="mt-4 text-sm text-muted-foreground">{profile.headline || profile.about || "No headline yet."}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {profile.city}
            {profile.state ? `, ${profile.state}` : ""} · {occupationLabel(profile.occupation_mode) ?? "—"} · joined{" "}
            {adminDate(profile.created_at)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <AdminActionButton
              label={profile.identity_verified ? "Clear identity" : "Verify identity"}
              action={adminSetProfileVerification.bind(null, profile.id, "identity", !profile.identity_verified)}
              confirm={profile.identity_verified ? `Clear the identity check for ${profile.full_name}?` : `Mark ${profile.full_name} identity verified?`}
              evidenceLabel="Evidence note"
              confirmBody="This changes the public Identity badge on their passport immediately."
              successMessage={profile.identity_verified ? "Identity check cleared" : "Identity marked verified"}
            />
            <AdminActionButton
              label={profile.employment_verified ? "Clear employment" : "Verify employment"}
              action={adminSetProfileVerification.bind(null, profile.id, "employment", !profile.employment_verified)}
              confirm={profile.employment_verified ? `Clear the employment check for ${profile.full_name}?` : `Mark ${profile.full_name} employment verified?`}
              evidenceLabel="Evidence note"
              confirmBody="This changes the public Employment badge on their passport immediately."
              successMessage={profile.employment_verified ? "Employment check cleared" : "Employment marked verified"}
            />
            <AdminActionButton
              label={profile.trade_verified ? "Clear trade" : "Verify trade"}
              action={adminSetProfileVerification.bind(null, profile.id, "trade", !profile.trade_verified)}
              confirm={profile.trade_verified ? `Clear the trade check for ${profile.full_name}?` : `Mark ${profile.full_name} trade verified?`}
              evidenceLabel="Evidence note"
              confirmBody="This changes the public Trade badge on their passport immediately."
              successMessage={profile.trade_verified ? "Trade check cleared" : "Trade marked verified"}
            />
            <AdminActionButton
              label={profile.admin_hidden ? "Unhide profile" : "Hide from discovery"}
              action={adminHideProfile.bind(null, profile.id, !profile.admin_hidden)}
              confirm={
                profile.admin_hidden
                  ? `Return ${profile.full_name} to public discovery?`
                  : `Hide ${profile.full_name} from public discovery?`
              }
              confirmBody={
                profile.admin_hidden
                  ? "Their public profile and passport become discoverable again."
                  : "Their public profile and passport leave directories and search. The owner can still see their own profile."
              }
              successMessage={profile.admin_hidden ? "Profile visible again" : "Profile hidden"}
            />
          </div>
          <div className="mt-3 flex gap-1">
            {profile.identity_verified ? <Badge variant="verify">Identity</Badge> : <Badge variant="outline">Identity off</Badge>}
            {profile.employment_verified ? <Badge variant="success">Employment</Badge> : <Badge variant="outline">Employment off</Badge>}
            {profile.trade_verified ? <Badge variant="primary">Trade</Badge> : <Badge variant="outline">Trade off</Badge>}
            {profile.admin_hidden ? <Badge variant="warning">Hidden</Badge> : null}
          </div>
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-3 text-sm font-semibold">Public photos</p>
            <AdminProfileMediaForm
              profileId={profile.id}
              avatarPath={profile.avatar_path}
              coverPath={profile.cover_path}
              website={profile.website}
            />
          </div>
        </Card>
        <Card id="verifications" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Verification requests</p>
          {requests.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No requests yet.</p>
          ) : (
            <ul className="mt-3 space-y-4">
              {requests.map((request) => (
                <li key={request.id} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium">
                    {verificationKindLabel(request.kind)} · {humanizeKey(request.status)}
                  </p>
                  <p className="text-xs text-muted-foreground">{adminDate(request.created_at)}</p>
                  {request.status === "pending" ? (
                    <div className="mt-2">
                      <AdminReviewForm
                        requestId={request.id}
                        approvable={verificationApproval(request).approvable}
                        approvalNote={verificationApproval(request).reason}
                      />
                    </div>
                  ) : request.reviewer_note ? (
                    <p className="mt-2 text-sm text-muted-foreground">{request.reviewer_note}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card id="portfolio" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Work photos</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Shown on the gig-worker page. Link a project when the photo is from named work.</p>
          <AdminPortfolioForm profileId={profile.id} projects={projects} />
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Supervisor review</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            What a named supervisor said. The gig-worker page labels it &quot;Recorded by the Tatva team, not independently verified&quot;
            and shows no score.
          </p>
          <AdminSupervisorReviewForm profileId={profile.id} />
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Skill fact</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">One skill, with the years and projects you checked.</p>
          <AdminSkillFactForm profileId={profile.id} />
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold">Experience</p>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">Public career rows. No payroll, rates or home address.</p>
          <AdminCreateExperienceForm profileId={profile.id} />
        </Card>
        <Card id="credentials" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Credentials on the wallet</p>
          <div className="mb-4 mt-4">
            <AdminCreateCertificationForm profileId={profile.id} />
          </div>
          {certifications.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No certifications listed.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border border-t border-border">
              {certifications.map((cert) => (
                <li key={cert.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium">{cert.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {/* The category in the words of the Category select above, never the stored key. */}
                      {[cert.issuer, humanizeKey(cert.category)].filter(Boolean).join(" · ")}
                      {cert.public_visible ? "" : " · not public"}
                    </p>
                  </div>
                  <AdminCertificationState id={cert.id} current={cert.verification_state} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <WorkConfirmationsCard data={workConfirmations} />
      </div>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card id="applications" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Applications</p>
          {jobApplications.length + gigApplications.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">This person has not applied to a job or gig yet.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {jobApplications.map((row) => (
                <li key={row.id}>
                  Job · {applicationStatusLabel(row.status)} · {adminDate(row.created_at)}
                </li>
              ))}
              {gigApplications.map((row) => (
                <li key={row.id}>
                  Gig · {applicationStatusLabel(row.status)} · {adminDate(row.created_at)}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card id="posts" className="scroll-mt-24 p-5">
          <p className="text-sm font-semibold">Posts</p>
          {posts.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No posts from this person yet.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {posts.map((post) => (
                <li key={post.id} className="line-clamp-3">
                  {post.hidden_at ? "(hidden) " : ""}
                  {post.body}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
