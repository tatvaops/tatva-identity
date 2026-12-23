"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { PostingDraft } from "@/features/jobs/posting-draft";
import { PostingPayHelper } from "@/features/jobs/posting-pay-helper";
import { PostingPreview, type PreviewOrganisation } from "@/features/jobs/posting-preview";
import { PostingReadiness } from "@/features/jobs/posting-readiness";
import { createGigPost, createJobPost, updateGigPost, updateJobPost } from "@/lib/actions/opportunity";
import { coerceGigDraft, coerceJobDraft, postingDraftKey } from "@/lib/domain/posting-ui-draft";
import {
  EMPLOYMENT_TYPE_OPTIONS,
  GIG_DURATION_OPTIONS,
  GIG_LIMITS,
  JOB_LIMITS,
  gigReadiness,
  jobReadiness,
  postingFieldId,
  validateGigDraft,
  validateJobDraft,
  type FieldErrors,
  type GigDraft,
  type JobDraft,
} from "@/lib/domain/posting-ui-readiness";
import { cn } from "@/lib/utils";
import type { GigPost, JobPost, NetworkProject, Organisation } from "@/lib/types/identity";

// 16px text on phones (no iOS zoom), 44px targets; denser from sm up.
const CONTROL = "h-11 text-base sm:h-10 sm:text-sm";
const TEXTAREA = "text-base leading-6 sm:text-sm";
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:h-10 sm:text-sm";

const JOB_FIELD_ORDER: Array<keyof JobDraft> = [
  "organisationId",
  "title",
  "city",
  "employmentType",
  "skills",
  "experienceLabel",
  "salaryLabel",
  "description",
  "responsibilities",
  "requirements",
];

const GIG_FIELD_ORDER: Array<keyof GigDraft> = [
  "organisationId",
  "title",
  "trade",
  "duration",
  "startLabel",
  "shiftLabel",
  "payLabel",
  "seats",
  "siteName",
  "distanceKm",
  "projectId",
  "description",
];

/**
 * Label above the control, optional hint, inline error and character counter,
 * all wired to the control with aria-describedby. Ids are stable so the
 * readiness checklist can focus a field.
 */
function Field({
  name,
  label,
  hint,
  optional = false,
  error,
  count,
  limit,
  alwaysCount = false,
  className,
  children,
}: {
  name: string;
  label: string;
  hint?: string;
  optional?: boolean;
  error?: string;
  count?: number;
  limit?: number;
  alwaysCount?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => React.ReactNode;
}) {
  const id = postingFieldId(name);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = (error ? errorId : hint ? hintId : undefined) ?? undefined;
  const showCount = limit != null && count != null && (alwaysCount ? count > 0 : count >= limit * 0.8);
  const over = limit != null && count != null && count > limit;
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
          {optional ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">Optional</span> : null}
        </label>
        {showCount ? (
          <span
            aria-hidden
            className={cn("text-xs tabular-nums", over ? "font-medium text-destructive" : "text-muted-foreground")}
          >
            {count}/{limit}
          </span>
        ) : null}
      </div>
      <div className="mt-1.5">{children({ id, describedBy, invalid: Boolean(error) })}</div>
      {error ? (
        <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-xs leading-5 text-destructive">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted-foreground">
          {hint}
        </p>
      ) : null}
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
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-4 border-t border-border pt-5 first:border-t-0 first:pt-0 sm:pt-6">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden className="flex items-start gap-3">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface-muted text-xs font-semibold tabular-nums text-text-secondary">
          {step}
        </span>
        <div className="min-w-0">
          <p className="type-card text-foreground">{title}</p>
          {description ? <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{description}</p> : null}
        </div>
      </div>
      {children}
    </fieldset>
  );
}

