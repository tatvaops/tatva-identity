/**
 * The member shell's map: which chrome a route gets, which tab or link is current, and where
 * each destination leads. Pure (no React, no Next), so the shell, the pages that lay themselves
 * out around it (an open chat, the onboarding wizard) and the unit tests share one source.
 */
import { isGigOccupation, personPublicHref } from "@/lib/domain/identiti-routes";
import { passportEditHref } from "@/lib/domain/passport-links";
import type { OccupationMode } from "@/lib/types/identity";

/* ------------------------------------------------------------------------------------------ */
/* Switches                                                                                    */
/* ------------------------------------------------------------------------------------------ */

/** This shell (registry area "discovery"). Off: the previous header, phone bar and footer. */
export const MEMBER_NAV_FEATURE = "discovery-member-nav";
/** The notification preview under the desktop bell. Off: the bell links to /notifications. */
export const BELL_PREVIEW_FEATURE = "messaging-bell-preview";
/** The "Choose your public link" callout for members whose handle is still generated. */
export const HANDLE_NUDGE_FEATURE = "settings-handle-nudge";
/** Existing switches the shell follows: an open chat fills a phone screen; Careers is the one roles board. */
export const IMMERSIVE_THREAD_FEATURE = "messaging-immersive-thread";
export const SINGLE_BOARD_FEATURE = "posting-single-board";
/**
 * The Tatva apps button in the header and the Tatva apps links (footer, phone menu, operations
 * console). Off: none of them. Both shells and the console follow it.
 */
export const TATVA_APPS_LAUNCHER_FEATURE = "discovery-tatva-apps-launcher";
/**
 * The TatvaOps ads: after network pages (see showsShellAd), on the home page and in the
 * operations console. Off: no TatvaOps ad anywhere.
 */
export const TATVAOPS_ADS_FEATURE = "discovery-tatvaops-ads";

/** Set to the member's profile id when they dismiss the public link callout. */
export const HANDLE_NUDGE_COOKIE = "identiti-handle-nudge";
/** The callout comes back after 30 days if the link is still not chosen. */
export const HANDLE_NUDGE_MAX_AGE = 60 * 60 * 24 * 30;

/**
 * An element in the focus bar (onboarding) that the page may portal its own controls into,
 * such as "Step 2 of 7" and "Save and exit". Empty until a page fills it.
 */
export const FOCUS_BAR_SLOT_ID = "shell-focus-slot";

/* ------------------------------------------------------------------------------------------ */
/* Paths                                                                                       */
/* ------------------------------------------------------------------------------------------ */

