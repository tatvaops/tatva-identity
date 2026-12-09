"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  adminCreateCertification,
  adminCreateExperience,
  adminCreateGig,
  adminCreateJob,
  adminCreateOrganisation,
  adminCreateOrgCredential,
  adminCreatePerson,
  adminCreatePost,
  adminCreateProject,
  adminCreateVerificationRequest,
  adminUpdatePerson,
} from "@/lib/admin/create-actions";
import { isValidHandle } from "@/lib/admin/create-helpers";
import { organisationTypes } from "@/lib/domain/workspace-schemas";
import { AdminMediaField } from "@/features/admin/admin-media-field";
import { AdminCreatePanel, AdminMoreFields } from "@/features/admin/admin-ops";
import type { ActionResult } from "@/lib/actions/shared";

function indianMobileOk(raw: string) {
  const digits = raw.replace(/\D/g, "");
  const national = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(national);
}

type Choice = { id: string; name?: string; full_name?: string; handle?: string };

function CreateCard({
  title,
  body,
  defaultOpen = true,
  children,
}: {
  title: string;
  body: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <AdminCreatePanel title={title} description={body} defaultOpen={defaultOpen}>
      {children}
    </AdminCreatePanel>
  );
}

function FieldError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="text-xs text-rose-700" role="alert">
      {error}
    </p>
  );
}

function Select({
  name,
  label,
  defaultValue,
  children,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  children: ReactNode;
}) {
  return (
    <select name={name} defaultValue={defaultValue} className="h-10 rounded-lg border border-input bg-white px-2 text-sm" aria-label={label}>
      {children}
    </select>
  );
}

function submitForm(
  start: ReturnType<typeof useTransition>[1],
  setError: (value: string | null) => void,
  router: ReturnType<typeof useRouter>,
  action: () => Promise<ActionResult>,
  options?: {
    redirectTo?: (id: string) => string;
    successToast?: string;
    form?: HTMLFormElement;
  },
) {
  start(async () => {
    const toastId = toast.loading("Saving…");
    const result = await action();
    if (!result.ok) {
      setError(result.error);
      toast.error(result.error, { id: toastId });
      return;
    }
    setError(null);
    toast.success(options?.successToast ?? "Published — saved to the directory", { id: toastId });
    if (result.id && options?.redirectTo) {
      router.push(options.redirectTo(result.id));
      return;
    }
    options?.form?.reset();
    router.refresh();
  });
}

export function AdminCreatePersonForm({ defaultOpen = true }: Readonly<{ defaultOpen?: boolean }>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <CreateCard
      defaultOpen={defaultOpen}
      title="Add a person"
      body="Name and mobile are enough to publish. They can sign in later with WhatsApp OTP. No Aadhaar, bank or home address."
    >
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          const phone = String(form.get("phone") ?? "");
          const handle = String(form.get("handle") ?? "").trim();
          const fullName = String(form.get("fullName") ?? "").trim();
          if (!fullName) {
            setError("Full name is required.");
            toast.error("Full name is required.");
            return;
          }
          if (!indianMobileOk(phone)) {
            setError("Use a 10-digit Indian mobile starting with 6–9.");
            toast.error("Use a 10-digit Indian mobile starting with 6–9.");
            return;
          }
          if (handle && !isValidHandle(handle)) {
            setError("Handle must be 3–64 lowercase letters, numbers or hyphens.");
            toast.error("Handle must be 3–64 lowercase letters, numbers or hyphens.");
            return;
          }
          submitForm(
            start,
            setError,
            router,
            () =>
              adminCreatePerson({
                phone,
                fullName,
                handle,
                headline: String(form.get("headline") ?? ""),
                about: String(form.get("about") ?? ""),
                city: String(form.get("city") ?? ""),
                state: String(form.get("state") ?? ""),
                occupationMode: String(form.get("occupationMode") ?? ""),
                avatarPath: String(form.get("avatarPath") ?? ""),
                coverPath: String(form.get("coverPath") ?? ""),
                website: String(form.get("website") ?? ""),
              }),
            {
              redirectTo: (id) => `/admin/people/${id}`,
              successToast: "Person published",
              form: target,
            },
          );
        }}
      >
        <Input name="fullName" required placeholder="Full name *" aria-label="Full name" autoComplete="name" />
        <Input
          name="phone"
          required
          inputMode="tel"
          autoComplete="tel"
          placeholder="Indian mobile * e.g. 9876543210"
          aria-label="Mobile number"
          pattern="(?:\+?91[\s-]?)?[6-9]\d{9}"
          title="10-digit Indian mobile starting with 6–9"
        />
        <Input name="headline" placeholder="Headline (optional)" aria-label="Headline" className="md:col-span-2" />
        <AdminMoreFields>
          <Input
            name="handle"
            placeholder="Custom handle"
            aria-label="Handle"
            pattern="[a-z0-9][a-z0-9-]{1,62}[a-z0-9]"
            title="3–64 lowercase letters, numbers or hyphens"
          />
          <Select name="occupationMode" label="Occupation" defaultValue="white_collar">
            <option value="white_collar">Professional</option>
            <option value="freelancer">Freelancer</option>
            <option value="blue_collar">Gig / site worker</option>
            <option value="contractor">Contractor</option>
          </Select>
          <Input name="city" placeholder="City" aria-label="City" />
          <Input name="state" placeholder="State" aria-label="State" />
          <Input name="website" placeholder="Website URL" aria-label="Website" />
          <div className="md:col-span-2">
            <Textarea name="about" placeholder="About" className="min-h-20" aria-label="About" />
          </div>
          <AdminMediaField name="avatarPath" label="Portrait" />
          <AdminMediaField name="coverPath" label="Cover photo" />
        </AdminMoreFields>
        <div className="md:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Publish person"}
          </Button>
        </div>
        <div className="md:col-span-2">
          <FieldError error={error} />
        </div>
      </form>
    </CreateCard>
  );
}