function FormFooter({
  pending,
  error,
  errors,
  labels,
  label,
  pendingLabel,
  cancelHref,
}: {
  pending: boolean;
  error: string | null;
  errors: FieldErrors;
  labels: Record<string, string>;
  label: string;
  pendingLabel: string;
  cancelHref: string;
}) {
  const problems = Object.keys(errors).filter((key) => errors[key]);
  return (
    <div className="space-y-3 border-t border-border pt-5 sm:pt-6">
      {problems.length > 0 ? (
        <p className="flex items-start gap-2 rounded-md bg-[#fdecef] px-3 py-2.5 text-sm text-destructive" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Fix {problems.length === 1 ? "1 field" : `${problems.length} fields`} before publishing:{" "}
            {problems.map((key) => labels[key] ?? key).join(", ")}.
          </span>
        </p>
      ) : error ? (
        <p className="flex items-start gap-2 rounded-md bg-[#fdecef] px-3 py-2.5 text-sm text-destructive" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Button asChild variant="ghost" className="h-11 sm:h-10">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending} className="h-11 sm:h-10 sm:px-5">
          {pending ? pendingLabel : label}
        </Button>
      </div>
    </div>
  );
}

function NeedsOrganisation({ noun }: { noun: "Jobs" | "Gigs" }) {
  return (
    <div className="w-full rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <p className="type-card">Create an organisation first</p>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
        {noun} are posted from a business passport, not a personal profile. Once you run an organisation on IDENTITI
        you can publish {noun.toLowerCase()} from here.
      </p>
      <Button asChild variant="outline" className="mt-4 h-11 sm:h-10">
        <Link href="/companies/new">Create an organisation</Link>
      </Button>
    </div>
  );
}

function focusFirst<T>(order: Array<keyof T>, errors: FieldErrors) {
  const first = order.find((key) => errors[key as string]);
  if (!first) return;
  const element = document.getElementById(postingFieldId(String(first)));
  if (!element) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  element.focus({ preventScroll: true });
}

/** Shared state for both posting forms: values, inline errors and the feature switches. */
function usePostingForm<T extends Record<string, unknown>>(initial: T, validate: (values: T) => FieldErrors) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const preview = useFeature("posting-live-preview");
  const draft = useFeature("posting-draft-autosave");
  const guided = useFeature("posting-guided-publish");
  const pay = useFeature("posting-pay-helper");

  function update<K extends keyof T>(key: K, value: T[K]) {
    const next = { ...values, [key]: value };
    setValues(next);
    if (errors[key as string]) {
      setErrors((current) => ({ ...current, [key]: validate(next)[key as string] }));
    }
  }

  function restore(next: T) {
    setValues(next);
    setErrors({});
  }

  return {
    values,
    update,
    restore,
    errors,
    setErrors,
    error,
    setError,
    pending,
    start,
    features: { preview, draft, guided, pay },
  };
}

function submitOnModEnter(event: React.KeyboardEvent<HTMLFormElement>) {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    event.currentTarget.requestSubmit();
  }
}

