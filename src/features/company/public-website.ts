import { websiteHref, websiteLabel } from "@/lib/domain/company-ui-profile";

/**
 * Top-level domains and hosts reserved for documentation and testing (RFC 2606, RFC 6761).
 * A website on one of these can never resolve, so it is a placeholder, not a contact fact.
 */
const RESERVED_TLDS = new Set(["invalid", "example", "test", "localhost", "local"]);
const RESERVED_HOSTS = new Set(["example.com", "example.net", "example.org"]);

function isReservedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  const tld = host.slice(host.lastIndexOf(".") + 1);
  if (RESERVED_TLDS.has(tld)) return true;
  return [...RESERVED_HOSTS].some((reserved) => host === reserved || host.endsWith(`.${reserved}`));
}

/**
 * External website link that is safe and real enough to show as a contact fact:
 * http(s) only (see websiteHref), and never a reserved placeholder host such as
 * example.invalid. Returns null when the link should be left out.
 */
export function publicWebsiteHref(url: string | null | undefined): string | null {
  const href = websiteHref(url);
  if (!href) return null;
  return isReservedHost(new URL(href).hostname) ? null : href;
}

/** Display text for publicWebsiteHref ("acme.in/contact"); null when the link is left out. */
export function publicWebsiteLabel(url: string | null | undefined): string | null {
  return publicWebsiteHref(url) ? websiteLabel(url) : null;
}
