/**
 * What the onboarding live preview shows as done or still missing. Counts only
 * details the person has actually entered; nothing is estimated.
 */
export type PreviewInput = {
  fullName: string;
  handle: string;
  headline: string;
  city: string;
  professionalTitle: string;
  specialisation: string;
  skill: string;
  service: string;
  role: string;
  projectName: string;
  photoSaved: boolean;
};

/** Statuses that say the person is taking work. Everything else, known or not, is shown as not open. */
const OPEN_AVAILABILITY = new Set(["open_to_opportunities", "open_to_jobs", "open_to_gigs", "available_immediately"]);

export function availabilityIsOpen(status: string | null | undefined) {
  return Boolean(status && OPEN_AVAILABILITY.has(status));
}

export type PreviewItem = { key: string; label: string; done: boolean };

const filled = (value: string, min = 2) => value.trim().length >= min;

export function previewChecklist(input: PreviewInput): PreviewItem[] {
  return [
    { key: "name", label: "Name", done: filled(input.fullName) },
    { key: "handle", label: "Public handle", done: filled(input.handle, 3) },
    { key: "headline", label: "Headline", done: filled(input.headline) },
    { key: "location", label: "City", done: filled(input.city) },
    { key: "craft", label: "Title or specialisation", done: Boolean(input.professionalTitle) || filled(input.specialisation) },
    { key: "skill", label: "A skill or service", done: filled(input.skill) || filled(input.service) },
    { key: "photo", label: "Photo", done: input.photoSaved },
    { key: "experience", label: "A role you held", done: filled(input.role) },
    { key: "project", label: "A delivered project", done: filled(input.projectName) },
  ];
}

export function previewProgress(items: PreviewItem[]) {
  const done = items.filter((item) => item.done).length;
  return { done, total: items.length, percent: items.length ? Math.round((done / items.length) * 100) : 0 };
}