export function AdminEditPersonForm({
  profile,
}: {
  profile: {
    id: string;
    full_name: string;
    handle: string;
    headline: string | null;
    about: string | null;
    city: string | null;
    state: string | null;
    occupation_mode: string | null;
    website: string | null;
    availability_status?: string | null;
  };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          submitForm(
            start,
            setError,
            router,
            () =>
              adminUpdatePerson({
                profileId: profile.id,
                fullName: String(form.get("fullName") ?? ""),
                handle: String(form.get("handle") ?? ""),
                headline: String(form.get("headline") ?? ""),
                about: String(form.get("about") ?? ""),
                city: String(form.get("city") ?? ""),
                state: String(form.get("state") ?? ""),
                occupationMode: String(form.get("occupationMode") ?? ""),
                website: String(form.get("website") ?? ""),
                availabilityStatus: String(form.get("availabilityStatus") ?? ""),
              }),
            { successToast: "Identity saved", form: target },
          );
        }}
    >
      <Input name="fullName" required defaultValue={profile.full_name} aria-label="Full name" />
      <Input name="handle" defaultValue={profile.handle} aria-label="Handle" />
      <Input name="headline" defaultValue={profile.headline ?? ""} placeholder="Headline" aria-label="Headline" />
      <Input name="website" defaultValue={profile.website ?? ""} placeholder="Website" aria-label="Website" />
      <Input name="city" defaultValue={profile.city ?? ""} placeholder="City" aria-label="City" />
      <Input name="state" defaultValue={profile.state ?? ""} placeholder="State" aria-label="State" />
      <Select name="occupationMode" label="Occupation" defaultValue={profile.occupation_mode ?? "white_collar"}>
        <option value="white_collar">Professional</option>
        <option value="freelancer">Freelancer</option>
        <option value="blue_collar">Gig / site worker</option>
        <option value="contractor">Contractor</option>
      </Select>
      <Select name="availabilityStatus" label="Availability" defaultValue={profile.availability_status ?? "open_to_opportunities"}>
        <option value="open_to_opportunities">Open to opportunities</option>
        <option value="open_to_jobs">Open to jobs</option>
        <option value="open_to_gigs">Open to gigs</option>
        <option value="available_immediately">Available immediately</option>
        <option value="not_looking">Not looking</option>
        <option value="engaged">Engaged</option>
        <option value="on_leave">On leave</option>
      </Select>
      <div className="md:col-span-2">
        <Textarea name="about" defaultValue={profile.about ?? ""} className="min-h-20" aria-label="About" />
      </div>
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save identity"}
        </Button>
      </div>
      <div className="md:col-span-2">
        <FieldError error={error} />
      </div>
    </form>
  );
}

