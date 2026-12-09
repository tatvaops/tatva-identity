"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createGigPost, createJobPost, updateGigPost, updateJobPost } from "@/lib/actions/opportunity";
import type { GigPost, JobPost, NetworkProject, Organisation } from "@/lib/types/identity";

const CONTROL = "h-11 sm:h-10";
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";

/**
 * Label above the control, optional helper text wired up with aria-describedby.
 * The render prop receives the ids so the control can reference them.
 */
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
  children: (ids: { id: string; describedBy: string | undefined }) => React.ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={className}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-sm font-medium text-foreground">
        <span>{label}</span>
        {optional ? <span className="text-xs font-normal text-muted-foreground">Optional</span> : null}
      </label>
      <div className="mt-1.5">{children({ id, describedBy: hint ? hintId : undefined })}</div>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden>
        <p className="type-card text-foreground">{title}</p>
        {description ? <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </fieldset>
  );
}

function FormFooter({ pending, error, label, pendingLabel }: { pending: boolean; error: string | null; label: string; pendingLabel: string }) {
  return (
    <div className="space-y-3 border-t border-border pt-5">
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} aria-busy={pending} className="h-11 w-full sm:h-10 sm:w-auto sm:px-5">
        {pending ? pendingLabel : label}
      </Button>
    </div>
  );
}

function NeedsOrganisation({ noun }: { noun: "Jobs" | "Gigs" }) {
  return (
    <div className="mx-auto max-w-2xl rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <p className="type-card">Create an organisation first</p>
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        {noun} are posted from a business passport, not a personal profile. Once you run an organisation on IDENTITI
        you can publish {noun.toLowerCase()} from here.
      </p>
      <Button asChild variant="outline" className="mt-4 h-11 sm:h-10">
        <Link href="/companies/new">Create an organisation</Link>
      </Button>
    </div>
  );
}

export function JobCreateForm({
  organisations,
  defaultOrganisationId,
  job,
}: {
  organisations: Organisation[];
  defaultOrganisationId?: string;
  job?: JobPost;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (organisations.length === 0) {
    return <NeedsOrganisation noun="Jobs" />;
  }
  return (
    <div className="mx-auto max-w-2xl rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <form
        className="space-y-4 sm:space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          start(async () => {
            const payload = {
              organisationId: String(form.get("organisationId") ?? ""),
              title: String(form.get("title") ?? ""),
              city: String(form.get("city") ?? ""),
              employmentType: String(form.get("employmentType") ?? "permanent"),
              experienceLabel: String(form.get("experienceLabel") ?? ""),
              salaryLabel: String(form.get("salaryLabel") ?? ""),
              skills: String(form.get("skills") ?? ""),
              description: String(form.get("description") ?? ""),
              responsibilities: String(form.get("responsibilities") ?? ""),
              requirements: String(form.get("requirements") ?? ""),
              easyApply: form.get("easyApply") === "on",
              jobId: job?.id,
            };
            const result = job ? await updateJobPost(payload) : await createJobPost(payload);
            if (!result.ok) setError(result.error);
          });
        }}
      >
        <FormSection title="The role" description="What candidates see first on the listing.">
          <Field label="Organisation">
            {({ id }) => (
              <select
                id={id}
                name="organisationId"
                defaultValue={defaultOrganisationId ?? organisations[0]?.id}
                className={SELECT_CLASS}
              >
                {organisations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Job title">
            {({ id }) => <Input id={id} name="title" required defaultValue={job?.title} className={CONTROL} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City" optional>
              {({ id }) => <Input id={id} name="city" defaultValue={job?.city ?? ""} className={CONTROL} />}
            </Field>
            <Field label="Employment type">
              {({ id }) => (
                <select id={id} name="employmentType" defaultValue={job?.employmentType ?? "permanent"} className={SELECT_CLASS}>
                  <option value="permanent">Permanent</option>
                  <option value="contract">Contract</option>
                  <option value="part_time">Part time</option>
                  <option value="temporary">Temporary</option>
                  <option value="internship">Internship</option>
                </select>
              )}
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Experience" optional>
              {({ id }) => (
                <Input
                  id={id}
                  name="experienceLabel"
                  defaultValue={job?.experienceLabel ?? ""}
                  placeholder="e.g. 3–5 years"
                  className={CONTROL}
                />
              )}
            </Field>
            <Field label="Compensation label" optional hint="Public range only. Do not add payroll data.">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  name="salaryLabel"
                  defaultValue={job?.salaryLabel ?? ""}
                  aria-describedby={describedBy}
                  className={CONTROL}
                />
              )}
            </Field>
          </div>
          <Field label="Skills" optional hint="Comma separated.">
            {({ id, describedBy }) => (
              <Input
                id={id}
                name="skills"
                defaultValue={job?.skills.join(", ") ?? ""}
                aria-describedby={describedBy}
                className={CONTROL}
              />
            )}
          </Field>
        </FormSection>

        <FormSection title="Description" description="Plain, specific language reads best on a phone.">
          <Field label="Overview" optional>
            {({ id }) => <Textarea id={id} name="description" rows={6} defaultValue={job?.description ?? ""} />}
          </Field>
          <Field label="Responsibilities" optional hint="One per line or comma separated.">
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                name="responsibilities"
                rows={4}
                defaultValue={job?.responsibilities.join("\n") ?? ""}
                aria-describedby={describedBy}
              />
            )}
          </Field>
          <Field label="Requirements" optional hint="One per line or comma separated.">
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                name="requirements"
                rows={4}
                defaultValue={job?.requirements.join("\n") ?? ""}
                aria-describedby={describedBy}
              />
            )}
          </Field>
        </FormSection>

        <FormSection title="Applying">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border p-3.5 text-sm hover:bg-surface-muted has-[:checked]:border-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
            <input
              type="checkbox"
              name="easyApply"
              defaultChecked={job?.easyApply}
              className="mt-0.5 size-4 shrink-0 accent-brand"
            />
            <span>
              <span className="block font-medium text-foreground">Easy apply</span>
              <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                Shows an Easy apply label on the listing. Candidates still apply with their IDENTITI passport.
              </span>
            </span>
          </label>
        </FormSection>

        <FormFooter
          pending={pending}
          error={error}
          label={`Publish ${job ? "changes" : "job"}`}
          pendingLabel={job ? "Saving changes…" : "Publishing…"}
        />
      </form>
    </div>
  );
}

