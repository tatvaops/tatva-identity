"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addOrganisationCredential,
  addOrganisationService,
  changeOrganisationMemberRole,
  createOrganisation,
  deleteOrganisationReview,
  inviteOrganisationMember,
  leaveOrganisation,
  nameProjectContributor,
  removeOrganisationCredential,
  removeOrganisationMember,
  removeOrganisationService,
  requestProjectOrganisationLink,
  respondToProjectOrganisationLink,
  updateOrganisation,
  writeOrganisationReview,
} from "@/lib/actions/organisation";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { organisationTypes } from "@/lib/domain/workspace-schemas";
import {
  invitableRoles,
  ORG_ROLES,
  orgRoleLabel,
  PROJECT_LINK_ROLES,
  projectLinkRoleLabel,
  removalRefusal,
  roleChangeRefusal,
  type OrgRole,
} from "@/lib/domain/org-permissions";
import type { ActionResult } from "@/lib/actions/shared";
import type { Organisation } from "@/lib/types/identity";

const selectClass =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";

/** Runs a server action, shows its error, and refreshes server data on success. */
function useActionRunner() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult>, onSuccess?: () => void) => {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSuccess?.();
      router.refresh();
    });
  };
  return { error, pending, run };
}

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="text-sm text-destructive" role="alert">
      {error}
    </p>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

export function OrganisationForm({ org }: { org?: Organisation }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mx-auto max-w-xl space-y-3 rounded-lg border border-border bg-white p-3.5 sm:space-y-3.5 sm:p-4">
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const input = {
            name: String(form.get("name") ?? ""),
            tagline: String(form.get("tagline") ?? ""),
            about: String(form.get("about") ?? ""),
            type: String(form.get("type") ?? "employer"),
            industry: String(form.get("industry") ?? ""),
            city: String(form.get("city") ?? ""),
            locality: String(form.get("locality") ?? ""),
            foundedYear: String(form.get("foundedYear") ?? ""),
            website: String(form.get("website") ?? ""),
            publicPhone: String(form.get("publicPhone") ?? ""),
            publicEmail: String(form.get("publicEmail") ?? ""),
            officeLocality: String(form.get("officeLocality") ?? ""),
            serviceAreas: String(form.get("serviceAreas") ?? ""),
            teamSizeLabel: String(form.get("teamSizeLabel") ?? ""),
            state: String(form.get("state") ?? ""),
            passportKind: String(form.get("passportKind") ?? "other"),
          };
          start(async () => {
            const result = org ? await updateOrganisation(org.slug, input) : await createOrganisation(input);
            if (!result.ok) setError(result.error);
          });
        }}
      >
        <Field label="Organisation name">
          <Input name="name" required defaultValue={org?.name} />
        </Field>
        <Field label="Tagline">
          <Input name="tagline" defaultValue={org?.tagline ?? ""} />
        </Field>
        <Field label="About">
          <Textarea name="about" rows={4} defaultValue={org?.about ?? ""} />
        </Field>
        <Field label="Type">
          <select name="type" defaultValue={org?.type ?? "employer"} className={selectClass}>
            {organisationTypes.map((type) => (
              <option key={type} value={type}>
                {organisationTypeLabel(type)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Public identity">
          <select name="passportKind" defaultValue={org?.passportKind ?? "other"} className={selectClass}>
            <option value="other">Company</option>
            <option value="service_brand">Service brand</option>
            <option value="product_brand">Product brand</option>
          </select>
        </Field>
        <Field label="Industry">
          <Input name="industry" defaultValue={org?.industry ?? ""} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="City">
            <Input name="city" defaultValue={org?.city ?? ""} />
          </Field>
          <Field label="Locality">
            <Input name="locality" defaultValue={org?.locality ?? ""} />
          </Field>
        </div>
        <Field label="Founded year">
          <Input name="foundedYear" inputMode="numeric" defaultValue={org?.foundedYear ? String(org.foundedYear) : ""} />
        </Field>
        <Field label="Website">
          <Input name="website" defaultValue={org?.website ?? ""} />
        </Field>
        <Field label="Public phone">
          <Input name="publicPhone" defaultValue={org?.publicPhone ?? ""} />
        </Field>
        <Field label="Public email">
          <Input name="publicEmail" type="email" defaultValue={org?.publicEmail ?? ""} />
        </Field>
        <Field label="Workplace locality (never home)">
          <Input name="officeLocality" defaultValue={org?.officeLocality ?? ""} />
        </Field>
        <Field label="Service areas">
          <Input name="serviceAreas" defaultValue={org?.serviceAreas.join(", ") ?? ""} placeholder="Comma separated" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Team size">
            <Input name="teamSizeLabel" defaultValue={org?.teamSizeLabel ?? ""} />
          </Field>
          <Field label="State">
            <Input name="state" defaultValue={org?.state ?? ""} />
          </Field>
        </div>
        {org ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <OrganisationLogoUpload slug={org.slug} />
            <OrganisationCoverUpload slug={org.slug} />
          </div>
        ) : null}
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {org ? "Save organisation" : "Create organisation"}
        </Button>
      </form>
    </div>
  );
}

export function OrganisationCatalogueForms({ organisationId }: { organisationId: string }) {
  const { error, pending, run } = useActionRunner();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-3 rounded-lg border border-border bg-white p-4">
        <p className="text-sm font-semibold">Add a service</p>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            run(
              () =>
                addOrganisationService({
                  organisationId,
                  name: String(form.get("name") ?? ""),
                  description: String(form.get("description") ?? ""),
                  locations: String(form.get("locations") ?? ""),
                  pricingModel: String(form.get("pricingModel") ?? ""),
                }),
              () => formElement.reset(),
            );
          }}
        >
          <Field label="Service name">
            <Input name="name" required />
          </Field>
          <Field label="Locations">
            <Input name="locations" placeholder="Comma separated" />
          </Field>
          <Field label="Pricing model">
            <Input name="pricingModel" />
          </Field>
          <Field label="What you provide">
            <Textarea name="description" rows={3} />
          </Field>
          <Button type="submit" disabled={pending} size="sm">
            Add service
          </Button>
        </form>
      </div>
      <div className="space-y-3 rounded-lg border border-border bg-white p-4">
        <p className="text-sm font-semibold">Add a credential</p>
        <p className="text-xs text-muted-foreground">Shown as not verified until the Tatva team checks it.</p>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            run(
              () =>
                addOrganisationCredential({
                  organisationId,
                  name: String(form.get("name") ?? ""),
                  category: String(form.get("category") ?? ""),
                }),
              () => formElement.reset(),
            );
          }}
        >
          <Field label="Credential name">
            <Input name="name" required />
          </Field>
          <Field label="Category">
            <Input name="category" placeholder="For example ISO 9001" required />
          </Field>
          <Button type="submit" disabled={pending} size="sm">
            Add credential
          </Button>
        </form>
      </div>
      <div className="md:col-span-2">
        <ErrorLine error={error} />
      </div>
    </div>
  );
}

