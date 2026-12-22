/**
 * Escaping helpers for the job distribution feeds (/feeds/*). Pure.
 *
 * Every value in a feed comes from text an employer typed, so each one is
 * treated as hostile: it is stripped of characters XML 1.0 cannot carry and
 * then either entity-escaped or wrapped in CDATA.
 */

/**
 * Anything outside the XML 1.0 `Char` production: C0 controls other than tab,
 * line feed and carriage return, lone surrogates, U+FFFE and U+FFFF. A single
 * one of these makes the whole document not well-formed.
 */
const INVALID_XML_CHARS = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

export function stripInvalidXmlChars(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(INVALID_XML_CHARS, "");
}

/** Text for element content or an attribute value. */
export function escapeXml(value: string | null | undefined): string {
  return stripInvalidXmlChars(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Text for an HTML fragment (the item bodies, which sit inside CDATA and are
 * parsed as HTML by readers and job boards). Numeric references for the
 * quotes: "&apos;" is an XML entity that HTML 4 parsers show literally.
 */
export function escapeHtml(value: string | null | undefined): string {
  return stripInvalidXmlChars(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&#34;")
    .replace(/'/g, "&#39;");
}

/**
 * A CDATA section. The only sequence that can end one is "]]>", so each
 * occurrence is split across two sections: "]]" closes the first and ">"
 * opens the next.
 */
export function cdata(value: string | null | undefined): string {
  return `<![CDATA[${stripInvalidXmlChars(value).split("]]>").join("]]]]><![CDATA[>")}]]>`;
}

/** `<name>escaped text</name>` */
export function textElement(name: string, value: string): string {
  return `<${name}>${escapeXml(value)}</${name}>`;
}

/** `<name><![CDATA[text]]></name>` */
export function cdataElement(name: string, value: string): string {
  return `<${name}>${cdata(value)}</${name}>`;
}

/** One line of trimmed text with runs of whitespace collapsed; "" for nothing. */
export function singleLine(value: string | null | undefined): string {
  return stripInvalidXmlChars(value).replace(/\s+/g, " ").trim();
}

/** Multi-line text: unified line endings, trimmed lines, at most one blank line in a row. */
export function tidyText(value: string | null | undefined): string {
  return stripInvalidXmlChars(value)
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** RFC 822 date as RSS 2.0 and the Indeed feed expect, e.g. "Mon, 14 Dec 2026 08:30:00 GMT". */
export function rfc822(date: Date): string {
  return date.toUTCString();
}