export function AdminCreateOrganisationForm({ defaultOpen = true }: Readonly<{ defaultOpen?: boolean }>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <CreateCard
      defaultOpen={defaultOpen}
      title="Add an organisation"
      body="Name and type are enough to publish. Paste image URLs or upload cover and logo below."
    >
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          submitForm(
            start,
            setError,
            router,
            () =>
              adminCreateOrganisation({
                name: String(form.get("name") ?? ""),
                type: String(form.get("type") ?? ""),
                passportKind: String(form.get("passportKind") ?? ""),
                tagline: String(form.get("tagline") ?? ""),
                about: String(form.get("about") ?? ""),
                industry: String(form.get("industry") ?? ""),
                city: String(form.get("city") ?? ""),
                state: String(form.get("state") ?? ""),
                website: String(form.get("website") ?? ""),
                categoryLabel: String(form.get("categoryLabel") ?? ""),
                servingRegions: String(form.get("servingRegions") ?? ""),
                coverPath: String(form.get("coverPath") ?? ""),
                logoPath: String(form.get("logoPath") ?? ""),
              }),
            {
              redirectTo: (id) => `/admin/organisations/${id}`,
              successToast: "Organisation published",
              form: target,
            },
          );
        }}
      >
        <Input name="name" required placeholder="Organisation name *" aria-label="Organisation name" />
        <Select name="type" label="Organisation type">
          {organisationTypes.map((type) => (
            <option key={type} value={type}>
              {type.replaceAll("_", " ")}
            </option>
          ))}
        </Select>
        <AdminMoreFields>
          <Input name="tagline" placeholder="Tagline" aria-label="Tagline" />
          <Select name="passportKind" label="Public kind" defaultValue="other">
            <option value="other">Company</option>
            <option value="service_brand">Service brand</option>
            <option value="product_brand">Product brand</option>
          </Select>
          <Input name="industry" placeholder="Industry" aria-label="Industry" />
          <Input name="categoryLabel" placeholder="Category label" aria-label="Category label" />
          <Input name="city" placeholder="City" aria-label="City" />
          <Input name="state" placeholder="State" aria-label="State" />
          <Input name="website" placeholder="Website URL" aria-label="Website" />
          <Input name="servingRegions" placeholder="Serving regions" aria-label="Serving regions" />
          <div className="md:col-span-2">
            <Textarea name="about" placeholder="About" className="min-h-20" aria-label="About" />
          </div>
          <AdminMediaField name="coverPath" label="Cover photo" />
          <AdminMediaField name="logoPath" label="Logo" />
        </AdminMoreFields>
        <div className="md:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Publish organisation"}
          </Button>
        </div>
        <div className="md:col-span-2">
          <FieldError error={error} />
        </div>
      </form>
    </CreateCard>
  );
}

export function AdminCreateProjectForm({
  organisations,
  defaultOpen = true,
}: {
  organisations: Choice[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <CreateCard
      defaultOpen={defaultOpen}
      title="Add a project"
      body="Name, city and status are enough. Cover photo and video are optional."
    >
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          submitForm(
            start,
            setError,
            router,
            () =>
              adminCreateProject({
                name: String(form.get("name") ?? ""),
                summary: String(form.get("summary") ?? ""),
                projectType: String(form.get("projectType") ?? ""),
                status: String(form.get("status") ?? ""),
                city: String(form.get("city") ?? ""),
                state: String(form.get("state") ?? ""),
                coverImageUrl: String(form.get("coverImageUrl") ?? ""),
                youtubeUrl: String(form.get("youtubeUrl") ?? ""),
                valueLabel: String(form.get("valueLabel") ?? ""),
                durationLabel: String(form.get("durationLabel") ?? ""),
                clientOrganisationId: String(form.get("clientOrganisationId") ?? ""),
                mainContractorId: String(form.get("mainContractorId") ?? ""),
              }),
            { successToast: "Project published", form: target },
          );
        }}
      >
        <Input name="name" required placeholder="Project name *" aria-label="Project name" />
        <Input name="city" placeholder="City" aria-label="City" />
        <Select name="status" label="Status" defaultValue="in_progress">
          <option value="in_progress">In progress</option>
          <option value="completed">Completed</option>
          <option value="handover">Handover</option>
        </Select>
        <AdminMoreFields>
          <Input name="projectType" placeholder="Type, e.g. fit-out" aria-label="Project type" />
          <Input name="state" placeholder="State" aria-label="State" />
          <Input name="valueLabel" placeholder="Value label" aria-label="Value label" />
          <Input name="durationLabel" placeholder="Duration label" aria-label="Duration label" />
          <AdminMediaField name="youtubeUrl" label="Walkthrough video" kind="video" />
          <Select name="clientOrganisationId" label="Client organisation">
            <option value="">No client organisation</option>
            {organisations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </Select>
          <Select name="mainContractorId" label="Main contractor">
            <option value="">No main contractor</option>
            {organisations.map((org) => (
              <option key={`mc-${org.id}`} value={org.id}>
                {org.name}
              </option>
            ))}
          </Select>
          <div className="md:col-span-2">
            <Textarea name="summary" placeholder="Summary" className="min-h-20" aria-label="Summary" />
          </div>
          <div className="md:col-span-2">
            <AdminMediaField name="coverImageUrl" label="Project cover" />
          </div>
        </AdminMoreFields>
        <div className="md:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Publish project"}
          </Button>
        </div>
        <div className="md:col-span-2">
          <FieldError error={error} />
        </div>
      </form>
    </CreateCard>
  );
}

