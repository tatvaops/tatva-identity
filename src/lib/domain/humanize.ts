/**
 * Readable labels for stored keys.
 *
 * Enums, kinds and types are stored as machine keys ("procurement_update",
 * "project-update", "openToGigs"). A key must never reach the screen as is: use a
 * caller's own label map first and fall back to humanizeKey for anything the map
 * does not know yet, so a new value reads as words instead of a code.
 *
 *   humanizeKey("procurement_update") // "Procurement update"
 *   humanizeKey("mep_coordination")   // "MEP coordination"
 *   humanizeKey("Execution Update")   // "Execution update"
 */

/** Short trade and platform abbreviations that read wrong in sentence case ("Mep", "Gst"). */
const ACRONYMS: ReadonlySet<string> = new Set([
  "ai",
  "api",
  "bim",
  "boq",
  "cad",
  "ehs",
  "gst",
  "gstin",
  "hse",
  "hvac",
  "id",
  "iso",
  "kyc",
  "mep",
  "otp",
  "pdf",
  "qa",
  "qc",
  "rcc",
  "upi",
  "url",
]);

/**
 * Sentence-case words from a stored key: separators become spaces, camelCase is
 * split, the first letter is capitalised and known abbreviations are upper case.
 * Empty, null and undefined give "" so a caller can fall back with `||`.
 */
export function humanizeKey(key: string | null | undefined): string {
  if (typeof key !== "string") return "";
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-.\s/]+/g, " ")
    .trim()
    .toLowerCase()
    .split(" ")
    .filter(Boolean);
  if (words.length === 0) return "";
  const text = words.map((word) => (ACRONYMS.has(word) ? word.toUpperCase() : word)).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * A label from the caller's map, else the humanised key, else the fallback.
 * Keeps call sites to one line: `labelFor(POST_TYPE_LABELS, post.type)`.
 */
export function labelFor(
  labels: Readonly<Record<string, string>>,
  key: string | null | undefined,
  fallback = "",
): string {
  if (typeof key !== "string" || key.trim() === "") return fallback;
  const known = Object.prototype.hasOwnProperty.call(labels, key) ? labels[key] : undefined;
  return known || humanizeKey(key) || fallback;
}
