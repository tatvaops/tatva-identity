/**
 * Client-side checks for the job and gig posting forms: friendly inline
 * validation that mirrors the server schemas (jobPostSchema / gigPostSchema)
 * and an honest completeness checklist. Nothing here predicts outcomes; it
 * only reports which fields are filled in.
 */

export type EmploymentTypeValue = "permanent" | "contract" | "part_time" | "temporary" | "internship";
export type GigDurationValue = "4_hours" | "1_shift" | "1_day" | "3_days" | "1_week" | "project";

export const EMPLOYMENT_TYPE_OPTIONS: ReadonlyArray<{ value: EmploymentTypeValue; label: string }> = [
  { value: "permanent", label: "Permanent" },
  { value: "contract", label: "Contract" },
  { value: "part_time", label: "Part time" },
  { value: "temporary", label: "Temporary" },
  { value: "internship", label: "Internship" },
];

export const GIG_DURATION_OPTIONS: ReadonlyArray<{ value: GigDurationValue; label: string }> = [
  { value: "4_hours", label: "4 hours" },
  { value: "1_shift", label: "1 shift" },
  { value: "1_day", label: "1 day" },
  { value: "3_days", label: "3 days" },
  { value: "1_week", label: "1 week" },
  { value: "project", label: "Project" },
];

export type JobDraft = {
  organisationId: string;
  title: string;
  city: string;
  employmentType: EmploymentTypeValue;
  experienceLabel: string;
  salaryLabel: string;
  skills: string;
  description: string;
  responsibilities: string;
  requirements: string;
  easyApply: boolean;
};

export type GigDraft = {
  organisationId: string;
  title: string;
  siteName: string;
  trade: string;
  shiftLabel: string;
  payLabel: string;
  startLabel: string;
  seats: string;
  duration: GigDurationValue;
  description: string;
  projectId: string;
  distanceKm: string;
};

/** Character limits, kept equal to workspace-schemas.ts (a test guards drift). */
export const JOB_LIMITS = {
  title: 160,
  city: 80,
  experienceLabel: 80,
  salaryLabel: 80,
  skills: 400,
  description: 4000,
  responsibilities: 2000,
  requirements: 2000,
} as const;

export const GIG_LIMITS = {
  title: 160,
  siteName: 120,
  trade: 80,
  shiftLabel: 80,
  payLabel: 80,
  startLabel: 80,
  seats: 4,
  description: 2000,
  distanceKm: 8,
} as const;

export const TITLE_MIN = 2;

export type FieldErrors = Partial<Record<string, string>>;

