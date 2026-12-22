/**
 * Edit windows of the passport workspace, as named in `?edit=`. A link built here opens the
 * window itself, so "Add a photo" lands on the upload and not on a page that only mentions it.
 */
export const PASSPORT_EDITORS = [
  "about",
  "photo",
  "verification",
  "experience",
  "skill",
  "service",
  "project",
  "certification",
  "education",
  "availability",
  "evidence",
  "skillFact",
] as const;

export type PassportEditor = (typeof PASSPORT_EDITORS)[number];

/** The workspace section that renders each window. */
export const PASSPORT_EDITOR_SECTION: Record<PassportEditor, string> = {
  about: "identity",
  photo: "identity",
  verification: "identity",
  experience: "employment",
  skill: "skills",
  service: "services",
  project: "projects",
  certification: "credentials",
  education: "education",
  availability: "availability",
  evidence: "evidence",
  skillFact: "evidence",
};

export function passportSectionHref(section: string): string {
  return `/passport?section=${section}`;
}

export function passportEditHref(editor: PassportEditor): string {
  return `${passportSectionHref(PASSPORT_EDITOR_SECTION[editor])}&edit=${editor}`;
}

/**
 * Where each passport-strength item is filled in. Identity needs a name and a photograph, so it
 * opens the section that holds both; references are asked for on the section itself.
 */
const ITEM: Record<string, { section: string; editor: PassportEditor | null }> = {
  identity: { section: "identity", editor: null },
  headline: { section: "identity", editor: "about" },
  location: { section: "availability", editor: "availability" },
  employment: { section: "employment", editor: "experience" },
  skills: { section: "skills", editor: "skill" },
  projects: { section: "projects", editor: "project" },
  credentials: { section: "credentials", editor: "certification" },
  education: { section: "education", editor: "education" },
  references: { section: "references", editor: null },
};

/** A missing item opens its edit window; a finished one opens the section that lists it. */
export function passportItemHref(item: { id: string; complete?: boolean }): string {
  const target = ITEM[item.id];
  if (!target) return "/passport";
  return target.editor && !item.complete ? passportEditHref(target.editor) : passportSectionHref(target.section);
}