function PostingLayout({
  draft,
  aside,
  children,
}: {
  draft: React.ReactNode;
  aside: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      {draft}
      {/* Without the aside the form spans the page width, like the full-width layout around it. */}
      <div className={cn("grid gap-4 lg:items-start lg:gap-5", aside ? "lg:grid-cols-[minmax(0,1fr)_340px]" : "w-full")}>
        {/* Form first in the DOM so desktop focus and reading order match the columns. */}
        <div className="min-w-0 rounded-lg border border-border bg-white p-3.5 sm:p-5">{children}</div>
        {/* On desktop the aside runs the form's full height and scrolls with the page. Only its last card (the
            preview, or the checklist when there is no preview) stays in view, so no inner scroll cuts a card. */}
        {aside ? (
          <aside
            aria-label="Listing checklist and preview"
            className="order-first min-w-0 space-y-3 lg:order-none lg:self-stretch lg:[&>:last-child]:sticky lg:[&>:last-child]:top-20"
          >
            {aside}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function previewOrganisation(organisations: Organisation[], id: string): PreviewOrganisation {
  const org = organisations.find((item) => item.id === id);
  return org ? { id: org.id, name: org.name, logoPath: org.logoPath, city: org.city } : null;
}

function initialOrganisationId(organisations: Organisation[], preferred?: string) {
  return organisations.some((org) => org.id === preferred) ? (preferred as string) : (organisations[0]?.id ?? "");
}

const JOB_LABELS: Record<string, string> = {
  organisationId: "Organisation",
  title: "Job title",
  city: "City",
  experienceLabel: "Experience",
  salaryLabel: "Compensation",
  skills: "Skills",
  description: "Overview",
  responsibilities: "Responsibilities",
  requirements: "Requirements",
};

export function JobCreateForm({
  organisations,
  defaultOrganisationId,
  job,
  userId,
}: {
  organisations: Organisation[];
  defaultOrganisationId?: string;
  job?: JobPost;
  /** Signed-in user id. Drafts are stored per user; without it nothing is stored. */
  userId?: string;
}) {
  const [initial] = useState<JobDraft>(() => ({
    organisationId: initialOrganisationId(organisations, defaultOrganisationId),
    title: job?.title ?? "",
    city: job?.city ?? "",
    employmentType: job?.employmentType ?? "permanent",
    experienceLabel: job?.experienceLabel ?? "",
    salaryLabel: job?.salaryLabel ?? "",
    skills: job?.skills.join(", ") ?? "",
    description: job?.description ?? "",
    responsibilities: job?.responsibilities.join("\n") ?? "",
    requirements: job?.requirements.join("\n") ?? "",
    easyApply: job?.easyApply ?? false,
  }));
  const form = usePostingForm(initial, validateJobDraft);
  const { values, update, errors, features } = form;
  if (organisations.length === 0) {
    return <NeedsOrganisation noun="Jobs" />;
  }
  const guided = features.guided;
  const fieldError = (key: keyof JobDraft) => (guided ? errors[key] : undefined);
  // Without guided publishing, fall back to the browser's own length limit.
  const limit = (n: number) => (guided ? undefined : n);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.pending) return;
    if (guided) {
      const found = validateJobDraft(values);
      if (Object.keys(found).length > 0) {
        form.setErrors(found);
        form.setError(null);
        focusFirst(JOB_FIELD_ORDER, found);
        return;
      }
    }
    form.setErrors({});
    form.start(async () => {
      const payload = {
        organisationId: values.organisationId,
        title: values.title,
        city: values.city,
        employmentType: values.employmentType,
        experienceLabel: values.experienceLabel,
        salaryLabel: values.salaryLabel,
        skills: values.skills,
        description: values.description,
        responsibilities: values.responsibilities,
        requirements: values.requirements,
        easyApply: values.easyApply,
        jobId: job?.id,
      };
      const result = job ? await updateJobPost(payload) : await createJobPost(payload);
      if (!result.ok) form.setError(result.error);
    });
  }

  const aside =
    guided || features.preview ? (
      <>
        {guided ? <PostingReadiness checks={jobReadiness(values)} noun="job" /> : null}
        {features.preview ? (
          <PostingPreview kind="job" values={values} organisation={previewOrganisation(organisations, values.organisationId)} />
        ) : null}
      </>
    ) : null;

  return (
    <PostingLayout
      aside={aside}
      draft={
        features.draft && userId ? (
          <PostingDraft
            storageKey={postingDraftKey("job", job?.id, userId)}
            values={values}
            initial={initial}
            submitting={form.pending}
            coerce={(raw) => {
              const draft = coerceJobDraft(raw, initial);
              if (draft && !organisations.some((org) => org.id === draft.organisationId)) {
                draft.organisationId = initial.organisationId;
              }
              return draft;
            }}
            onRestore={form.restore}
          />
        ) : null
      }
    >
      <form
        className="space-y-5 sm:space-y-6"
        noValidate={guided}
        onSubmit={onSubmit}
        onKeyDown={guided ? submitOnModEnter : undefined}
      >
        <FormSection step={1} title="The role" description="What candidates see first on the listing.">
          <Field
            name="organisationId"
            label="Posting as"
            error={fieldError("organisationId")}
            hint={job ? "A published job stays with the organisation that posted it." : undefined}
          >
            {({ id, describedBy, invalid }) => (
              <select
                id={id}
                name="organisationId"
                value={values.organisationId}
                onChange={(event) => update("organisationId", event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                disabled={Boolean(job)}
                className={cn(SELECT_CLASS, "disabled:bg-surface-muted disabled:text-text-secondary")}
              >
                {organisations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field
            name="title"
            label="Job title"
            error={fieldError("title")}
            count={guided ? values.title.trim().length : undefined}
            limit={JOB_LIMITS.title}
            hint="The role as people search for it, for example “Site engineer, high-rise”."
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="title"
                required
                value={values.title}
                onChange={(event) => update("title", event.target.value)}
                maxLength={limit(JOB_LIMITS.title)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                autoComplete="off"
                className={CONTROL}
              />
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="city" label="City" optional error={fieldError("city")} count={values.city.trim().length} limit={JOB_LIMITS.city}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="city"
                  value={values.city}
                  onChange={(event) => update("city", event.target.value)}
                  maxLength={limit(JOB_LIMITS.city)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  autoComplete="address-level2"
                  className={CONTROL}
                />
              )}
            </Field>
            <Field name="employmentType" label="Employment type">
              {({ id }) => (
                <select
                  id={id}
                  name="employmentType"
                  value={values.employmentType}
                  onChange={(event) => update("employmentType", event.target.value as JobDraft["employmentType"])}
                  className={SELECT_CLASS}
                >
                  {EMPLOYMENT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <Field
            name="skills"
            label="Skills"
            optional
            hint="Comma separated, for example AutoCAD, BBS, site supervision."
            error={fieldError("skills")}
            count={values.skills.trim().length}
            limit={JOB_LIMITS.skills}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="skills"
                value={values.skills}
                onChange={(event) => update("skills", event.target.value)}
                maxLength={limit(JOB_LIMITS.skills)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                autoComplete="off"
                className={CONTROL}
              />
            )}
          </Field>
        </FormSection>

        <FormSection step={2} title="Pay and experience" description="Candidates look for these before they open a listing.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              name="experienceLabel"
              label="Experience"
              optional
              error={fieldError("experienceLabel")}
              count={values.experienceLabel.trim().length}
              limit={JOB_LIMITS.experienceLabel}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="experienceLabel"
                  value={values.experienceLabel}
                  onChange={(event) => update("experienceLabel", event.target.value)}
                  maxLength={limit(JOB_LIMITS.experienceLabel)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  placeholder="e.g. 3–5 years"
                  className={CONTROL}
                />
              )}
            </Field>
            <Field
              name="salaryLabel"
              label="Compensation"
              optional
              hint="Public range only. Do not add payroll data."
              error={fieldError("salaryLabel")}
              count={values.salaryLabel.trim().length}
              limit={JOB_LIMITS.salaryLabel}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="salaryLabel"
                  value={values.salaryLabel}
                  onChange={(event) => update("salaryLabel", event.target.value)}
                  maxLength={limit(JOB_LIMITS.salaryLabel)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  placeholder="e.g. ₹6–9 L per year"
                  className={CONTROL}
                />
              )}
            </Field>
          </div>
          {features.pay ? (
            <PostingPayHelper
              defaultPeriod="year"
              targetId={postingFieldId("salaryLabel")}
              onApply={(label) => update("salaryLabel", label)}
            />
          ) : null}
        </FormSection>

        <FormSection step={3} title="Description" description="Plain, specific language reads best on a phone.">
          <Field
            name="description"
            label="Overview"
            optional
            error={fieldError("description")}
            count={values.description.trim().length}
            limit={JOB_LIMITS.description}
            alwaysCount={guided}
          >
            {({ id, describedBy, invalid }) => (
              <Textarea
                id={id}
                name="description"
                rows={6}
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
                maxLength={limit(JOB_LIMITS.description)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                className={TEXTAREA}
              />
            )}
          </Field>
          <Field
            name="responsibilities"
            label="Responsibilities"
            optional
            hint="One per line or comma separated."
            error={fieldError("responsibilities")}
            count={values.responsibilities.trim().length}
            limit={JOB_LIMITS.responsibilities}
          >
            {({ id, describedBy, invalid }) => (
              <Textarea
                id={id}
                name="responsibilities"
                rows={4}
                value={values.responsibilities}
                onChange={(event) => update("responsibilities", event.target.value)}
                maxLength={limit(JOB_LIMITS.responsibilities)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                className={TEXTAREA}
              />
            )}
          </Field>
          <Field
            name="requirements"
            label="Requirements"
            optional
            hint="One per line or comma separated."
            error={fieldError("requirements")}
            count={values.requirements.trim().length}
            limit={JOB_LIMITS.requirements}
          >
            {({ id, describedBy, invalid }) => (
              <Textarea
                id={id}
                name="requirements"
                rows={4}
                value={values.requirements}
                onChange={(event) => update("requirements", event.target.value)}
                maxLength={limit(JOB_LIMITS.requirements)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                className={TEXTAREA}
              />
            )}
          </Field>
        </FormSection>

        {/* Easy apply is no longer offered or shown. An edited listing keeps its stored value (values.easyApply). */}
        <FormFooter
          pending={form.pending}
          error={form.error}
          errors={guided ? errors : {}}
          labels={JOB_LABELS}
          label={job ? "Publish changes" : "Publish job"}
          pendingLabel={job ? "Saving changes…" : "Publishing…"}
          cancelHref={job ? `/jobs/${job.id}` : "/jobs"}
        />
      </form>
    </PostingLayout>
  );
}

const GIG_LABELS: Record<string, string> = {
  organisationId: "Organisation",
  title: "Gig title",
  siteName: "Site or city",
  trade: "Trade",
  shiftLabel: "Shift",
  payLabel: "Pay",
  startLabel: "When",
  seats: "Seats",
  description: "What workers should know",
  distanceKm: "Distance",
};

/**
 * Choices for a gig's linked project: the editor's own projects, plus the
 * project the gig is already linked to when it is not among them (or could not
 * be read), so saving the form never drops the link. That one has no name here.
 */
function gigProjectOptions(projects: NetworkProject[], linkedId: string): Array<{ id: string; name: string | null }> {
  const options: Array<{ id: string; name: string | null }> = projects.map((project) => ({
    id: project.id,
    name: project.name,
  }));
  if (linkedId && !options.some((option) => option.id === linkedId)) options.unshift({ id: linkedId, name: null });
  return options;
}

export function GigCreateForm({
  organisations,
  defaultOrganisationId,
  projects = [],
  gig,
  userId,
}: {
  organisations: Organisation[];
  defaultOrganisationId?: string;
  projects?: NetworkProject[];
  gig?: GigPost;
  /** Signed-in user id. Drafts are stored per user; without it nothing is stored. */
  userId?: string;
}) {
  const [initial] = useState<GigDraft>(() => ({
    organisationId: initialOrganisationId(organisations, defaultOrganisationId),
    title: gig?.title ?? "",
    siteName: gig?.siteName ?? "",
    trade: gig?.trade ?? "",
    shiftLabel: gig?.shiftLabel ?? "",
    payLabel: gig?.payLabel ?? "",
    startLabel: gig?.startLabel ?? "",
    seats: gig?.seats != null ? String(gig.seats) : "",
    duration: GIG_DURATION_OPTIONS.some((option) => option.value === gig?.duration)
      ? (gig?.duration as GigDraft["duration"])
      : "1_shift",
    description: gig?.description ?? "",
    projectId: gig?.projectId ?? "",
    distanceKm: gig?.distanceKm != null ? String(gig.distanceKm) : "",
  }));
  const form = usePostingForm(initial, validateGigDraft);
  const { values, update, errors, features } = form;
  if (organisations.length === 0) {
    return <NeedsOrganisation noun="Gigs" />;
  }
  const guided = features.guided;
  const fieldError = (key: keyof GigDraft) => (guided ? errors[key] : undefined);
  const limit = (n: number) => (guided ? undefined : n);
  const projectOptions = gigProjectOptions(projects, initial.projectId);
  const projectName = projectOptions.find((option) => option.id === values.projectId)?.name ?? null;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.pending) return;
    if (guided) {
      const found = validateGigDraft(values);
      if (Object.keys(found).length > 0) {
        form.setErrors(found);
        form.setError(null);
        focusFirst(GIG_FIELD_ORDER, found);
        return;
      }
    }
    form.setErrors({});
    form.start(async () => {
      const payload = {
        organisationId: values.organisationId,
        title: values.title,
        siteName: values.siteName,
        trade: values.trade,
        shiftLabel: values.shiftLabel,
        payLabel: values.payLabel,
        startLabel: values.startLabel,
        seats: values.seats,
        duration: values.duration,
        description: values.description,
        // The chosen project, or the gig's current one untouched. Only "None" unlinks it.
        projectId: values.projectId,
        distanceKm: values.distanceKm,
        gigId: gig?.id,
      };
      const result = gig ? await updateGigPost(payload) : await createGigPost(payload);
      if (!result.ok) form.setError(result.error);
    });
  }

  const aside =
    guided || features.preview ? (
      <>
        {guided ? <PostingReadiness checks={gigReadiness(values)} noun="gig" /> : null}
        {features.preview ? (
          <PostingPreview
            kind="gig"
            values={values}
            organisation={previewOrganisation(organisations, values.organisationId)}
            projectName={projectName}
          />
        ) : null}
      </>
    ) : null;

  return (
    <PostingLayout
      aside={aside}
      draft={
        features.draft && userId ? (
          <PostingDraft
            storageKey={postingDraftKey("gig", gig?.id, userId)}
            values={values}
            initial={initial}
            submitting={form.pending}
            coerce={(raw) => {
              const draft = coerceGigDraft(raw, initial);
              if (!draft) return null;
              if (!organisations.some((org) => org.id === draft.organisationId)) draft.organisationId = initial.organisationId;
              if (draft.projectId && !projectOptions.some((option) => option.id === draft.projectId)) {
                draft.projectId = initial.projectId;
              }
              return draft;
            }}
            onRestore={form.restore}
          />
        ) : null
      }
    >
      <form
        className="space-y-5 sm:space-y-6"
        noValidate={guided}
        onSubmit={onSubmit}
        onKeyDown={guided ? submitOnModEnter : undefined}
      >
        <FormSection step={1} title="The work" description="Gigs lead with date, shift and pay.">
          <Field
            name="organisationId"
            label="Posting as"
            error={fieldError("organisationId")}
            hint={gig ? "A published gig stays with the organisation that posted it." : undefined}
          >
            {({ id, describedBy, invalid }) => (
              <select
                id={id}
                name="organisationId"
                value={values.organisationId}
                onChange={(event) => update("organisationId", event.target.value)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                disabled={Boolean(gig)}
                className={cn(SELECT_CLASS, "disabled:bg-surface-muted disabled:text-text-secondary")}
              >
                {organisations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field
            name="title"
            label="Gig title"
            error={fieldError("title")}
            count={guided ? values.title.trim().length : undefined}
            limit={GIG_LIMITS.title}
            hint="Say the task, for example “Bar bender for slab casting”."
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="title"
                required
                value={values.title}
                onChange={(event) => update("title", event.target.value)}
                maxLength={limit(GIG_LIMITS.title)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                autoComplete="off"
                className={CONTROL}
              />
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="trade" label="Trade" optional error={fieldError("trade")} count={values.trade.trim().length} limit={GIG_LIMITS.trade}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="trade"
                  value={values.trade}
                  onChange={(event) => update("trade", event.target.value)}
                  maxLength={limit(GIG_LIMITS.trade)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  placeholder="e.g. Mason, electrician"
                  className={CONTROL}
                />
              )}
            </Field>
            <Field name="duration" label="Duration">
              {({ id }) => (
                <select
                  id={id}
                  name="duration"
                  value={values.duration}
                  onChange={(event) => update("duration", event.target.value as GigDraft["duration"])}
                  className={SELECT_CLASS}
                >
                  {GIG_DURATION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        </FormSection>

        <FormSection step={2} title="When and pay" description="Workers look for these first.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              name="startLabel"
              label="When"
              optional
              error={fieldError("startLabel")}
              count={values.startLabel.trim().length}
              limit={GIG_LIMITS.startLabel}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="startLabel"
                  placeholder="e.g. Tomorrow, 8am"
                  value={values.startLabel}
                  onChange={(event) => update("startLabel", event.target.value)}
                  maxLength={limit(GIG_LIMITS.startLabel)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className={CONTROL}
                />
              )}
            </Field>
            <Field
              name="shiftLabel"
              label="Shift"
              optional
              error={fieldError("shiftLabel")}
              count={values.shiftLabel.trim().length}
              limit={GIG_LIMITS.shiftLabel}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="shiftLabel"
                  placeholder="e.g. 8am – 5pm"
                  value={values.shiftLabel}
                  onChange={(event) => update("shiftLabel", event.target.value)}
                  maxLength={limit(GIG_LIMITS.shiftLabel)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className={CONTROL}
                />
              )}
            </Field>
            <Field
              name="payLabel"
              label="Pay"
              optional
              error={fieldError("payLabel")}
              count={values.payLabel.trim().length}
              limit={GIG_LIMITS.payLabel}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="payLabel"
                  placeholder="e.g. ₹900 per day"
                  value={values.payLabel}
                  onChange={(event) => update("payLabel", event.target.value)}
                  maxLength={limit(GIG_LIMITS.payLabel)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className={CONTROL}
                />
              )}
            </Field>
            <Field
              name="seats"
              label="Seats"
              optional
              hint="How many workers you need. Lower it as seats fill; 0 shows the gig as full."
              error={fieldError("seats")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="seats"
                  inputMode="numeric"
                  value={values.seats}
                  onChange={(event) => update("seats", event.target.value)}
                  maxLength={limit(GIG_LIMITS.seats)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className={CONTROL}
                />
              )}
            </Field>
          </div>
          {features.pay ? (
            <PostingPayHelper
              defaultPeriod="day"
              targetId={postingFieldId("payLabel")}
              onApply={(label) => update("payLabel", label)}
            />
          ) : null}
        </FormSection>

        <FormSection step={3} title="Where">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              name="siteName"
              label="Site or city"
              optional
              error={fieldError("siteName")}
              count={values.siteName.trim().length}
              limit={GIG_LIMITS.siteName}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="siteName"
                  value={values.siteName}
                  onChange={(event) => update("siteName", event.target.value)}
                  maxLength={limit(GIG_LIMITS.siteName)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className={CONTROL}
                />
              )}
            </Field>
            <Field
              name="distanceKm"
              label="Distance (km)"
              optional
              hint="How far the site is from the area named in Site or city."
              error={fieldError("distanceKm")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="distanceKm"
                  inputMode="decimal"
                  value={values.distanceKm}
                  onChange={(event) => update("distanceKm", event.target.value)}
                  maxLength={limit(GIG_LIMITS.distanceKm)}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className={CONTROL}
                />
              )}
            </Field>
          </div>
          {projectOptions.length > 0 ? (
            <Field name="projectId" label="Linked project" optional>
              {({ id }) => (
                <select
                  id={id}
                  name="projectId"
                  value={values.projectId}
                  onChange={(event) => update("projectId", event.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="">None</option>
                  {projectOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name ?? "Current linked project"}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : null}
        </FormSection>

        <FormSection step={4} title="Details">
          <Field
            name="description"
            label="What workers should know"
            optional
            hint="Site access, tools to bring, who to report to."
            error={fieldError("description")}
            count={values.description.trim().length}
            limit={GIG_LIMITS.description}
            alwaysCount={guided}
          >
            {({ id, describedBy, invalid }) => (
              <Textarea
                id={id}
                name="description"
                rows={5}
                value={values.description}
                onChange={(event) => update("description", event.target.value)}
                maxLength={limit(GIG_LIMITS.description)}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                className={TEXTAREA}
              />
            )}
          </Field>
        </FormSection>

        <FormFooter
          pending={form.pending}
          error={form.error}
          errors={guided ? errors : {}}
          labels={GIG_LABELS}
          label={gig ? "Publish changes" : "Publish gig"}
          pendingLabel={gig ? "Saving changes…" : "Publishing…"}
          cancelHref={gig ? `/gigs/${gig.id}` : "/gigs"}
        />
      </form>
    </PostingLayout>
  );
}
