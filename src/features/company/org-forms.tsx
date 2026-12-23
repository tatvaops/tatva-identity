"use client";

import { useId, useState, useTransition } from "react";
import { CircleCheck } from "lucide-react";
import { MediaPhoto } from "@/components/identity/media-photo";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { Button } from "@/components/ui/button";
import { FilePicker } from "@/components/ui/file-picker";
import { fieldBase, Input } from "@/components/ui/input";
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
import { credentialStateLabel, organisationTypeLabel } from "@/lib/domain/org-config";
import { organisationTypes } from "@/lib/domain/workspace-schemas";
import { ORGANISATION_FIELD_LIMITS as LIMITS } from "@/lib/domain/company-ui-profile";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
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
import { cn } from "@/lib/utils";

const selectClass = `${fieldBase} h-11 px-3 sm:h-9`;
const submitClass = "h-11 w-full sm:h-9 sm:w-auto";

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

function Field({
  label,
  hint,
  optional = false,
  className,
  children,
}: {
  label: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium text-foreground">
          {label}
          {optional ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span> : null}
        </span>
        {children}
      </label>
      {hint ? <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function FormSection({
  step,
  title,
  description,
  children,
}: {
  step: number;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="min-w-0 space-y-4 border-t border-border pt-5 first:border-t-0 first:pt-0 sm:pt-6">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden className="flex items-start gap-3">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface-muted text-xs font-semibold tabular-nums text-text-secondary">
          {step}
        </span>
        <div className="min-w-0">
          <p className="type-card text-foreground">{title}</p>
          <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </fieldset>
  );
}

function sameArea(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a?.trim().toLowerCase() ?? "") === (b?.trim().toLowerCase() ?? "");
}

/**
 * The form asks for one area. A workplace area saved before that, and different from the
 * area, keeps its own field so it can still be changed or cleared; otherwise it is folded
 * into the area (shown there when the area is empty) and cleared on save.
 */
function separateOfficeArea(org: Organisation | undefined): boolean {
  return Boolean(org?.officeLocality?.trim() && org.locality?.trim() && !sameArea(org.officeLocality, org.locality));
}

function CardHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <p className="type-card text-foreground">{title}</p>
      {description ? <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function OrganisationForm({ org }: { org?: Organisation }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  /** After a successful save of an existing organisation: its public page, for the confirmation line. */
  const [savedHref, setSavedHref] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const officeField = separateOfficeArea(org);
  // Only a company page's contact card prints the workplace area: brand pages have no contact card.
  const contactCardOn = useFeature("company-contact-card");
  const officeOnContactCard = contactCardOn && org?.passportKind === "other";
  // Only a company page prints the type as its label: a brand page shows its own label, so the Type hint follows the page style.
  const [pageStyle, setPageStyle] = useState<string>(org?.passportKind ?? "other");
  return (
    <div className="w-full rounded-xl border border-border bg-white p-4 sm:p-6">
      <form
        className="space-y-5 sm:space-y-6"
        onChange={() => {
          if (savedHref) setSavedHref(null);
        }}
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
            // Without its own field, any earlier workplace area is now in the area field: cleared, not kept twice.
            officeLocality: officeField ? String(form.get("officeLocality") ?? "") : "",
            serviceAreas: String(form.get("serviceAreas") ?? ""),
            teamSizeLabel: String(form.get("teamSizeLabel") ?? ""),
            state: String(form.get("state") ?? ""),
            passportKind: String(form.get("passportKind") ?? "other"),
          };
          setError(null);
          setSavedHref(null);
          start(async () => {
            const result = org ? await updateOrganisation(org.slug, input) : await createOrganisation(input);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            if (org) {
              const kind = input.passportKind === "service_brand" || input.passportKind === "product_brand" ? input.passportKind : "other";
              setSavedHref(brandPublicHref(kind, org.slug));
              router.refresh();
            }
          });
        }}
      >
        <FormSection step={1} title="The business" description="The name and summary people see first on your page.">
          <Field label="Organisation name">
            <Input name="name" required maxLength={LIMITS.name} defaultValue={org?.name} autoComplete="organization" />
          </Field>
          <Field label="Tagline" optional hint="One line under the name, for example what you build or supply.">
            <Input name="tagline" maxLength={LIMITS.tagline} defaultValue={org?.tagline ?? ""} />
          </Field>
          <Field label="About" optional>
            <Textarea name="about" rows={4} maxLength={LIMITS.about} defaultValue={org?.about ?? ""} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Type"
              hint={
                pageStyle === "other"
                  ? "How you take part in the trade. Shown as a label on your page and in search results."
                  : "How you take part in the trade. Shown in search results and directory lists, not on your brand page."
              }
            >
              <select name="type" defaultValue={org?.type ?? "employer"} className={selectClass}>
                {organisationTypes.map((type) => (
                  <option key={type} value={type}>
                    {organisationTypeLabel(type)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Page style" hint="The layout of your public page. Brand pages lead with your projects or products.">
              <select
                name="passportKind"
                defaultValue={org?.passportKind ?? "other"}
                className={selectClass}
                onChange={(event) => setPageStyle(event.target.value)}
              >
                <option value="other">Company page</option>
                <option value="service_brand">Service brand page</option>
                <option value="product_brand">Product brand page</option>
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Industry" optional>
              <Input name="industry" maxLength={LIMITS.industry} defaultValue={org?.industry ?? ""} />
            </Field>
            <Field label="Founded year" optional>
              <Input
                name="foundedYear"
                inputMode="numeric"
                maxLength={LIMITS.foundedYear}
                defaultValue={org?.foundedYear ? String(org.foundedYear) : ""}
              />
            </Field>
            <Field label="Team size" optional>
              <Input name="teamSizeLabel" maxLength={LIMITS.teamSizeLabel} defaultValue={org?.teamSizeLabel ?? ""} />
            </Field>
          </div>
        </FormSection>

        <FormSection step={2} title="Where you work" description="Your base and the places you take work in.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City" optional>
              <Input name="city" maxLength={LIMITS.city} defaultValue={org?.city ?? ""} />
            </Field>
            <Field label="State" optional>
              <Input name="state" maxLength={LIMITS.state} defaultValue={org?.state ?? ""} />
            </Field>
            <Field label="Area" optional hint="The area of your office, yard or showroom, shown with the city. Never a home address.">
              <Input name="locality" maxLength={LIMITS.locality} defaultValue={org?.locality || org?.officeLocality || ""} />
            </Field>
            {officeField ? (
              <Field
                label="Workplace locality"
                optional
                hint={
                  officeOnContactCard
                    ? "Saved earlier. A company page shows it on its contact card. Clear it if the area says where you work."
                    : "Saved earlier. Clear it if the area says where you work."
                }
              >
                <Input name="officeLocality" maxLength={LIMITS.officeLocality} defaultValue={org?.officeLocality ?? ""} />
              </Field>
            ) : null}
          </div>
          <Field label="Service areas" optional hint="Cities or regions, comma separated.">
            <Input name="serviceAreas" maxLength={LIMITS.serviceAreas} defaultValue={org?.serviceAreas.join(", ") ?? ""} />
          </Field>
        </FormSection>

        <FormSection step={3} title="Contact" description="Shown on your public page. Leave blank anything you do not want published.">
          <Field label="Website" optional>
            <Input name="website" inputMode="url" autoComplete="url" maxLength={LIMITS.website} defaultValue={org?.website ?? ""} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Public phone" optional>
              <Input name="publicPhone" type="tel" maxLength={LIMITS.publicPhone} defaultValue={org?.publicPhone ?? ""} />
            </Field>
            <Field label="Public email" optional>
              <Input name="publicEmail" type="email" maxLength={LIMITS.publicEmail} defaultValue={org?.publicEmail ?? ""} />
            </Field>
          </div>
        </FormSection>

        {org ? (
          <FormSection step={4} title="Photos" description="Each photo is saved as soon as you choose it.">
            <div className="grid gap-4 sm:grid-cols-2">
              <OrganisationLogoUpload slug={org.slug} currentPath={org.logoPath} />
              <OrganisationCoverUpload slug={org.slug} currentPath={org.coverPath} />
            </div>
          </FormSection>
        ) : null}

        <div className="space-y-3 border-t border-border pt-5 sm:pt-6">
          <ErrorLine error={error} />
          {savedHref ? (
            <p
              role="status"
              className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-success/25 bg-success/5 px-3 py-2.5 text-sm leading-6 text-foreground"
            >
              <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
              <span>Saved. Your public page shows the changes.</span>
              <Link href={savedHref} className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline sm:min-h-0">
                View public page
              </Link>
            </p>
          ) : null}
          <div className="flex sm:justify-end">
            <Button type="submit" disabled={pending} aria-busy={pending} className="h-11 w-full sm:h-10 sm:w-auto sm:px-5">
              {pending ? "Saving…" : org ? "Save organisation" : "Create organisation"}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function OrganisationCatalogueForms({ organisationId }: { organisationId: string }) {
  const { error, pending, run } = useActionRunner();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-border bg-white p-4 sm:p-5">
        <CardHeading title="Add a service" description="Listed on your public page." />
        <form
          className="space-y-4"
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Service name">
              <Input name="name" required />
            </Field>
            <Field label="Pricing model" optional>
              <Input name="pricingModel" />
            </Field>
          </div>
          <Field label="Locations" optional hint="Cities or regions, comma separated.">
            <Input name="locations" />
          </Field>
          <Field label="What you provide" optional>
            <Textarea name="description" rows={3} />
          </Field>
          <Button type="submit" disabled={pending} className={submitClass}>
            Add service
          </Button>
        </form>
      </div>
      <div className="space-y-4 rounded-xl border border-border bg-white p-4 sm:p-5">
        <CardHeading title="Add a credential" description="Shown as not verified until the Tatva team checks it." />
        <form
          className="space-y-4"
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Credential name">
              <Input name="name" required />
            </Field>
            <Field label="Category" hint="For example GST, ISO 9001 or trade licence.">
              <Input name="category" required />
            </Field>
          </div>
          <Button type="submit" disabled={pending} className={submitClass}>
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
  currentPath = null,
}: {
  slug: string;
  kind: "org-logo" | "org-cover";
  label: string;
  hint: string;
  /** The image on the page now, shown as a thumbnail beside the button. */
  currentPath?: string | null;
}) {
  const router = useRouter();
  const hintId = useId();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  /** The path just saved, shown at once while the page reloads its data. */
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const noun = kind === "org-logo" ? "logo" : "cover";
  const thumb = cn("shrink-0 rounded-lg border border-border object-cover", kind === "org-logo" ? "size-14" : "h-14 w-24");
  const shown = uploaded ?? currentPath;
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-sm font-medium text-foreground">
        {label}
        <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span>
      </p>
      <div className="flex min-w-0 items-center gap-3">
        {/* Keyed by path, so a new upload is not hidden by an earlier broken image. Renders nothing without one. */}
        <MediaPhoto key={shown ?? "none"} src={shown} alt="" className={thumb} />
        <FilePicker
          label={`${shown ? "Replace" : "Upload"} ${noun}`}
          accept="image/jpeg,image/png,image/webp,image/gif"
          pending={pending}
          describedBy={hintId}
          onFiles={([file]) => {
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
              setUploaded(result.id ?? null);
              // The live preview and the page header read the saved image from the server.
              router.refresh();
            });
          }}
        />
      </div>
      <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted-foreground">
        {hint}
      </p>
      {saved ? (
        <p className="mt-1 text-xs font-medium text-success" role="status">
          Saved on the public page.
        </p>
      ) : null}
      {error ? (
        <p className="mt-1 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function OrganisationLogoUpload({ slug, currentPath = null }: { slug: string; currentPath?: string | null }) {
  return (
    <OrganisationImageUpload
      slug={slug}
      kind="org-logo"
      label="Logo"
      hint="JPEG, PNG, WebP or GIF under 5 MB. Shows on directories and the passport."
      currentPath={currentPath}
    />
  );
}

export function OrganisationCoverUpload({ slug, currentPath = null }: { slug: string; currentPath?: string | null }) {
  return (
    <OrganisationImageUpload
      slug={slug}
      kind="org-cover"
      label="Cover photo"
      hint="Wide site or showroom photo. This is the banner on the public brand page."
      currentPath={currentPath}
    />
  );
}

export function OrganisationInviteForm({ organisationId, viewerRole = "admin" }: { organisationId: string; viewerRole?: OrgRole }) {
  const { error, pending, run } = useActionRunner();
  const roles = invitableRoles(viewerRole);
  if (roles.length === 0) return null;
  return (
    <div className="space-y-4 rounded-xl border border-border bg-white p-4 sm:p-5">
      <CardHeading
        title="Invite a member"
        description="Admins edit the organisation and manage members. Recruiters post and manage jobs and gigs only. Owners are made by promoting a member."
      />
      <form
        className="space-y-4"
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Profile handle" hint="The handle on their IDENTITI profile.">
            <Input name="handle" required autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </Field>
          <Field label="Role title" optional>
            <Input name="roleTitle" />
          </Field>
          <Field label="Department" optional>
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
        </div>
        <ErrorLine error={error} />
        <Button type="submit" disabled={pending} className={submitClass}>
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
    <div className="space-y-3 rounded-xl border border-border bg-white p-4 sm:p-5">
      <p className="type-card text-foreground">Members</p>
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
            <li key={member.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm sm:py-2">
              <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <p className="font-medium">
                  {member.name}
                  {target.isSelf ? <span className="text-muted-foreground"> (you)</span> : null}
                </p>
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {member.handle ? `@${member.handle} · ` : ""}
                  {member.status === "invited" ? "Invitation pending" : member.roleTitle || orgRoleLabel(member.role)}
                  {member.visibility === "private" ? " · Not shown publicly" : ""}
                </p>
              </div>
              {roleOptions.length > 1 ? (
                <label className="text-xs">
                  <span className="sr-only">Access for {member.name}</span>
                  <select
                    className="h-11 rounded-md border border-input bg-white px-2 text-xs sm:h-8"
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
                  size="sm" className="h-11 sm:h-8"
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
        size="sm" className="h-11 sm:h-8"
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
    <div className="space-y-3 rounded-xl border border-border bg-white p-4 sm:p-5">
      <p className="type-card text-foreground">Services and credentials</p>
      <ul className="divide-y divide-border text-sm">
        {services.map((service) => (
          <li key={service.id} className="flex items-center justify-between gap-3 py-2">
            <span>
              {service.name} <span className="text-xs text-muted-foreground">Service</span>
            </span>
            <Button type="button" size="sm" className="h-11 sm:h-8" variant="outline" disabled={pending} onClick={() => run(() => removeOrganisationService({ serviceId: service.id }))}>
              Remove
            </Button>
          </li>
        ))}
        {credentials.map((credential) => (
          <li key={credential.id} className="flex items-center justify-between gap-3 py-2">
            <span>
              {credential.name}{" "}
              {/* The same state words as the public page, kept on one line: phones split "Awaiting" from "check". */}
              <span className="text-xs text-muted-foreground">
                Credential{credential.category ? ` · ${credential.category}` : ""} ·{" "}
                <span className="whitespace-nowrap">{credentialStateLabel(credential.verificationState)}</span>
              </span>
            </span>
            <Button
              type="button"
              size="sm" className="h-11 sm:h-8"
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
    <div className="space-y-4 rounded-xl border border-border bg-white p-4 sm:p-5">
      <CardHeading
        title="Projects"
        description="A project shows this organisation only after both sides agree: the person who added the project confirms your request, and you confirm theirs. Projects verified by the Tatva team change only through the team."
      />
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
                    <Button type="button" size="sm" className="h-11 sm:h-8" disabled={pending} onClick={() => run(() => respondToProjectOrganisationLink({ linkId: link.id, accept: true }))}>
                      Confirm
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm" className="h-11 sm:h-8"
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
                  size="sm" className="h-11 sm:h-8"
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
        className="grid gap-4 border-t border-border pt-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end"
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
          <Input name="project" placeholder="Paste the address of the project page" required />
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
        <Button type="submit" disabled={pending} className={submitClass}>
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
    <div className="space-y-3 rounded-xl border border-border bg-white p-4 sm:p-5">
      <p className="type-card text-foreground">Name a team member on a project</p>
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
        <div className="grid gap-4 sm:grid-cols-3">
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
            <Input name="handle" required autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </Field>
          <Field label="Their role on the project" optional>
            <Input name="roleTitle" />
          </Field>
        </div>
        <ErrorLine error={error} />
        <Button type="submit" disabled={pending} className={submitClass}>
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
    <div className="space-y-3 rounded-xl border border-border bg-white p-4 sm:p-5">
      <p className="type-card text-foreground">Review this organisation</p>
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
          <Button type="submit" disabled={pending} size="sm" className="h-11 sm:h-8">
            Publish review
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm" className="h-11 sm:h-8"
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
