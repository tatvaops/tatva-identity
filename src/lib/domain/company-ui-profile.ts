import type { GigPost, JobPost, OrgCredential, Organisation } from "@/lib/types/identity";
import { standardCategoryId } from "@/lib/domain/org-config";

/*
 * Pure helpers for the company / organisation profile UI. Everything here derives from
 * data the page already loads: no invented metrics, no scores.
 */

/* ------------------------------------------------------------------ trust badges */

const TRUST_LABELS: Record<string, string> = {
  registration: "Registered business",
  gst: "GST verified",
  pan: "PAN verified",
  office_address: "Office address verified",
  bank: "Bank verified",
  insurance: "Insurance verified",
  trade_licence: "Trade licence verified",
  clra: "CLRA compliant",
  pf: "PF compliant",
  esi: "ESI compliant",
};

/** Display order: the checks buyers ask about first lead the row. */
const TRUST_ORDER = ["gst", "registration", "pan", "office_address", "bank", "trade_licence", "insurance", "clra", "pf", "esi"];

export type TrustBadge = { key: string; label: string };

function categoryKey(category: string): string {
  return category.trim().toLowerCase().replaceAll(" ", "_");
}

/**
 * Named trust badges for verified credentials only. Known categories get a plain label
 * ("GST verified"); anything else (e.g. ISO 9001) uses the credential's own name.
 */
export function verifiedTrustBadges(credentials: OrgCredential[]): TrustBadge[] {
  const seen = new Set<string>();
  const badges: TrustBadge[] = [];
  for (const credential of credentials) {
    if (credential.verificationState !== "verified") continue;
    // Same matcher as the verification ledger, so "GST registration" earns the standard "GST verified" badge.
    const key = standardCategoryId(credential.category) ?? categoryKey(credential.category);
    const label = TRUST_LABELS[key] ?? credential.name.trim();
    if (!label) continue;
    const dedupe = TRUST_LABELS[key] ? key : `custom:${label.toLowerCase()}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    badges.push({ key: dedupe, label });
  }
  const rank = (badge: TrustBadge) => {
    const index = TRUST_ORDER.indexOf(badge.key);
    return index === -1 ? TRUST_ORDER.length : index;
  };
  return badges.sort((a, b) => rank(a) - rank(b));
}

/** Credentials whose verification lapsed. Shown as a caution, never hidden. */
export function lapsedCredentialCount(credentials: OrgCredential[]): number {
  return credentials.filter((c) => c.verificationState === "expired" || c.verificationState === "revoked").length;
}

/* ------------------------------------------------------------------ completeness */

export type CompletenessSection = "details" | "catalogue" | "projects" | "members";

export const COMPANY_EDIT_ANCHORS: Record<CompletenessSection, string> = {
  details: "company-details",
  catalogue: "company-catalogue",
  projects: "company-projects",
  members: "company-members",
};

export type CompletenessItem = {
  id: string;
  label: string;
  hint: string;
  done: boolean;
  section: CompletenessSection;
  href: string;
};

export type Completeness = {
  items: CompletenessItem[];
  done: number;
  total: number;
  percent: number;
};

function filled(value: string | null | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

/** Owner checklist: each row is a fact visitors look for, with a deep link to fix it. */
export function companyCompleteness(input: {
  org: Pick<
    Organisation,
    | "slug"
    | "logoPath"
    | "tagline"
    | "about"
    | "industry"
    | "city"
    | "foundedYear"
    | "teamSizeLabel"
    | "website"
    | "publicPhone"
    | "publicEmail"
    | "serviceAreas"
  >;
  servicesCount: number;
  credentialsCount: number;
  projectsCount: number;
  peopleCount: number;
  /** The Team page (/companies/<slug>/team), when crew invites are available to this viewer. */
  teamHref?: string | null;
}): Completeness {
  const { org } = input;
  const base = `/companies/${encodeURIComponent(org.slug)}/edit#`;
  const row = (id: string, label: string, hint: string, done: boolean, section: CompletenessSection): CompletenessItem => ({
    id,
    label,
    hint,
    done,
    section,
    href: `${base}${COMPANY_EDIT_ANCHORS[section]}`,
  });
  const items: CompletenessItem[] = [
    row("logo", "Upload a logo", "Makes the organisation recognisable in search and on project pages.", filled(org.logoPath), "details"),
    row("tagline", "Add a one-line tagline", "Shown under the name everywhere the organisation appears.", filled(org.tagline), "details"),
    row("about", "Write an overview", "What you do, for whom, and where. The first thing visitors read.", filled(org.about), "details"),
    row("industry", "Set industry and city", "Used by search and the similar-companies list.", filled(org.industry) && filled(org.city), "details"),
    row("founded", "Add the founded year", "Visitors see how long the organisation has operated.", org.foundedYear != null, "details"),
    row("team", "Add team size", "A range such as 11-50 is enough.", filled(org.teamSizeLabel), "details"),
    row("website", "Link your website", "Opens in a new tab from the contact card.", filled(org.website), "details"),
    row("contact", "Add a public phone or email", "Enables call, email and WhatsApp buttons on the contact card.", filled(org.publicPhone) || filled(org.publicEmail), "details"),
    row("areas", "List service areas", "Cities or regions you cover, comma separated.", org.serviceAreas.length > 0, "details"),
    row("services", "List at least one service", "Buyers can request a specific service from the catalogue.", input.servicesCount > 0, "catalogue"),
    row(
      "credentials",
      "List a business credential",
      "GST, registration or PAN. Shown as not verified until the Tatva team checks it.",
      input.credentialsCount > 0,
      "catalogue",
    ),
    row("projects", "Link a project", "Project pages naming the organisation become proof of work.", input.projectsCount > 0, "projects"),
    input.teamHref
      ? {
          ...row("people", "Invite your crew", "Send a WhatsApp or QR join link, then confirm their roles.", input.peopleCount > 0, "members"),
          href: input.teamHref,
        }
      : row("people", "Show a public team member", "Members who opt in appear on the People tab.", input.peopleCount > 0, "members"),
  ];
  const done = items.filter((item) => item.done).length;
  return { items, done, total: items.length, percent: Math.round((done / items.length) * 100) };
}

/* ------------------------------------------------------------------ contact */

/** The field is free text: when it lists several numbers ("a / b", "a, b"), use the first. */
function firstNumber(phone: string): string {
  return (
    phone
      .split(/[\/,;|\n]/)
      .map((part) => part.trim())
      .find((part) => /\d/.test(part)) ?? ""
  );
}

/**
 * Digits for a dialable number, keeping a leading "+". Uses the first number when several
 * are listed. Null when too short or too long (E.164 allows 15 digits) to dial.
 */
export function dialableNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const trimmed = firstNumber(phone);
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 6 || digits.length > 15) return null;
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}