function OrganisationImageUpload({
  slug,
  kind,
  label,
  hint,
}: {
  slug: string;
  kind: "org-logo" | "org-cover";
  label: string;
  hint: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Field label={label}>
      <Input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        disabled={pending}
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const data = new FormData();
          data.set("file", file);
          data.set("kind", kind);
          data.set("slug", slug);
          setSaved(false);
          start(async () => {
            const result = await uploadPublicMedia(data);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setError(null);
            setSaved(true);
          });
        }}
      />
      <p className="text-xs text-muted-foreground">{pending ? "Uploading…" : hint}</p>
      {saved ? <p className="text-xs font-medium text-success">Saved on the public page.</p> : null}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </Field>
  );
}

export function OrganisationLogoUpload({ slug }: { slug: string }) {
  return (
    <OrganisationImageUpload
      slug={slug}
      kind="org-logo"
      label="Logo"
      hint="JPEG, PNG, WebP or GIF under 5 MB. Shows on directories and the passport."
    />
  );
}

export function OrganisationCoverUpload({ slug }: { slug: string }) {
  return (
    <OrganisationImageUpload
      slug={slug}
      kind="org-cover"
      label="Cover photo"
      hint="Wide site or showroom photo. This is the banner on the public brand page."
    />
  );
}

export function OrganisationInviteForm({ organisationId, viewerRole = "admin" }: { organisationId: string; viewerRole?: OrgRole }) {
  const { error, pending, run } = useActionRunner();
  const roles = invitableRoles(viewerRole);
  if (roles.length === 0) return null;
  return (
    <div className="space-y-3 rounded-lg border border-border bg-white p-4">
      <p className="text-sm font-semibold">Invite a member</p>
      <p className="text-xs text-muted-foreground">
        Admins edit the organisation and manage members. Recruiters post and manage jobs and gigs only. Owners are made by promoting a member.
      </p>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const formElement = event.currentTarget;
          const form = new FormData(formElement);
          run(
            () =>
              inviteOrganisationMember({
                organisationId,
                handle: String(form.get("handle") ?? ""),
                roleTitle: String(form.get("roleTitle") ?? ""),
                department: String(form.get("department") ?? ""),
                orgRole: String(form.get("orgRole") ?? "member"),
                visibility: String(form.get("visibility") ?? "public"),
              }),
            () => formElement.reset(),
          );
        }}
      >
        <Field label="Profile handle">
          <Input name="handle" required />
        </Field>
        <Field label="Role title">
          <Input name="roleTitle" />
        </Field>
        <Field label="Department">
          <Input name="department" />
        </Field>
        <Field label="Access">
          <select name="orgRole" defaultValue="member" className={selectClass}>
            {[...roles].reverse().map((role) => (
              <option key={role} value={role}>
                {orgRoleLabel(role)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Shown on the organisation page">
          <select name="visibility" className={selectClass}>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </Field>
        <ErrorLine error={error} />
        <Button type="submit" disabled={pending} size="sm">
          Send invite
        </Button>
      </form>
    </div>
  );
}

export type OrganisationMemberView = {
  id: string;
  profileId: string;
  name: string;
  handle: string | null;
  role: OrgRole;
  status: string;
  roleTitle: string | null;
  visibility: string;
};

/** Members, invitations and roles. Rules mirror the database (see org-permissions.ts). */
export function OrganisationMembersManager({
  viewerId,
  viewerRole,
  members,
}: {
  viewerId: string;
  viewerRole: OrgRole;
  members: OrganisationMemberView[];
}) {
  const { error, pending, run } = useActionRunner();
  const activeOwners = members.filter((member) => member.role === "owner" && member.status === "active").length;
  return (
    <div className="space-y-3 rounded-lg border border-border bg-white p-4">
      <p className="text-sm font-semibold">Members</p>
      <ul className="divide-y divide-border">
        {members.map((member) => {
          const target = {
            role: member.role,
            status: member.status,
            isSelf: member.profileId === viewerId,
            isLastActiveOwner: member.role === "owner" && member.status === "active" && activeOwners === 1,
          };
          const removeBlocked = removalRefusal(viewerRole, target);
          const roleOptions = ORG_ROLES.filter((role) => role === member.role || roleChangeRefusal(viewerRole, target, role) === null);
          return (
            <li key={member.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {member.name}
                  {target.isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {member.handle ? `@${member.handle} · ` : ""}
                  {member.status === "invited" ? "Invitation pending" : member.roleTitle || orgRoleLabel(member.role)}
                  {member.visibility === "private" ? " · Not shown publicly" : ""}
                </p>
              </div>
              {roleOptions.length > 1 ? (
                <label className="text-xs">
                  <span className="sr-only">Access for {member.name}</span>
                  <select
                    className="h-8 rounded-md border border-input bg-white px-2 text-xs"
                    defaultValue={member.role}
                    disabled={pending}
                    onChange={(event) => {
                      const next = event.currentTarget.value;
                      run(() => changeOrganisationMemberRole({ membershipId: member.id, orgRole: next }));
                    }}
                  >
                    {roleOptions.map((role) => (
                      <option key={role} value={role}>
                        {orgRoleLabel(role)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="text-xs text-muted-foreground">{orgRoleLabel(member.role)}</span>
              )}
              {removeBlocked === null && !target.isSelf ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => removeOrganisationMember({ membershipId: member.id }))}
                >
                  {member.status === "invited" ? "Cancel invitation" : "Remove"}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        Only owners change roles or manage other owners. An organisation always keeps at least one active owner.
      </p>
      <ErrorLine error={error} />
    </div>
  );
}

export function OrganisationLeaveButton({ organisationId, organisationName }: { organisationId: string; organisationName: string }) {
  const { error, pending, run } = useActionRunner();
  const router = useRouter();
  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`Leave ${organisationName}? You will lose access to its tools.`)) return;
          run(() => leaveOrganisation({ organisationId }), () => router.push("/companies"));
        }}
      >
        Leave organisation
      </Button>
      <ErrorLine error={error} />
    </div>
  );
}

export type OrganisationServiceItem = { id: string; name: string };
export type OrganisationCredentialItem = { id: string; name: string; category: string | null; verificationState: string | null };

/** Existing services and credentials, with removal for owners and admins. */
export function OrganisationCatalogueList({
  services,
  credentials,
}: {
  services: OrganisationServiceItem[];
  credentials: OrganisationCredentialItem[];
}) {
  const { error, pending, run } = useActionRunner();
  if (services.length === 0 && credentials.length === 0) return null;
  return (
    <div className="space-y-3 rounded-lg border border-border bg-white p-4">
      <p className="text-sm font-semibold">Services and credentials</p>
      <ul className="divide-y divide-border text-sm">
        {services.map((service) => (
          <li key={service.id} className="flex items-center justify-between gap-3 py-2">
            <span>
              {service.name} <span className="text-xs text-muted-foreground">Service</span>
            </span>
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(() => removeOrganisationService({ serviceId: service.id }))}>
              Remove
            </Button>
          </li>
        ))}
        {credentials.map((credential) => (
          <li key={credential.id} className="flex items-center justify-between gap-3 py-2">
            <span>
              {credential.name}{" "}
              <span className="text-xs text-muted-foreground">
                Credential{credential.category ? ` · ${credential.category}` : ""} ·{" "}
                {credential.verificationState === "verified" ? "Verified by the Tatva team" : "Not verified"}
              </span>
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => removeOrganisationCredential({ credentialId: credential.id }))}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <ErrorLine error={error} />
    </div>
  );
}

export type OrganisationProjectLinkView = {
  id: string;
  role: string;
  status: "pending" | "confirmed";
  initiatedBy: "organisation" | "project" | null;
  project: { id: string; name: string; slug: string; verified: boolean };
};

/** Projects this organisation is on, requests waiting for it, and its own requests. */
export function OrganisationProjectLinks({ organisationId, links }: { organisationId: string; links: OrganisationProjectLinkView[] }) {
  const { error, pending, run } = useActionRunner();
  const waitingForUs = links.filter((link) => link.status === "pending" && link.initiatedBy !== "organisation");
  const ourRequests = links.filter((link) => link.status === "pending" && link.initiatedBy === "organisation");
  const confirmed = links.filter((link) => link.status === "confirmed");
  return (
    <div className="space-y-4 rounded-lg border border-border bg-white p-4">
      <div className="space-y-1">
        <p className="text-sm font-semibold">Projects</p>
        <p className="text-xs text-muted-foreground">
          A project shows this organisation only after both sides agree: the person who added the project confirms your request, and you confirm theirs.
          Projects verified by the Tatva team change only through the team.
        </p>
      </div>
      {waitingForUs.length ? (
        <section className="space-y-2" aria-label="Requests waiting for you">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Waiting for you</p>
          <ul className="divide-y divide-border text-sm">
            {waitingForUs.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <Link className="font-medium underline-offset-4 hover:underline" href={`/projects/${link.project.slug}`}>
                    {link.project.name}
                  </Link>{" "}
                  <span className="text-xs text-muted-foreground">names you as {projectLinkRoleLabel(link.role).toLowerCase()}</span>
                </span>
                <span className="flex gap-2">
                  {link.project.verified ? (
                    <span className="text-xs text-muted-foreground">Awaiting the Tatva team</span>
                  ) : (
                    <Button type="button" size="sm" disabled={pending} onClick={() => run(() => respondToProjectOrganisationLink({ linkId: link.id, accept: true }))}>
                      Confirm
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => run(() => respondToProjectOrganisationLink({ linkId: link.id, accept: false }))}
                  >
                    Decline
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {confirmed.length || ourRequests.length ? (
        <ul className="divide-y divide-border text-sm">
          {[...confirmed, ...ourRequests].map((link) => (
            <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <Link className="font-medium underline-offset-4 hover:underline" href={`/projects/${link.project.slug}`}>
                  {link.project.name}
                </Link>{" "}
                <span className="text-xs text-muted-foreground">
                  {projectLinkRoleLabel(link.role)} · {link.status === "pending" ? "Waiting for the project to confirm" : "Confirmed"}
                  {link.project.verified ? " · Verified project" : ""}
                </span>
              </span>
              {link.status === "pending" || !link.project.verified ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => respondToProjectOrganisationLink({ linkId: link.id, accept: false }))}
                >
                  {link.status === "pending" ? "Withdraw" : "Remove"}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          const formElement = event.currentTarget;
          const form = new FormData(formElement);
          run(
            () =>
              requestProjectOrganisationLink({
                side: "organisation",
                organisation: organisationId,
                project: String(form.get("project") ?? ""),
                role: String(form.get("role") ?? "vendor"),
              }),
            () => formElement.reset(),
          );
        }}
      >
        <Field label="Project link">
          <Input name="project" placeholder="https://…/projects/…" required />
        </Field>
        <Field label="Your role on it">
          <select name="role" defaultValue="subcontractor" className={selectClass}>
            {PROJECT_LINK_ROLES.map((role) => (
              <option key={role} value={role}>
                {projectLinkRoleLabel(role)}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit" size="sm" disabled={pending}>
          Ask to be added
        </Button>
      </form>
      <ErrorLine error={error} />
    </div>
  );
}

/** Name an active member on a project this organisation is confirmed on; they appear only after accepting. */
export function OrganisationNameOnProjectForm({ organisationId, projects }: { organisationId: string; projects: { id: string; name: string }[] }) {
  const { error, pending, run } = useActionRunner();
  if (projects.length === 0) return null;
  return (
    <div className="space-y-3 rounded-lg border border-border bg-white p-4">
      <p className="text-sm font-semibold">Name a team member on a project</p>
      <p className="text-xs text-muted-foreground">
        They are asked first and appear on the project only if they accept. Projects verified by the Tatva team are updated by the team.
      </p>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const formElement = event.currentTarget;
          const form = new FormData(formElement);
          run(
            () =>
              nameProjectContributor({
                organisationId,
                projectId: String(form.get("projectId") ?? ""),
                handle: String(form.get("handle") ?? ""),
                roleTitle: String(form.get("roleTitle") ?? ""),
              }),
            () => formElement.reset(),
          );
        }}
      >
        <Field label="Project">
          <select name="projectId" className={selectClass} required>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Member's profile handle">
          <Input name="handle" required />
        </Field>
        <Field label="Their role on the project">
          <Input name="roleTitle" />
        </Field>
        <ErrorLine error={error} />
        <Button type="submit" size="sm" disabled={pending}>
          Ask them to confirm
        </Button>
      </form>
    </div>
  );
}

/**
 * Review form for people outside the organisation. The project and the
 * "verified client" / "verified employer" label are derived by the database
 * from the reviewer's evidence; the reviewer chooses only the stars and words.
 * Submitting again edits the existing review (one per person per organisation).
 */
export function OrganisationReviewForm({ organisationId }: { organisationId: string }) {
  const { error, pending, run } = useActionRunner();
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <div className="space-y-3 rounded-lg border border-border bg-white p-4">
      <p className="text-sm font-semibold">Review this organisation</p>
      <p className="text-xs text-muted-foreground">
        Open to people who worked with this organisation on a project verified by the Tatva team, and never to its own people. The label on your review
        comes from that project, not from you. Writing again replaces your earlier review.
      </p>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const formElement = event.currentTarget;
          const form = new FormData(formElement);
          setSaved(null);
          run(
            () =>
              writeOrganisationReview({
                organisationId,
                rating: Number.parseInt(String(form.get("rating") ?? "5"), 10),
                body: String(form.get("body") ?? ""),
              }),
            () => {
              formElement.reset();
              setSaved("Your review is published.");
            },
          );
        }}
      >
        <Field label="Rating (stars)">
          <select name="rating" defaultValue="5" className={selectClass}>
            {[5, 4, 3, 2, 1].map((stars) => (
              <option key={stars} value={stars}>
                {stars}
              </option>
            ))}
          </select>
        </Field>
        <Field label="What happened on the work">
          <Textarea name="body" rows={4} required minLength={8} maxLength={1000} />
        </Field>
        <ErrorLine error={error} />
        {saved ? (
          <p className="text-sm text-emerald-700" role="status">
            {saved}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending} size="sm">
            Publish review
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              setSaved(null);
              run(() => deleteOrganisationReview({ organisationId }), () => setSaved("Your review was removed."));
            }}
          >
            Remove my review
          </Button>
        </div>
      </form>
    </div>
  );
}
