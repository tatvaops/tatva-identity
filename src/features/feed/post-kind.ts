import { humanizeKey } from "@/lib/domain/humanize";

/**
 * The small chip at the top of a post that says what kind of post it is ("Site progress",
 * "Hiring"). Pure, so the mapping is tested without React.
 *
 * Colour follows the product's chip meanings: brand for openings (something a reader can act
 * on), neutral for everything else. Never the verified green: a post is the author's own
 * claim, so a "Credential" post must not look like a completed check.
 */

export type PostKindIcon =
  | "award"
  | "book"
  | "briefcase"
  | "calendar"
  | "columns"
  | "flag"
  | "folder-check"
  | "hard-hat"
  | "megaphone"
  | "package-check"
  | "store"
  | "trophy"
  | "user-plus"
  | "wrench";

export type PostKindTone = "brand" | "neutral";

export type PostKind = Readonly<{ label: string; icon: PostKindIcon | null; tone: PostKindTone }>;

const KINDS: ReadonlyMap<string, PostKind> = new Map<string, PostKind>([
  ["hiring", { label: "Hiring", icon: "briefcase", tone: "brand" }],
  ["job_vacancy", { label: "Job opening", icon: "briefcase", tone: "brand" }],
  ["gig_requirement", { label: "Gig", icon: "wrench", tone: "brand" }],
  ["site_progress", { label: "Site progress", icon: "hard-hat", tone: "neutral" }],
  ["project_completion", { label: "Project completion", icon: "folder-check", tone: "neutral" }],
  ["project_milestone", { label: "Project update", icon: "flag", tone: "neutral" }],
  ["project_update", { label: "Project update", icon: "flag", tone: "neutral" }],
  ["before_after", { label: "Before and after", icon: "columns", tone: "neutral" }],
  ["case_study", { label: "Case study", icon: "book", tone: "neutral" }],
  ["vendor_completion", { label: "Vendor completion", icon: "package-check", tone: "neutral" }],
  ["certification", { label: "Credential", icon: "award", tone: "neutral" }],
  ["skill_achievement", { label: "Achievement", icon: "trophy", tone: "neutral" }],
  ["product_service", { label: "Service", icon: "store", tone: "neutral" }],
  ["announcement", { label: "Announcement", icon: "megaphone", tone: "neutral" }],
  ["new_employee", { label: "New team member", icon: "user-plus", tone: "neutral" }],
  ["work_anniversary", { label: "Work anniversary", icon: "calendar", tone: "neutral" }],
]);

/** Plain updates carry no chip: the chip marks posts that are something more specific. */
const PLAIN: ReadonlySet<string> = new Set(["", "update", "professional_update"]);

/**
 * The chip for a stored post type, or null for a plain update. A type this list does not know
 * yet (an older or newer record) reads as words, never as a raw key.
 */
export function postKind(postType: string | null | undefined): PostKind | null {
  const key = typeof postType === "string" ? postType.trim().toLowerCase() : "";
  if (PLAIN.has(key)) return null;
  const known = KINDS.get(key);
  if (known) return known;
  const label = humanizeKey(key);
  return label ? { label, icon: null, tone: "neutral" } : null;
}