export function telHref(phone: string | null | undefined): string | null {
  const number = dialableNumber(phone);
  return number ? `tel:${number}` : null;
}

function isIndia(country: string | null | undefined): boolean {
  const value = (country ?? "").trim().toLowerCase();
  return value === "" || value === "india" || value === "in" || value === "ind";
}

/**
 * WhatsApp click-to-chat link. wa.me needs the full international number without "+".
 * Only built when the country code is known: an explicit "+" / "00" prefix, or an Indian
 * mobile (10 digits starting 6-9, optionally with a trunk 0 or a bare 91), which gets 91.
 * Landlines and local numbers from other countries return null rather than a guessed link.
 */
export function whatsappHref(phone: string | null | undefined, country?: string | null, text?: string): string | null {
  if (!phone) return null;
  const trimmed = firstNumber(phone);
  let digits = trimmed.replace(/\D/g, "");
  if (!trimmed.startsWith("+")) {
    if (digits.startsWith("00")) digits = digits.slice(2);
    else if (!isIndia(country)) return null;
    else {
      const local = digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
      if (/^[6-9]\d{9}$/.test(local)) digits = `91${local}`;
      else if (!/^91[6-9]\d{9}$/.test(digits)) return null;
    }
  }
  if (digits.length < 10 || digits.length > 15) return null;
  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${digits}${query}`;
}

export function mailtoHref(email: string | null | undefined, subject?: string): string | null {
  if (!email) return null;
  const value = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return `mailto:${value}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
}

/** Google Maps search URL for a public office address. No coordinates are stored or guessed. */
export function mapsSearchHref(parts: (string | null | undefined)[]): string | null {
  const query = parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .filter((part, index, all) => all.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === index)
    .join(", ");
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Safe external website link: adds https:// when missing, refuses non-http schemes. */
/** A public host name: dot-separated labels ending in a top-level domain ("acme.in"), never "..", an IP or a bare word. */
const PUBLIC_HOST = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])?$/i;

export function websiteHref(url: string | null | undefined): string | null {
  if (!url) return null;
  const value = url.trim();
  if (!value) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!PUBLIC_HOST.test(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function websiteLabel(url: string | null | undefined): string | null {
  const href = websiteHref(url);
  if (!href) return null;
  const parsed = new URL(href);
  const path = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "");
  return `${parsed.hostname.replace(/^www\./, "")}${path}`;
}

/* ------------------------------------------------------------------ openings */

export type Opening = { kind: "job"; item: JobPost } | { kind: "gig"; item: GigPost };

/** A gig with no seats left: still listed, but nobody can apply (its card reads "Full"). */
function isFullGig(opening: Opening): boolean {
  return opening.kind === "gig" && opening.item.seats === 0;
}

/**
 * Open jobs and gigs (not closed, seats left), newest first. Unclosed gigs with zero seats
 * go in `full` so they are never counted as open; closed ones are listed separately.
 */
export function splitOpenings(
  jobs: JobPost[],
  gigs: GigPost[],
): { open: Opening[]; full: Opening[]; closed: Opening[] } {
  const all: Opening[] = [
    ...jobs.map((item) => ({ kind: "job" as const, item })),
    ...gigs.map((item) => ({ kind: "gig" as const, item })),
  ].sort((a, b) => Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt));
  return {
    open: all.filter((opening) => !opening.item.closedAt && !isFullGig(opening)),
    full: all.filter((opening) => !opening.item.closedAt && isFullGig(opening)),
    closed: all.filter((opening) => Boolean(opening.item.closedAt)),
  };
}