export function AdminCreateJobForm({
  organisations,
  defaultOpen = true,
}: {
  organisations: Choice[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (organisations.length === 0) {
    return (
      <CreateCard defaultOpen={defaultOpen} title="Add a job" body="Create an organisation first, then publish a listing here.">
        <p className="text-sm text-muted-foreground">No organisations yet.</p>
      </CreateCard>
    );
  }
  return (
    <CreateCard defaultOpen={defaultOpen} title="Add a job" body="Title, organisation and city are enough to publish. Details can come later.">
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          submitForm(
            start,
            setError,
            router,
            () =>
              adminCreateJob({
                organisationId: String(form.get("organisationId") ?? ""),
                title: String(form.get("title") ?? ""),
                city: String(form.get("city") ?? ""),
                employmentType: String(form.get("employmentType") ?? ""),
                experienceLabel: String(form.get("experienceLabel") ?? ""),
                salaryLabel: String(form.get("salaryLabel") ?? ""),
                skills: String(form.get("skills") ?? ""),
                description: String(form.get("description") ?? ""),
                responsibilities: String(form.get("responsibilities") ?? ""),
                requirements: String(form.get("requirements") ?? ""),
              }),
            { successToast: "Job published", form: target },
          );
        }}
      >
        <Input name="title" required placeholder="Job title *" aria-label="Job title" />
        <Select name="organisationId" label="Organisation">
          {organisations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </Select>
        <Input name="city" placeholder="City" aria-label="City" />
        <Select name="employmentType" label="Type" defaultValue="permanent">
          <option value="permanent">permanent</option>
          <option value="contract">contract</option>
          <option value="part_time">part time</option>
          <option value="temporary">temporary</option>
          <option value="internship">internship</option>
        </Select>
        <AdminMoreFields label="More fields (description & pay)">
          <Input name="experienceLabel" placeholder="Experience label" aria-label="Experience" />
          <Input name="salaryLabel" placeholder="Salary label" aria-label="Salary label" />
          <div className="md:col-span-2">
            <Input name="skills" placeholder="Skills, comma separated" aria-label="Skills" />
          </div>
          <div className="md:col-span-2">
            <Textarea name="description" placeholder="Description" className="min-h-20" aria-label="Description" />
          </div>
          <div className="md:col-span-2">
            <Textarea
              name="responsibilities"
              placeholder="Responsibilities, one per line"
              className="min-h-24"
              aria-label="Responsibilities"
            />
          </div>
          <div className="md:col-span-2">
            <Textarea
              name="requirements"
              placeholder="Requirements, one per line"
              className="min-h-24"
              aria-label="Requirements"
            />
          </div>
        </AdminMoreFields>
        <div className="md:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Publishing…" : "Publish job"}
          </Button>
        </div>
        <div className="md:col-span-2">
          <FieldError error={error} />
        </div>
      </form>
    </CreateCard>
  );
}