export function GigCreateForm({
  organisations,
  defaultOrganisationId,
  projects = [],
  gig,
}: {
  organisations: Organisation[];
  defaultOrganisationId?: string;
  projects?: NetworkProject[];
  gig?: GigPost;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (organisations.length === 0) {
    return <NeedsOrganisation noun="Gigs" />;
  }
  const duration = ["4_hours", "1_shift", "1_day", "3_days", "1_week", "project"].includes(gig?.duration ?? "")
    ? gig!.duration!
    : "1_shift";
  return (
    <div className="mx-auto max-w-2xl rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <form
        className="space-y-4 sm:space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          start(async () => {
            const payload = {
              organisationId: String(form.get("organisationId") ?? ""),
              title: String(form.get("title") ?? ""),
              siteName: String(form.get("siteName") ?? ""),
              trade: String(form.get("trade") ?? ""),
              shiftLabel: String(form.get("shiftLabel") ?? ""),
              payLabel: String(form.get("payLabel") ?? ""),
              startLabel: String(form.get("startLabel") ?? ""),
              seats: String(form.get("seats") ?? ""),
              duration: String(form.get("duration") ?? "1_shift"),
              description: String(form.get("description") ?? ""),
              projectId: String(form.get("projectId") ?? ""),
              distanceKm: String(form.get("distanceKm") ?? ""),
              gigId: gig?.id,
            };
            const result = gig ? await updateGigPost(payload) : await createGigPost(payload);
            if (!result.ok) setError(result.error);
          });
        }}
      >
        <FormSection title="The work" description="Gigs lead with date, shift and pay.">
          <Field label="Organisation">
            {({ id }) => (
              <select
                id={id}
                name="organisationId"
                defaultValue={defaultOrganisationId ?? organisations[0]?.id}
                className={SELECT_CLASS}
              >
                {organisations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Gig title">
            {({ id }) => <Input id={id} name="title" required defaultValue={gig?.title} className={CONTROL} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Trade" optional>
              {({ id }) => <Input id={id} name="trade" defaultValue={gig?.trade ?? ""} className={CONTROL} />}
            </Field>
            <Field label="Duration">
              {({ id }) => (
                <select id={id} name="duration" defaultValue={duration} className={SELECT_CLASS}>
                  <option value="4_hours">4 hours</option>
                  <option value="1_shift">1 shift</option>
                  <option value="1_day">1 day</option>
                  <option value="3_days">3 days</option>
                  <option value="1_week">1 week</option>
                  <option value="project">Project</option>
                </select>
              )}
            </Field>
          </div>
        </FormSection>

        <FormSection title="When and pay">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="When" optional>
              {({ id }) => (
                <Input id={id} name="startLabel" placeholder="Tomorrow, 8am" defaultValue={gig?.startLabel ?? ""} className={CONTROL} />
              )}
            </Field>
            <Field label="Shift" optional>
              {({ id }) => <Input id={id} name="shiftLabel" defaultValue={gig?.shiftLabel ?? ""} className={CONTROL} />}
            </Field>
            <Field label="Pay label" optional>
              {({ id }) => <Input id={id} name="payLabel" defaultValue={gig?.payLabel ?? ""} className={CONTROL} />}
            </Field>
            <Field label="Seats" optional hint="When every seat is filled, set this to 0 so the gig shows as full.">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  name="seats"
                  inputMode="numeric"
                  defaultValue={gig?.seats ?? ""}
                  aria-describedby={describedBy}
                  className={CONTROL}
                />
              )}
            </Field>
          </div>
        </FormSection>

        <FormSection title="Where">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Site or city" optional>
              {({ id }) => <Input id={id} name="siteName" defaultValue={gig?.siteName ?? ""} className={CONTROL} />}
            </Field>
            <Field label="Distance (km)" optional>
              {({ id }) => (
                <Input id={id} name="distanceKm" inputMode="decimal" defaultValue={gig?.distanceKm ?? ""} className={CONTROL} />
              )}
            </Field>
          </div>
          {projects.length > 0 ? (
            <Field label="Linked project" optional>
              {({ id }) => (
                <select id={id} name="projectId" defaultValue={gig?.projectId ?? ""} className={SELECT_CLASS}>
                  <option value="">None</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : null}
        </FormSection>

        <FormSection title="Details">
          <Field label="What workers should know" optional hint="Site access, tools to bring, who to report to.">
            {({ id, describedBy }) => <Textarea id={id} name="description" rows={5} aria-describedby={describedBy} defaultValue={gig?.description ?? ""} />}
          </Field>
        </FormSection>

        <FormFooter
          pending={pending}
          error={error}
          label={`Publish ${gig ? "changes" : "gig"}`}
          pendingLabel={gig ? "Saving changes…" : "Publishing…"}
        />
      </form>
    </div>
  );
}