/** The path alone: no query or fragment, no trailing slash. */
export function normaliseShellPath(pathname: string | null | undefined): string {
  const path = (pathname ?? "").split(/[?#]/)[0] ?? "";
  if (!path.startsWith("/")) return "/";
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

function within(path: string, section: string): boolean {
  return path === section || path.startsWith(`${section}/`);
}

function withinAny(path: string, sections: readonly string[]): boolean {
  return sections.some((section) => within(path, section));
}

/* ------------------------------------------------------------------------------------------ */
/* Chrome modes                                                                                */
/* ------------------------------------------------------------------------------------------ */

/**
 * - site: public directories, profiles and records. Header, phone bar and footer.
 * - app: the member's own pages. Header and phone bar, no marketing footer.
 * - focus: onboarding. A minimal bar; no navigation and no footer.
 * - immersive: an open conversation on a phone (below lg). No header, phone bar or footer;
 *   from lg up the page keeps the app chrome.
 */
export type ChromeMode = "site" | "app" | "focus" | "immersive";

export type ChromeTraits = Readonly<{
  /** full: the site header. focus: the minimal bar. hidden-below-lg: no header on phones and small tablets. */
  header: "full" | "focus" | "hidden-below-lg";
  /** The phone tab bar (below md). */
  bottomBar: boolean;
  /** The site footer. */
  footer: boolean;
  /** The jump menu and its keyboard shortcuts. */
  palette: boolean;
}>;

export const CHROME_TRAITS: Readonly<Record<ChromeMode, ChromeTraits>> = {
  site: { header: "full", bottomBar: true, footer: true, palette: true },
  app: { header: "full", bottomBar: true, footer: false, palette: true },
  focus: { header: "focus", bottomBar: false, footer: false, palette: false },
  immersive: { header: "hidden-below-lg", bottomBar: false, footer: false, palette: true },
};

/** Pages a member is guided through one task at a time. */
const FOCUS_SECTIONS = ["/onboarding"] as const;

/** The member's own workspace. */
const APP_SECTIONS = [
  "/feed",
  "/messages",
  "/enquiries",
  "/notifications",
  "/network",
  "/connections",
  "/followers",
  "/applications",
  "/saved",
  "/insights",
  "/settings",
  "/reports",
  "/graph",
  "/search",
  "/profile",
  "/passport/documents",
] as const;

/** Exact app paths: /passport is the member's editor, /passport/<handle> a public page. */
const APP_EXACT: readonly string[] = ["/passport"];

/** Starting something new: /jobs/create, /companies/new, /forum/new/<type>/<id>. */
const CREATE_PARENTS = new Set(["jobs", "gigs", "companies", "journals", "projects", "forum"]);
const CREATE_SEGMENTS = new Set(["create", "new"]);

/** Staff pages under a public record: /jobs/<id>/edit, /gigs/<id>/applications, /companies/<slug>/team. */
const STAFF_PARENTS = new Set(["jobs", "gigs", "companies", "projects", "journals"]);
const STAFF_LEAVES = new Set(["edit", "applications", "team", "manage"]);

/** The chrome a path gets on its own: focus, app or site. An open chat needs the query too (chromeModeFor). */
export function chromeModeForPath(pathname: string | null | undefined): Exclude<ChromeMode, "immersive"> {
  const path = normaliseShellPath(pathname);
  if (withinAny(path, FOCUS_SECTIONS)) return "focus";
  if (APP_EXACT.includes(path) || withinAny(path, APP_SECTIONS)) return "app";
  const [parent, second, third, ...rest] = path.split("/").filter(Boolean);
  if (parent && second && CREATE_PARENTS.has(parent) && CREATE_SEGMENTS.has(second)) return "app";
  if (parent && third && rest.length === 0 && STAFF_PARENTS.has(parent) && STAFF_LEAVES.has(third)) return "app";
  return "site";
}

/** Anything with URLSearchParams' get(): URLSearchParams, Next's ReadonlyURLSearchParams. */
export type SearchLike = Readonly<{ get(name: string): string | null }> | null | undefined;

/** A conversation id as the inbox accepts it in ?c= (uuid syntax, any version). */
const CONVERSATION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * An open conversation: /messages?c=<conversation id>. Read from the address alone, so the
 * inbox and the shell agree from the first server render, before anything runs in the browser.
 * A ?c= that cannot name a conversation keeps the inbox list and its chrome.
 */
export function isOpenChatRoute(pathname: string | null | undefined, search: SearchLike): boolean {
  if (normaliseShellPath(pathname) !== "/messages") return false;
  const id = search?.get("c")?.trim();
  return Boolean(id && CONVERSATION_ID.test(id));
}

/**
 * The chrome for a route. An open chat is immersive only while the immersive thread is
 * switched on (`immersiveChat`); otherwise the inbox keeps the app chrome around the thread.
 */
export function chromeModeFor(
  pathname: string | null | undefined,
  search: SearchLike,
  immersiveChat = true,
): ChromeMode {
  const mode = chromeModeForPath(pathname);
  if (mode === "app" && immersiveChat && isOpenChatRoute(pathname, search)) return "immersive";
  return mode;
}

/**
 * Where the member callout (choose your public link) may appear: app pages, but not the inbox
 * (its panes are sized to the screen), not settings (where the link is chosen) and not the
 * passport editor (its identity card already asks for the link).
 */
export function showsShellNotice(pathname: string | null | undefined, mode: ChromeMode): boolean {
  if (mode !== "app") return false;
  const path = normaliseShellPath(pathname);
  return path !== "/passport" && !within(path, "/messages") && !within(path, "/settings");
}

/**
 * Where the shell puts the TatvaOps ad after the page: public pages and the member's own pages,
 * but not onboarding (focus mode keeps the member on one task) and not the inbox (its panes are
 * sized to the screen, and an open chat fills a phone screen).
 */
export function showsShellAd(pathname: string | null | undefined): boolean {
  const path = normaliseShellPath(pathname);
  return chromeModeForPath(path) !== "focus" && !within(path, "/messages");
}

/* ------------------------------------------------------------------------------------------ */
/* Member tabs                                                                                 */
/* ------------------------------------------------------------------------------------------ */

export type MemberTabId = "home" | "work" | "inbox" | "network" | "me";

/** Home for a signed-in member: the Today panel over the feed. */
export const MEMBER_HOME_HREF = "/feed";

const WORK_SECTIONS = ["/careers", "/jobs", "/gigs", "/applications"] as const;
const NETWORK_SECTIONS = ["/network", "/connections", "/followers"] as const;
const ME_SECTIONS = ["/passport/documents", "/settings", "/saved", "/insights", "/profile", "/reports"] as const;
const PERSON_BASES = ["/professionals", "/gig-workers", "/people", "/passport"] as const;

/** The member's own public page, under any of the addresses that show it. */
export function isOwnProfilePath(pathname: string | null | undefined, handle: string | null | undefined): boolean {
  if (!handle) return false;
  const path = normaliseShellPath(pathname);
  return PERSON_BASES.some((base) => path === `${base}/${handle}`);
}

/** The tab a member is on, or null on pages that belong to no tab (directories, records). */
export function memberTabFor(pathname: string | null | undefined, ownHandle?: string | null): MemberTabId | null {
  const path = normaliseShellPath(pathname);
  if (within(path, MEMBER_HOME_HREF)) return "home";
  if (within(path, "/messages") || within(path, "/enquiries")) return "inbox";
  if (withinAny(path, NETWORK_SECTIONS)) return "network";
  if (path === "/passport" || withinAny(path, ME_SECTIONS) || isOwnProfilePath(path, ownHandle)) return "me";
  if (withinAny(path, WORK_SECTIONS)) return "work";
  return null;
}

/** Work opens the board for the member's trade: gigs for site and gig workers, roles otherwise. */
export function memberWorkHref(occupationMode: OccupationMode | string | null | undefined, singleBoard = false): string {
  if (isGigOccupation(occupationMode)) return "/gigs";
  return singleBoard ? "/careers" : "/jobs";
}

/** The member's public passport page; onboarding or sign-in while there is none. */
export function ownPassportHref(
  profile: Readonly<{ handle: string; occupationMode: OccupationMode | string | null }> | null | undefined,
  signedIn: boolean,
): string {
  if (profile) return personPublicHref(profile.handle, profile.occupationMode);
  return signedIn ? "/onboarding" : "/auth/sign-in";
}

/* ------------------------------------------------------------------------------------------ */
/* Visitor tabs and links                                                                      */
/* ------------------------------------------------------------------------------------------ */

export type VisitorTabId = "discover" | "people" | "work" | "sign-in";

const PEOPLE_SECTIONS = ["/professionals", "/gig-workers", "/people", "/hire"] as const;
const JOB_SECTIONS = ["/careers", "/jobs", "/gigs"] as const;
const COMPANY_SECTIONS = ["/companies", "/service-brands", "/product-brands", "/services", "/org"] as const;
const PROJECT_SECTIONS = ["/projects", "/journals"] as const;

export function visitorTabFor(pathname: string | null | undefined): VisitorTabId | null {
  const path = normaliseShellPath(pathname);
  if (path === "/") return "discover";
  if (withinAny(path, PEOPLE_SECTIONS)) return "people";
  if (withinAny(path, JOB_SECTIONS)) return "work";
  if (within(path, "/auth")) return "sign-in";
  return null;
}

export type PrimaryLinkId = "people" | "companies" | "projects" | "work";

/** The visitor's four destinations on wider screens: people first, then companies, proof and work. */
export const VISITOR_PRIMARY: readonly Readonly<{ id: PrimaryLinkId; href: string; label: string }>[] = [
  { id: "people", href: "/professionals", label: "People" },
  { id: "companies", href: "/companies", label: "Companies" },
  { id: "projects", href: "/projects", label: "Projects" },
  { id: "work", href: "/careers", label: "Work" },
];

export function primaryLinkFor(pathname: string | null | undefined): PrimaryLinkId | null {
  const path = normaliseShellPath(pathname);
  if (withinAny(path, PEOPLE_SECTIONS)) return "people";
  if (withinAny(path, COMPANY_SECTIONS)) return "companies";
  if (withinAny(path, PROJECT_SECTIONS)) return "projects";
  if (withinAny(path, JOB_SECTIONS)) return "work";
  return null;
}

/** Sign in, then back to the page the visitor was on (home and sign-in pages need no return). */
export function signInHref(pathname: string | null | undefined): string {
  const path = normaliseShellPath(pathname);
  if (path === "/" || within(path, "/auth")) return "/auth/sign-in";
  return `/auth/sign-in?next=${encodeURIComponent(path)}`;
}

/** "Build your passport" for a visitor: sign in, then onboarding (the first sign-in creates the profile). */
export const BUILD_PASSPORT_HREF = "/auth/sign-in?next=/onboarding";

/* ------------------------------------------------------------------------------------------ */
/* Menus                                                                                       */
/* ------------------------------------------------------------------------------------------ */

export type ShellLink = Readonly<{ href: string; label: string }>;
export type ShellLinkGroup = Readonly<{ id: "people" | "companies" | "proof" | "work" | "community"; title: string; links: readonly ShellLink[] }>;

/**
 * Every directory, grouped the way people look for them: people first. The same groups fill
 * the Explore menu, the phone sheets and the footer.
 */
export function exploreGroups(
  options: Readonly<{ hirePages: boolean; singleBoard: boolean; includeFeed: boolean }>,
): ShellLinkGroup[] {
  return [
    {
      id: "people",
      title: "People",
      links: [
        { href: "/professionals", label: "Professionals" },
        { href: "/gig-workers", label: "Gig workers" },
        ...(options.hirePages ? [{ href: "/hire", label: "Hire by trade" }] : []),
      ],
    },
    {
      id: "companies",
      title: "Companies",
      links: [
        { href: "/companies", label: "Companies" },
        { href: "/service-brands", label: "Service brands" },
        { href: "/product-brands", label: "Product brands" },
        { href: "/services", label: "Services" },
      ],
    },
    {
      id: "proof",
      title: "Projects and proof",
      links: [
        { href: "/projects", label: "Projects" },
        { href: "/journals", label: "Site journals" },
        { href: "/trust", label: "How verification works" },
      ],
    },
    {
      id: "work",
      title: "Work",
      links: [
        { href: "/careers", label: "Careers" },
        ...(options.singleBoard ? [] : [{ href: "/jobs", label: "Jobs" }]),
        { href: "/gigs", label: "Gigs" },
      ],
    },
    {
      id: "community",
      title: "Community",
      links: [
        ...(options.includeFeed ? [{ href: "/feed", label: "Feed" }] : []),
        { href: "/forums", label: "Brand forum" },
        { href: "/skills", label: "Skills" },
      ],
    },
  ];
}

export type CreateLinkId = "update" | "photo" | "job" | "gig" | "organisation" | "journal";

/**
 * What a member can start from Post: first what they share as themselves, then what an
 * organisation publishes. Pages check access themselves (a member without an organisation is
 * offered to create one).
 */
export const CREATE_LINKS: readonly (ShellLink & Readonly<{ id: CreateLinkId }>)[] = [
  { id: "update", href: "/feed?compose=1", label: "Share an update" },
  { id: "photo", href: passportEditHref("evidence"), label: "Add a work photo" },
  { id: "journal", href: "/journals/new", label: "Start a site journal" },
  { id: "job", href: "/jobs/create", label: "Post a job" },
  { id: "gig", href: "/gigs/create", label: "Post a gig" },
  { id: "organisation", href: "/companies/new", label: "Create organisation" },
];

/** The Post entries a member shares as themselves; the rest publish for an organisation. */
export const PERSONAL_CREATE_IDS: ReadonlySet<CreateLinkId> = new Set<CreateLinkId>(["update", "photo", "journal"]);

export type ActivityLinkId = "applications" | "saved" | "insights" | "network";

export const ACTIVITY_LINKS: readonly (ShellLink & Readonly<{ id: ActivityLinkId }>)[] = [
  { id: "applications", href: "/applications", label: "Applications" },
  { id: "saved", href: "/saved", label: "Saved" },
  { id: "insights", href: "/insights", label: "Insights" },
  { id: "network", href: "/network", label: "Network" },
];

/* ------------------------------------------------------------------------------------------ */
/* Counts                                                                                      */
/* ------------------------------------------------------------------------------------------ */

/** A badge's text: null when there is nothing to show (zero, negative, unknown), "99+" past 99. */
export function badgeLabel(count: number | null | undefined): string | null {
  if (typeof count !== "number" || !Number.isFinite(count) || count < 1) return null;
  const whole = Math.floor(count);
  return whole > 99 ? "99+" : String(whole);
}

/** What a screen reader hears after a label: ", 3 unread", or nothing when nothing is unread. */
export function unreadSuffix(count: number | null | undefined): string {
  const badge = badgeLabel(count);
  if (!badge) return "";
  return badge === "99+" ? ", more than 99 unread" : `, ${badge} unread`;
}

/** True when someone has asked to connect with the member (a state the page already loaded). */
export function hasIncomingRequests(states: Readonly<Record<string, string>> | null | undefined): boolean {
  return Object.values(states ?? {}).some((state) => state === "incoming");
}