export function AdminCreateGigForm({
  organisations,
  projects,
  defaultOpen = true,
}: {
  organisations: Choice[];
  projects: Choice[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (organisations.length === 0) {
    return (
      <CreateCard defaultOpen={defaultOpen} title="Add a gig" body="Create an organisation first, then publish a crew listing here.">
        <p className="text-sm text-muted-foreground">No organisations yet.</p>
      </CreateCard>
    );
  }
  return (
    <CreateCard defaultOpen={defaultOpen} title="Add a gig" body="Title, organisation and trade are enough to publish.">
      <form
        className="grid gap-2 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          submitForm(
            start,
            setError,
            router,
            () =>
              adminCreateGig({
                organisationId: String(form.get("organisationId") ?? ""),
                title: String(form.get("title") ?? ""),
                trade: String(form.get("trade") ?? ""),
                siteName: String(form.get("siteName") ?? ""),
                shiftLabel: String(form.get("shiftLabel") ?? ""),
                payLabel: String(form.get("payLabel") ?? ""),
                startLabel: String(form.get("startLabel") ?? ""),
                seats: String(form.get("seats") ?? ""),
                duration: String(form.get("duration") ?? ""),
                description: String(form.get("description") ?? ""),
                projectId: String(form.get("projectId") ?? ""),
              }),
            { successToast: "Gig published", form: target },
          );
        }}
      >
        <Input name="title" required placeholder="Gig title *" aria-label="Gig title" />
        <Select name="organisationId" label="Organisation">
          {organisations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </Select>
        <Input name="trade" required placeholder="Trade *" aria-label="Trade" />
        <Input name="siteName" placeholder="Site name" aria-label="Site name" />
        <AdminMoreFields>
          <Input name="shiftLabel" placeholder="Shift" aria-label="Shift" />
          <Input name="payLabel" placeholder="Pay label" aria-label="Pay label" />
          <Input name="startLabel" placeholder="Start label" aria-label="Start label" />
          <Input name="seats" type="number" min={1} placeholder="Seats" aria-label="Seats" />
          <Select name="duration" label="Duration" defaultValue="1_day">
            <option value="1_day">1 day</option>
            <option value="1_shift">1 shift</option>
            <option value="4_hours">4 hours</option>
            <option value="3_days">3 days</option>
            <option value="1_week">1 week</option>
            <option value="project">project</option>
          </Select>
          <Select name="projectId" label="Linked project">
            <option value="">No linked project</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
          <div className="md:col-span-2">
            <Textarea name="description" placeholder="Description" className="min-h-20" aria-label="Description" />
          </div>
        </AdminMoreFields>
        <div className="md:col-span-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Publishing…" : "Publish gig"}
          </Button>
        </div>
        <div className="md:col-span-2">
          <FieldError error={error} />
        </div>
      </form>
    </CreateCard>
  );
}

export function AdminCreatePostForm({
  people,
  organisations,
  defaultOpen = true,
}: {
  people: Choice[];
  organisations: Choice[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [authorKind, setAuthorKind] = useState<"person" | "organisation">("person");
  if (people.length === 0 && organisations.length === 0) {
    return (
      <CreateCard defaultOpen={defaultOpen} title="Add a post" body="Create a person or organisation first, then publish to the feed.">
        <p className="text-sm text-muted-foreground">No authors yet.</p>
      </CreateCard>
    );
  }
  return (
    <CreateCard
      defaultOpen={defaultOpen}
      title="Add a post"
      body="Publishes a live feed update with an optional image. Hidden posts stay visible to the author."
    >
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          submitForm(
            start,
            setError,
            router,
            () =>
              adminCreatePost({
                authorProfileId: authorKind === "person" ? String(form.get("authorId") ?? "") : "",
                authorOrganisationId: authorKind === "organisation" ? String(form.get("authorId") ?? "") : "",
                body: String(form.get("body") ?? ""),
                postType: String(form.get("postType") ?? ""),
                imagePath: String(form.get("imagePath") ?? ""),
              }),
            { successToast: "Post published", form: target },
          );
        }}
      >
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2">
            <input type="radio" name="authorKind" checked={authorKind === "person"} onChange={() => setAuthorKind("person")} />
            <span>Person</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="radio"
              name="authorKind"
              checked={authorKind === "organisation"}
              onChange={() => setAuthorKind("organisation")}
            />
            <span>Organisation</span>
          </label>
        </div>
        <Select name="authorId" label="Author">
          {(authorKind === "person" ? people : organisations).map((row) => (
            <option key={row.id} value={row.id}>
              {row.full_name ?? row.name}
              {row.handle ? ` @${row.handle}` : ""}
            </option>
          ))}
        </Select>
        <Select name="postType" label="Post type">
          <option value="update">update</option>
          <option value="project_update">project update</option>
          <option value="hiring">hiring</option>
          <option value="gig">gig</option>
          <option value="announcement">announcement</option>
        </Select>
        <Textarea name="body" required placeholder="What should the network see?" className="min-h-24" aria-label="Post body" />
        <AdminMediaField name="imagePath" label="Post image" />
        <Button type="submit" disabled={pending}>
          {pending ? "Publishing…" : "Publish post"}
        </Button>
        <FieldError error={error} />
      </form>
    </CreateCard>
  );
}