/* ------------------------------------------------------------------ share */

export function companyShareLinks(url: string, name: string) {
  const text = `${name} on IDENTITI`;
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text}: ${url}`)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    email: `mailto:?subject=${encodeURIComponent(text)}&body=${encodeURIComponent(url)}`,
  };
}

/* ------------------------------------------------------------------ vendor note */

/** Mirrors the server limits in submitVendorContact. */
export const VENDOR_NOTE_MIN = 8;
export const VENDOR_NOTE_MAX = 2000;

export function vendorNoteState(body: string) {
  const length = body.trim().length;
  return {
    length,
    tooShort: length < VENDOR_NOTE_MIN,
    tooLong: length > VENDOR_NOTE_MAX,
    remaining: VENDOR_NOTE_MAX - length,
    valid: length >= VENDOR_NOTE_MIN && length <= VENDOR_NOTE_MAX,
  };
}

/** Structured prompts the sender can insert; each adds a labelled line, nothing is pre-filled. */
export function vendorNotePrompts(intent: "contact" | "request"): { id: string; label: string; line: string }[] {
  const common = [
    { id: "site", label: "Site location", line: "Site location: " },
    { id: "timeline", label: "Timeline", line: "Timeline: " },
  ];
  if (intent === "request") {
    return [
      { id: "scope", label: "Scope of work", line: "Scope of work: " },
      ...common,
      { id: "quantity", label: "Quantity / size", line: "Quantity or size: " },
      { id: "budget", label: "Budget range", line: "Budget range: " },
    ];
  }
  return [{ id: "topic", label: "What it's about", line: "About: " }, ...common];
}

/** Appends a prompt line on its own line, without duplicating one already present. */
export function appendPromptLine(body: string, line: string): string {
  if (body.split("\n").some((existing) => existing.trim().startsWith(line.trim()))) return body;
  if (!body.trim()) return line;
  return `${body.replace(/\s+$/, "")}\n${line}`;
}

/* ------------------------------------------------------------------ organisation form */

/**
 * Character limits of the organisation form, the same as the save action's
 * schema. The form puts them on its inputs (maxLength) so a field can never be
 * longer than the save accepts. The public phone holds up to 60 characters,
 * enough for two numbers ("98765 43210 / 022 2345 6789").
 */
export const ORGANISATION_FIELD_LIMITS = {
  name: 160,
  tagline: 180,
  about: 4000,
  industry: 80,
  city: 80,
  locality: 80,
  foundedYear: 4,
  website: 200,
  publicPhone: 60,
  publicEmail: 120,
  officeLocality: 80,
  serviceAreas: 400,
  teamSizeLabel: 40,
  state: 80,
} as const;

const ORGANISATION_FIELD_LABELS: Record<string, string> = {
  name: "Organisation name",
  tagline: "Tagline",
  about: "About",
  type: "Type",
  industry: "Industry",
  city: "City",
  locality: "Locality",
  foundedYear: "Founded year",
  website: "Website",
  publicPhone: "Public phone",
  publicEmail: "Public email",
  officeLocality: "Workplace locality",
  serviceAreas: "Service areas",
  teamSizeLabel: "Team size",
  state: "State",
  passportKind: "Public identity",
};

/**
 * The message for the first field an organisation save refused, naming that
 * field ("Tagline is too long: 180 characters at most."). Null for an issue
 * outside the form's fields, so the caller keeps its general message.
 */
export function organisationFieldMessage(issue: { path: ReadonlyArray<PropertyKey>; code: string } | undefined): string | null {
  if (!issue) return null;
  const field = String(issue.path[0] ?? "");
  const label = ORGANISATION_FIELD_LABELS[field];
  if (!label) return null;
  const limit = ORGANISATION_FIELD_LIMITS[field as keyof typeof ORGANISATION_FIELD_LIMITS];
  if (issue.code === "too_big" && limit) return `${label} is too long: ${limit.toLocaleString("en-IN")} characters at most.`;
  if (issue.code === "too_small" && field === "name") return "Add an organisation name of at least 2 characters.";
  if (field === "type" || field === "passportKind") return `Choose a ${label.toLowerCase()} from the list.`;
  return `Check the ${label.toLowerCase()} field.`;
}