/** Same split the server uses for skills, responsibilities and requirements. */
export function splitPostingList(value: string): string[] {
  return value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Stable DOM id for a posting field, so checks can focus it. */
export function postingFieldId(name: string) {
  return `posting-field-${name}`;
}

function overLimit(value: string, limit: number) {
  const length = value.trim().length;
  return length > limit ? `Keep this to ${limit} characters. It is ${length - limit} over.` : null;
}

function titleError(title: string, noun: "job" | "gig") {
  const length = title.trim().length;
  if (length === 0) {
    return noun === "job"
      ? "Add a job title, for example “Site engineer” or “MEP supervisor”."
      : "Add a gig title, for example “Bar bender for slab casting”.";
  }
  if (length < TITLE_MIN) return `Use at least ${TITLE_MIN} characters for the title.`;
  return overLimit(title, JOB_LIMITS.title);
}

function collect(entries: Array<[string, string | null]>): FieldErrors {
  const errors: FieldErrors = {};
  for (const [key, message] of entries) if (message) errors[key] = message;
  return errors;
}

export function validateJobDraft(draft: JobDraft): FieldErrors {
  return collect([
    ["organisationId", draft.organisationId ? null : "Choose the organisation posting this job."],
    ["title", titleError(draft.title, "job")],
    ["city", overLimit(draft.city, JOB_LIMITS.city)],
    ["experienceLabel", overLimit(draft.experienceLabel, JOB_LIMITS.experienceLabel)],
    ["salaryLabel", overLimit(draft.salaryLabel, JOB_LIMITS.salaryLabel)],
    ["skills", overLimit(draft.skills, JOB_LIMITS.skills)],
    ["description", overLimit(draft.description, JOB_LIMITS.description)],
    ["responsibilities", overLimit(draft.responsibilities, JOB_LIMITS.responsibilities)],
    ["requirements", overLimit(draft.requirements, JOB_LIMITS.requirements)],
  ]);
}

export function validateGigDraft(draft: GigDraft): FieldErrors {
  const seats = draft.seats.trim();
  const distance = (draft.distanceKm ?? "").trim();
  return collect([
    ["organisationId", draft.organisationId ? null : "Choose the organisation posting this gig."],
    ["title", titleError(draft.title, "gig")],
    ["siteName", overLimit(draft.siteName, GIG_LIMITS.siteName)],
    ["trade", overLimit(draft.trade, GIG_LIMITS.trade)],
    ["shiftLabel", overLimit(draft.shiftLabel, GIG_LIMITS.shiftLabel)],
    ["payLabel", overLimit(draft.payLabel, GIG_LIMITS.payLabel)],
    ["startLabel", overLimit(draft.startLabel, GIG_LIMITS.startLabel)],
    [
      "seats",
      seats && !/^\d{1,4}$/.test(seats) ? "Use a whole number of seats, like 4. Use 0 when every seat is filled." : null,
    ],
    ["description", overLimit(draft.description, GIG_LIMITS.description)],
    [
      "distanceKm",
      distance && (!/^\d{1,5}(\.\d{1,2})?$/.test(distance) || distance.length > GIG_LIMITS.distanceKm)
        ? "Use a distance in kilometres, like 12 or 3.5."
        : null,
    ],
  ]);
}

export type ReadinessCheck = {
  field: string;
  label: string;
  done: boolean;
  required?: boolean;
};

export const OVERVIEW_MIN = 120;

export function jobReadiness(draft: JobDraft): ReadinessCheck[] {
  return [
    { field: "title", label: "Job title", done: draft.title.trim().length >= TITLE_MIN, required: true },
    { field: "city", label: "City", done: Boolean(draft.city.trim()) },
    { field: "salaryLabel", label: "Compensation range", done: Boolean(draft.salaryLabel.trim()) },
    { field: "skills", label: "Skills", done: splitPostingList(draft.skills).length > 0 },
    {
      field: "description",
      label: `Overview of ${OVERVIEW_MIN}+ characters`,
      done: draft.description.trim().length >= OVERVIEW_MIN,
    },
    { field: "responsibilities", label: "Responsibilities", done: splitPostingList(draft.responsibilities).length > 0 },
    { field: "requirements", label: "Requirements", done: splitPostingList(draft.requirements).length > 0 },
  ];
}

export function gigReadiness(draft: GigDraft): ReadinessCheck[] {
  return [
    { field: "title", label: "Gig title", done: draft.title.trim().length >= TITLE_MIN, required: true },
    { field: "trade", label: "Trade", done: Boolean(draft.trade.trim()) },
    { field: "startLabel", label: "When it starts", done: Boolean(draft.startLabel.trim()) },
    { field: "payLabel", label: "Pay", done: Boolean(draft.payLabel.trim()) },
    { field: "siteName", label: "Site or city", done: Boolean(draft.siteName.trim()) },
    { field: "seats", label: "Seats", done: /^\d{1,4}$/.test(draft.seats.trim()) },
    { field: "description", label: "What workers should know", done: Boolean(draft.description.trim()) },
  ];
}

export function readinessSummary(checks: ReadinessCheck[]) {
  const done = checks.filter((check) => check.done).length;
  const total = checks.length;
  return {
    done,
    total,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
    missingRequired: checks.filter((check) => check.required && !check.done).map((check) => check.label),
  };
}

export function employmentTypeLabel(value: string) {
  return EMPLOYMENT_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? null;
}

export function gigDurationLabel(value: string) {
  return GIG_DURATION_OPTIONS.find((option) => option.value === value)?.label ?? null;
}
