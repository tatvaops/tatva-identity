import { passportEditHref } from "@/lib/domain/passport-links";
import type { PublicProfile } from "@/lib/types/identity";

/**
 * Owner-only profile checklist. Every item is a real field or a real count:
 * the percentage is simply "items filled / items on the list", never a hidden score.
 */

export type CompletenessItemId =
  | "photo"
  | "headline"
  | "about"
  | "location"
  | "skills"
  | "experience"
  | "projects"
  | "credentials"
  | "education"
  | "references"
  | "languages"
  | "cover";

export type CompletenessItem = {
  id: CompletenessItemId;
  label: string;
  /** Button text for the next best step. */
  cta: string;
  /** Short reason, shown with the next best step. */
  why: string;
  /** Where the owner fixes it. */
  href: string;
  done: boolean;
};

export type CompletenessInput = {
  profile: Pick<PublicProfile, "avatarPath" | "coverPath" | "headline" | "about" | "city" | "languages">;
  skillCount: number;
  experienceCount: number;
  projectCount: number;
  credentialCount: number;
  educationCount: number;
  recommendationCount: number;
  /** Items this profile type has no data for; dropped from both the list and the total. */
  omit?: CompletenessItemId[];
  /** Wording and editor link for an item whose count comes from a different field (e.g. work photos). */
  overrides?: Partial<Record<CompletenessItemId, Partial<Pick<CompletenessItem, "label" | "cta" | "why" | "href">>>>;
};

export type CompletenessResult = {
  items: CompletenessItem[];
  done: number;
  total: number;
  /** Whole-number share of the checklist that is filled, 0–100. */
  percent: number;
  /** Highest-priority unfilled item, or null when everything is filled. */
  next: CompletenessItem | null;
  remaining: CompletenessItem[];
};

function filled(value: string | null | undefined) {
  return Boolean(value && value.trim().length > 0);
}

/** Items are listed in priority order: the first unfilled one is the next best step. */
export function profileCompleteness(input: CompletenessInput): CompletenessResult {
  const { profile } = input;
  const all: CompletenessItem[] = [
    {
      id: "photo",
      cta: "Add a photo",
      label: "Profile photograph",
      why: "A face makes your profile recognisable on site and in hiring.",
      href: passportEditHref("photo"),
      done: filled(profile.avatarPath),
    },
    {
      id: "headline",
      cta: "Write a headline",
      label: "Professional headline",
      why: "The headline is the first answer to “what can they do?”",
      href: passportEditHref("about"),
      done: filled(profile.headline),
    },
    {
      id: "about",
      cta: "Write a summary",
      label: "Professional summary",
      why: "Two or three lines on the work you lead help people read the rest.",
      href: passportEditHref("about"),
      done: filled(profile.about),
    },
    {
      id: "location",
      cta: "Add your location",
      label: "Where you work",
      why: "Location is how the network finds people who can actually show up.",
      href: passportEditHref("availability"),
      done: filled(profile.city),
    },
    {
      id: "skills",
      cta: "Add skills",
      label: "Skills",
      why: "Skills are how discovery matches you to work.",
      href: passportEditHref("skill"),
      done: input.skillCount > 0,
    },
    {
      id: "experience",
      cta: "Add a role",
      label: "A role you have held",
      why: "Experience shows what you have delivered, not only what you claim.",
      href: passportEditHref("experience"),
      done: input.experienceCount > 0,
    },
    {
      id: "projects",
      cta: "Add a project",
      label: "A project",
      why: "Projects are evidence. A profile without work is only a claim.",
      href: passportEditHref("project"),
      done: input.projectCount > 0,
    },
    {
      id: "credentials",
      cta: "Add a credential",
      label: "A certification or training record",
      why: "Credentials back up trade, safety and professional claims.",
      href: passportEditHref("certification"),
      done: input.credentialCount > 0,
    },
    {
      id: "references",
      cta: "Ask for a recommendation",
      label: "A peer recommendation",
      why: "A colleague's words carry more weight than your own.",
      href: "/passport?section=references",
      done: input.recommendationCount > 0,
    },
    {
      id: "education",
      cta: "Add education",
      label: "Education or training",
      why: "Formal and on-the-job training both count.",
      href: passportEditHref("education"),
      done: input.educationCount > 0,
    },
    {
      id: "languages",
      cta: "Add languages",
      label: "Languages you work in",
      why: "Site teams and clients look for a shared language.",
      href: passportEditHref("about"),
      done: profile.languages.some((language) => filled(language)),
    },
    {
      id: "cover",
      cta: "Add a cover image",
      label: "Cover image",
      why: "A photo of your work sets the scene above your name.",
      href: passportEditHref("photo"),
      done: filled(profile.coverPath),
    },
  ];
  const omit = new Set(input.omit ?? []);
  const items = all
    .filter((item) => !omit.has(item.id))
    .map((item) => ({ ...item, ...input.overrides?.[item.id] }));
  const done = items.filter((item) => item.done).length;
  const remaining = items.filter((item) => !item.done);
  return {
    items,
    done,
    total: items.length,
    percent: items.length > 0 ? Math.round((done / items.length) * 100) : 0,
    next: remaining[0] ?? null,
    remaining,
  };
}