export function AdminCreateVerificationForm({
  people,
  defaultOpen = true,
}: {
  people: Choice[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (people.length === 0) {
    return (
      <CreateCard
        defaultOpen={defaultOpen}
        title="File a verification request"
        body="Add a person first, then file identity, employment or trade."
      >
        <p className="text-sm text-muted-foreground">No people yet.</p>
      </CreateCard>
    );
  }
  return (
    <CreateCard
      defaultOpen={defaultOpen}
      title="File a verification request"
      body="Creates a pending check for a reviewer. Approval sets the matching public flag. This does not mint a Vertex credential."
    >
      <form
        className="grid gap-2 md:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          submitForm(
            start,
            setError,
            router,
            () =>
              adminCreateVerificationRequest({
                profileId: String(form.get("profileId") ?? ""),
                kind: String(form.get("kind") ?? ""),
              }),
            { successToast: "Verification request filed", form: target },
          );
        }}
      >
        <Select name="profileId" label="Person">
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.full_name} @{person.handle}
            </option>
          ))}
        </Select>
        <Select name="kind" label="Kind">
          <option value="identity">identity</option>
          <option value="employment">employment</option>
          <option value="trade">trade</option>
        </Select>
        <Button type="submit" disabled={pending}>
          {pending ? "Filing…" : "File request"}
        </Button>
        <div className="md:col-span-3">
          <FieldError error={error} />
        </div>
      </form>
    </CreateCard>
  );
}

export function AdminCreateExperienceForm({ profileId }: { profileId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        submitForm(
          start,
          setError,
          router,
          () =>
            adminCreateExperience({
              profileId,
              title: String(form.get("title") ?? ""),
              organisationName: String(form.get("organisationName") ?? ""),
              locationLabel: String(form.get("locationLabel") ?? ""),
              startDate: String(form.get("startDate") ?? ""),
              endDate: String(form.get("endDate") ?? ""),
            }),
          { successToast: "Experience added", form: target },
        );
      }}
    >
      <Input name="title" required placeholder="Role title" aria-label="Role title" />
      <Input name="organisationName" placeholder="Organisation name" aria-label="Organisation name" />
      <Input name="locationLabel" placeholder="Location" aria-label="Location" />
      <Input name="startDate" type="date" aria-label="Start date" />
      <Input name="endDate" type="date" aria-label="End date" />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Add experience"}
      </Button>
      <FieldError error={error} />
    </form>
  );
}

export function AdminCreateCertificationForm({ profileId }: { profileId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        submitForm(
          start,
          setError,
          router,
          () =>
            adminCreateCertification({
              profileId,
              name: String(form.get("name") ?? ""),
              issuer: String(form.get("issuer") ?? ""),
              category: String(form.get("category") ?? ""),
            }),
          { successToast: "Credential added", form: target },
        );
      }}
    >
      <Input name="name" required placeholder="Credential name" aria-label="Credential name" />
      <Input name="issuer" placeholder="Issuer" aria-label="Issuer" />
      <Select name="category" label="Category">
        <option value="certification">certification</option>
        <option value="licence">licence</option>
        <option value="training">training</option>
        <option value="safety">safety</option>
        <option value="professional_qualification">professional qualification</option>
      </Select>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Add credential"}
      </Button>
      <FieldError error={error} />
    </form>
  );
}

export function AdminCreateOrgCredentialForm({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-4 grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const target = event.currentTarget;
        const form = new FormData(target);
        submitForm(
          start,
          setError,
          router,
          () =>
            adminCreateOrgCredential({
              organisationId,
              name: String(form.get("name") ?? ""),
              category: String(form.get("category") ?? ""),
            }),
          { successToast: "Organisation credential added", form: target },
        );
      }}
    >
      <Input name="name" required placeholder="Credential name" aria-label="Credential name" />
      <Input name="category" placeholder="Category" aria-label="Category" />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Add credential"}
      </Button>
      <FieldError error={error} />
    </form>
  );
}
