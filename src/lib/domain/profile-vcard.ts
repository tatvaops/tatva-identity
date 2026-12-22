/**
 * vCard 3.0 builder for the public profile "Save contact" action.
 * Only fields that are already public on the profile page go in: no email, no phone.
 */

export type VCardInput = {
  fullName: string;
  headline?: string | null;
  organisation?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  profileUrl: string;
  website?: string | null;
};

/** Escape a vCard text value (RFC 6350 §3.4): backslash, comma, semicolon and newlines. */
export function escapeVCardText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

const encoder = new TextEncoder();

/** Fold a content line at 75 octets without splitting a multi-byte character. */
export function foldVCardLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const chunks: string[] = [];
  let chunk = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    const limit = chunks.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      chunks.push(chunk);
      chunk = "";
      bytes = 0;
    }
    chunk += char;
    bytes += size;
  }
  if (chunk) chunks.push(chunk);
  return chunks.join("\r\n ");
}

function splitName(fullName: string): { family: string; given: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { family: "", given: parts[0] ?? "" };
  return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(" ") };
}

/**
 * A URL that is safe to write as a vCard value, or null. URL lines are not
 * text-escaped, so anything that could start a new content line is refused:
 * the value must contain no whitespace or control characters, parse as an
 * http(s) URL with a host, and is written in its normalised form.
 */
export function safeVCardUrl(value: string | null | undefined): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || trimmed.length > 2000) return null;
  if (/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(trimmed)) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname) return null;
  const text = url.toString();
  return /[\s\u0000-\u001f\u007f]/.test(text) ? null : text;
}

export function buildVCard(input: VCardInput): string {
  const name = input.fullName.trim() || "Professional";
  const { family, given } = splitName(name);
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${escapeVCardText(family)};${escapeVCardText(given)};;;`, `FN:${escapeVCardText(name)}`];
  if (input.headline?.trim()) lines.push(`TITLE:${escapeVCardText(input.headline.trim())}`);
  if (input.organisation?.trim()) lines.push(`ORG:${escapeVCardText(input.organisation.trim())}`);
  if (input.city || input.state || input.country) {
    const adr = ["", "", "", input.city ?? "", input.state ?? "", "", input.country ?? ""].map((part) => escapeVCardText(part.trim()));
    lines.push(`ADR;TYPE=WORK:${adr.join(";")}`);
  }
  const profileUrl = safeVCardUrl(input.profileUrl);
  if (profileUrl) lines.push(`URL:${profileUrl}`);
  const website = safeVCardUrl(input.website);
  if (website && website !== profileUrl) lines.push(`URL;TYPE=WORK:${website}`);
  lines.push(`NOTE:${escapeVCardText("IDENTITI professional profile")}`);
  lines.push("END:VCARD");
  return `${lines.map(foldVCardLine).join("\r\n")}\r\n`;
}

/** "asha-rao.vcf" — ASCII-only so every OS keeps the file name. */
export function vCardFileName(fullName: string): string {
  const slug = fullName
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "contact"}.vcf`;
}
