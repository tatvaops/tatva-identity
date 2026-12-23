import { isDemoRecordId } from "@/lib/domain/demo";
import { handleIsGenerated } from "@/lib/domain/onboarding";

/**
 * Public handles, safe to print.
 *
 * Every new account gets a machine handle such as `u-1111aaaa2222` until its
 * owner chooses a public link. That handle is an internal id: it must never be
 * printed as "@u-1111…" or "/passport/u-1111…". Callers ask here first and say
 * "your public passport" (or offer "Choose your public link") when there is no
 * chosen handle.
 */

/** The wording to use where a chosen handle would otherwise be printed. */
export const PUBLIC_HANDLE_FALLBACK = "your public passport";

/**
 * The chosen handle without a leading "@", or null when there is none: missing,
 * blank, or still the generated `u-…` signup handle.
 */
export function publicHandle(handle: string | null | undefined): string | null {
  if (typeof handle !== "string") return null;
  const cleaned = handle.trim().replace(/^@+/, "").trim().toLowerCase();
  if (!cleaned || handleIsGenerated(cleaned)) return null;
  return cleaned;
}

/** "@ananya-rao" for a chosen handle; null for a generated, blank or missing one. */
export function publicHandleLabel(handle: string | null | undefined): string | null {
  const chosen = publicHandle(handle);
  return chosen ? `@${chosen}` : null;
}

/**
 * The handle printed beside a person's name: publicHandleLabel, or null for a demonstration
 * record, whose seeded handle ("seed-…") is how the sample data was made, not one a person chose.
 * Keyed on the record id, not the handle, so a live member's own handle always prints. Links
 * keep using publicHandle.
 */
export function personHandleLabel(id: string | null | undefined, handle: string | null | undefined): string | null {
  return isDemoRecordId(id) ? null : publicHandleLabel(handle);
}

/** True once the owner has chosen a public handle. */
export function hasChosenHandle(handle: string | null | undefined): boolean {
  return publicHandle(handle) !== null;
}
