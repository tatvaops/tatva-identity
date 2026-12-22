/**
 * Turn scanned or typed text into a passport handle for the site gate check.
 *
 * A QR code can hold anything. The gate screen never opens what it scanned: it
 * only accepts a passport or profile link on one of this site's own hosts (or
 * a bare handle), pulls the handle out, and the caller navigates to
 * /verify/<handle> on this site. Everything else is refused with a reason.
 *
 * Passport QR codes encode `<origin>/passport/<handle>` (see
 * src/features/passport/public-passport.tsx). Profile links are accepted too
 * because people share those as well.
 */

export type ScanResult =
  | { ok: true; handle: string }
  | { ok: false; reason: ScanRejection };

export type ScanRejection =
  /** Nothing was scanned or typed. */
  | "empty"
  /** A link (or other URI) that is not on this site. */
  | "other_site"
  /** A /passport/<handle> link on a host this site does not recognise as its own. */
  | "passport_on_unknown_host"
  /** A link on this site that is not a person's passport or profile. */
  | "not_a_passport"
  /** Text that is neither a link nor a possible handle. */
  | "not_a_handle";

/** Same shape the public badge and embed routes accept. */
const HANDLE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
/** `scheme://...`: a hierarchical URI. */
const HAS_AUTHORITY_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
/** `scheme:...` without `//`, e.g. javascript:, tel:, WIFI:. */
const HAS_BARE_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
/** `host:port` typed without a scheme, e.g. localhost:3100/passport/x. Not a URI scheme. */
const HOST_WITH_PORT = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?:\d{1,5}(\/|$)/i;

/**
 * The text as something `new URL` can parse, or null for a non-web URI.
 * Text without a scheme (a pasted host/path, with or without a port) is read
 * as https.
 */
function asWebUrlText(text: string): string | null {
  if (HAS_AUTHORITY_SCHEME.test(text)) return text;
  if (HOST_WITH_PORT.test(text)) return `https://${text}`;
  if (HAS_BARE_SCHEME.test(text)) return null;
  return `https://${text}`;
}

/** www and the bare domain are the same site. */
function canonicalHost(host: string): string {
  const lower = host.toLowerCase();
  return lower.startsWith("www.") ? lower.slice(4) : lower;
}

/** First path segments under which the next segment is a person's handle. */
const PERSON_SECTIONS = new Set(["passport", "professionals", "gig-workers", "people", "verify"]);

/** Static pages that sit where a handle would be. */
const NOT_HANDLES = new Set(["documents"]);

/**
 * A path typed or pasted without a host: "/passport/ravi-kumar" or
 * "passport/ravi-kumar", the tail of a passport link. Only the fixed person
 * sections match, so a host ("evil.example/x") never does.
 */
const SITE_RELATIVE_PERSON_PATH = /^\/?(passport|professionals|gig-workers|people|verify)\/([^/?#]+)\/?$/i;

export function isGateHandle(value: string): boolean {
  return HANDLE.test(value) && !NOT_HANDLES.has(value.toLowerCase());
}

function hostOf(origin: string): string | null {
  const text = asWebUrlText(origin.trim());
  if (!text) return null;
  try {
    const host = new URL(text).host;
    return host ? canonicalHost(host) : null;
  } catch {
    return null;
  }
}

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function fromUrl(text: string, allowedOrigins: readonly string[]): ScanResult {
  const urlText = asWebUrlText(text);
  if (!urlText) return { ok: false, reason: "other_site" };
  let url: URL;
  try {
    url = new URL(urlText);
  } catch {
    return { ok: false, reason: "not_a_handle" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, reason: "other_site" };
  if (url.username || url.password) return { ok: false, reason: "other_site" };
  const allowed = new Set(allowedOrigins.map(hostOf).filter((host): host is string => Boolean(host)));
  const segments = url.pathname.split("/").filter(Boolean);
  if (!allowed.has(canonicalHost(url.host))) {
    // Never opened and never trusted. If it has the shape of a passport link
    // (an old domain or an alias this deployment does not list), the guard is
    // told to type the handle, which is then checked on this site only.
    const passportShaped = segments.length === 2 && segments[0] === "passport" && isGateHandle(safeDecode(segments[1]!) ?? "");
    return { ok: false, reason: passportShaped ? "passport_on_unknown_host" : "other_site" };
  }

  const candidate =
    segments.length === 2 && PERSON_SECTIONS.has(segments[0]!)
      ? segments[1]!
      : segments.length === 3 && segments[0] === "embed" && segments[1] === "person"
        ? segments[2]!
        : null;
  const handle = candidate === null ? null : safeDecode(candidate);
  if (!handle || !isGateHandle(handle)) return { ok: false, reason: "not_a_passport" };
  return { ok: true, handle };
}

/**
 * @param raw scanned QR text or what the guard typed
 * @param allowedOrigins this site's own origins (or hosts); only the host is compared,
 *   and www.<domain> is treated as the same site as <domain>
 */
export function extractPassportHandle(raw: string | null | undefined, allowedOrigins: readonly string[]): ScanResult {
  const text = (raw ?? "").trim();
  if (!text) return { ok: false, reason: "empty" };
  if (text.length > 2048) return { ok: false, reason: "not_a_handle" };
  if (/\s/.test(text)) return { ok: false, reason: "not_a_handle" };
  // The tail of a passport link, with no host. Nothing is opened: only the handle is read.
  const relative = SITE_RELATIVE_PERSON_PATH.exec(text);
  if (relative) {
    const handle = safeDecode(relative[2]!)?.toLowerCase() ?? "";
    return isGateHandle(handle) ? { ok: true, handle } : { ok: false, reason: "not_a_passport" };
  }
  if (HAS_BARE_SCHEME.test(text) || text.includes("/")) return fromUrl(text, allowedOrigins);

  // A bare handle. Phones capitalise the first letter, and people type the @.
  const handle = text.replace(/^@/, "").toLowerCase();
  if (!isGateHandle(handle)) return { ok: false, reason: "not_a_handle" };
  return { ok: true, handle };
}

/**
 * Extra own hosts from configuration (comma or space separated), for a www
 * host, a previous domain or a deployment alias that printed QR codes may
 * carry. Entries that are not a plain host or web origin are dropped.
 */
export function parseOwnHosts(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split(/[\s,]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0 && entry.length <= 255 && hostOf(entry) !== null);
}

/** Where a recognised handle is checked. Always a path on this site. */
export function gateResultPath(handle: string): string {
  return `/verify/${encodeURIComponent(handle)}`;
}

/** Plain-language message for a refused scan or entry. */
export function scanRejectionMessage(reason: ScanRejection, source: "scan" | "typed"): string {
  switch (reason) {
    case "empty":
      return "Enter the handle printed under the passport QR code.";
    case "other_site":
      return source === "scan"
        ? "This is not an IDENTITI passport code. It was not opened."
        : "This is not an IDENTITI passport link, so it was not opened. Type only the handle, the name after /passport/.";
    case "passport_on_unknown_host":
      return source === "scan"
        ? "This code is not from this IDENTITI site, so it was not opened. Type the handle printed under the code to check it here."
        : "This link is not from this IDENTITI site, so it was not opened. Type only the handle, the name after /passport/.";
    case "not_a_passport":
      return "This IDENTITI link is not a person's passport. Scan the QR code on their passport.";
    case "not_a_handle":
      return source === "scan"
        ? "This is not an IDENTITI passport code. It was not opened."
        : "That does not look like a passport handle. Use letters, numbers and hyphens, for example ravi-kumar.";
  }
}
