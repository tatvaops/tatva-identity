import { PASSPORT_EDITORS, type PassportEditor } from "@/lib/domain/passport-links";

/**
 * Opening a passport edit window from anywhere on the page.
 *
 * Every window is rendered once per page by ProfileSectionEdit (src/features/profile/profile-edit.tsx),
 * with or without its own button, and listens for this event. A link elsewhere on the page asks it to
 * open instead of loading the page again; when no window of that kind is on the page, the link is
 * followed and `?edit=<kind>` opens the window on the page that renders it.
 *
 * Kept in this small module so pages that only link to a window never load the edit forms.
 */

export const OPEN_EDITOR_EVENT = "passport:open-editor";

export type OpenEditorDetail = { kind: PassportEditor; handled: boolean };

const EDITORS: ReadonlySet<string> = new Set<string>(PASSPORT_EDITORS);

/** Opens the window of `kind` when this page renders one. False when it does not. */
export function openSectionEditor(kind: PassportEditor): boolean {
  if (typeof window === "undefined") return false;
  const event = new CustomEvent<OpenEditorDetail>(OPEN_EDITOR_EVENT, { detail: { kind, handled: false } });
  window.dispatchEvent(event);
  return event.detail.handled;
}

/** The window a `?edit=<kind>` link opens, or null for any other link. */
export function editorFromHref(href: string): PassportEditor | null {
  const query = href.split("#")[0]?.split("?")[1];
  if (!query) return null;
  const value = new URLSearchParams(query).get("edit");
  return value && EDITORS.has(value) ? (value as PassportEditor) : null;
}
