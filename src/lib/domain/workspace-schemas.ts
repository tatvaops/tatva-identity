import { z } from "zod";
import { websiteHref } from "@/lib/domain/company-ui-profile";

export const organisationTypes = [
  "employer",
  "service_provider",
  "vendor",
  "subcontractor",
  "staffing_agency",
  "developer",
  "general_contractor",
  "manufacturer",
  "brand",
  "consultancy",
  "institution",
  "training_organisation",
  "recruitment_agency",
] as const;

export const WEBSITE_FIELD_MESSAGE = "Enter the website as a web address such as acme.in or https://acme.in, or leave it empty.";

/**
 * An organisation website: empty, or a value that reads as an http(s) address with a dotted
 * host once "https://" is assumed for a bare domain. The same rule the public contact card
 * uses to decide whether to link it (websiteHref), so javascript:, data:, relative paths and
 * bare words are refused when saved instead of being stored and silently hidden.
 */
const organisationWebsite = z
  .string()
  .trim()
  .max(200)
  .refine((value) => value === "" || websiteHref(value) !== null, { message: WEBSITE_FIELD_MESSAGE });

/** The message for a failed organisation save: names the website when that is the field at fault. */
export function organisationIssueMessage(error: z.ZodError, fallback: string): string {
  const onlyWebsite = error.issues.length > 0 && error.issues.every((issue) => issue.path[0] === "website");
  return onlyWebsite ? WEBSITE_FIELD_MESSAGE : fallback;
}

export const organisationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  tagline: z.string().trim().max(180),
  about: z.string().trim().max(4000),
  type: z.enum(organisationTypes),
  industry: z.string().trim().max(80),
  city: z.string().trim().max(80),
  locality: z.string().trim().max(80),
  foundedYear: z.string().trim().max(4),
  website: organisationWebsite,
  publicPhone: z.string().trim().max(60).optional(),
  publicEmail: z.string().trim().max(120).optional(),
  officeLocality: z.string().trim().max(80).optional(),
  serviceAreas: z.string().trim().max(400).optional(),
  teamSizeLabel: z.string().trim().max(40).optional(),
  state: z.string().trim().max(80).optional(),
  passportKind: z.enum(["service_brand", "product_brand", "other"]).optional(),
});

export const orgServiceSchema = z.object({
  organisationId: z.string().uuid(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000),
  locations: z.string().trim().max(400),
  pricingModel: z.string().trim().max(80),
});

export const orgCredentialSchema = z.object({
  organisationId: z.string().uuid(),
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
});

export const jobPostSchema = z.object({
  organisationId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  city: z.string().trim().max(80),
  employmentType: z.enum(["permanent", "contract", "part_time", "temporary", "internship"]),
  experienceLabel: z.string().trim().max(80),
  salaryLabel: z.string().trim().max(80),
  skills: z.string().trim().max(400),
  description: z.string().trim().max(4000),
  responsibilities: z.string().trim().max(2000).optional(),
  requirements: z.string().trim().max(2000).optional(),
  easyApply: z.boolean().optional(),
  jobId: z.string().uuid().optional(),
});

export const gigPostSchema = z.object({
  organisationId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  siteName: z.string().trim().max(120),
  trade: z.string().trim().max(80),
  shiftLabel: z.string().trim().max(80),
  payLabel: z.string().trim().max(80),
  startLabel: z.string().trim().max(80),
  seats: z.string().trim().max(4),
  duration: z.enum(["4_hours", "1_shift", "1_day", "3_days", "1_week", "project"]),
  description: z.string().trim().max(2000),
  projectId: z.string().uuid().optional().or(z.literal("")),
  distanceKm: z.string().trim().max(8).optional(),
  gigId: z.string().uuid().optional(),
});

export const recommendationSchema = z.object({
  toProfileId: z.string().uuid(),
  relationship: z.string().trim().max(80),
  body: z.string().trim().min(8).max(1000),
});

export const applicationStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["submitted", "reviewing", "shortlisted", "interview", "accepted", "rejected", "withdrawn", "hired"]),
});

export const orgMemberSchema = z.object({
  organisationId: z.string().uuid(),
  handle: z.string().trim().min(2).max(80),
  roleTitle: z.string().trim().max(80),
  department: z.string().trim().max(80),
  orgRole: z.enum(["admin", "recruiter", "member"]),
  visibility: z.enum(["public", "private"]),
});

export const reviewSchema = z.object({
  organisationId: z.string().uuid(),
  rating: z.number().min(1).max(5),
  body: z.string().trim().min(8).max(1000),
  relationship: z.enum(["verified_client", "verified_employer"]),
  projectId: z.string().uuid().optional(),
});

export const recommendationRequestSchema = z.object({
  toProfileId: z.string().uuid(),
});
