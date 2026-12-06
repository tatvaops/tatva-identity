/** Post types a member can choose in the composer, with their display label. The server rejects anything else. */
export const POST_TYPE_LABEL: Record<string, string> = {
  update: "Professional update",
  project_completion: "Project",
  before_after: "Project",
  hiring: "Hiring",
  gig_requirement: "Gig",
  job_vacancy: "Job",
  certification: "Credential",
  new_employee: "Professional update",
  work_anniversary: "Professional update",
  project_milestone: "Project",
  vendor_completion: "Project",
  case_study: "Project",
  product_service: "Service",
  site_progress: "Project",
  skill_achievement: "Achievement",
};

export function isPostType(value: unknown): value is string {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(POST_TYPE_LABEL, value);
}

export const POST_BODY_MAX = 3000;
