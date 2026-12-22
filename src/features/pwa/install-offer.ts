/**
 * When IDENTITI offers to be installed. Pure, so the rules are tested; the
 * component in install-offer-host.tsx only reads and writes the memory.
 *
 * Never nag:
 * - nothing for someone who dismissed the offer, installed, or is already in the app;
 * - an iPhone sees the Add to Home Screen steps once, ever;
 * - elsewhere the offer appears on a member's second day of visits (once) and
 *   right after they save their passport card, two times in all at most;
 * - never on the gate check, sign-in, onboarding, admin, embeds or the offline card.
 */

/** localStorage key of the install memory. */
export const INSTALL_MEMORY_KEY = "identiti.install-offer.v1";

/** How many times the offer may appear on its own, in all. */
export const MAX_INSTALL_OFFERS = 2;

export type InstallMemory = {
  /** Distinct days a signed-in member opened IDENTITI on this device (capped). */
  visitDays: number;
  /** YYYY-MM-DD (device time) of the last counted visit. */
  lastVisitDay: string | null;
  /** How many times the offer has appeared. */
  offers: number;
  dismissedAt: string | null;
  installedAt: string | null;
};

export const EMPTY_INSTALL_MEMORY: InstallMemory = {
  visitDays: 0,
  lastVisitDay: null,
  offers: 0,
  dismissedAt: null,
  installedAt: null,
};

/** "prompt": the browser can install (Chrome, Edge, Samsung Internet). "ios": show the Share steps. */
export type InstallPlatform = "prompt" | "ios" | "none";
export type InstallVariant = "prompt" | "ios";
export type InstallTrigger = "visit" | "card-saved";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(Math.floor(value), 1000) : 0;
}

function isoOrNull(value: unknown): string | null {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
}

export function parseInstallMemory(raw: string | null | undefined): InstallMemory {
  if (!raw) return EMPTY_INSTALL_MEMORY;
  try {
    const value = JSON.parse(raw) as Record<string, unknown> | null;
    if (!value || typeof value !== "object") return EMPTY_INSTALL_MEMORY;
    return {
      visitDays: count(value.visitDays),
      lastVisitDay: typeof value.lastVisitDay === "string" && DAY.test(value.lastVisitDay) ? value.lastVisitDay : null,
      offers: count(value.offers),
      dismissedAt: isoOrNull(value.dismissedAt),
      installedAt: isoOrNull(value.installedAt),
    };
  } catch {
    return EMPTY_INSTALL_MEMORY;
  }
}

/** YYYY-MM-DD in the device's own time zone. */
export function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Count a member's visit, once per day. */
export function recordMemberVisit(memory: InstallMemory, day: string): InstallMemory {
  if (memory.lastVisitDay === day) return memory;
  return { ...memory, visitDays: Math.min(memory.visitDays + 1, 1000), lastVisitDay: day };
}

export function markOffered(memory: InstallMemory): InstallMemory {
  return { ...memory, offers: Math.min(memory.offers + 1, 1000) };
}

export function markDismissed(memory: InstallMemory, at: Date): InstallMemory {
  return { ...memory, dismissedAt: at.toISOString() };
}

export function markInstalled(memory: InstallMemory, at: Date): InstallMemory {
  return { ...memory, installedAt: at.toISOString() };
}

/** Sections where an install offer would get in the way, or does not belong. */
const QUIET_SECTIONS = ["/verify", "/auth", "/onboarding", "/admin", "/embed", "/badge", "/poster", "/offline", "/api"];

export function installOfferAllowedOn(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return !QUIET_SECTIONS.some((section) => pathname === section || pathname.startsWith(`${section}/`));
}

/** iPhone, iPod, or an iPad that reports itself as a Mac. */
export function isIosDevice(input: { userAgent: string; platform?: string | null; maxTouchPoints?: number | null }): boolean {
  if (/iPad|iPhone|iPod/.test(input.userAgent)) return true;
  return input.platform === "MacIntel" && (input.maxTouchPoints ?? 0) > 1;
}

export function installOfferVariant(input: {
  memory: InstallMemory;
  platform: InstallPlatform;
  /** Already running as the installed app. */
  standalone: boolean;
  trigger: InstallTrigger | null;
  member: boolean;
  pathname: string | null | undefined;
}): InstallVariant | null {
  const { memory, platform, trigger } = input;
  if (!trigger || platform === "none" || input.standalone) return null;
  if (memory.dismissedAt || memory.installedAt) return null;
  if (!installOfferAllowedOn(input.pathname)) return null;
  if (platform === "ios" && memory.offers > 0) return null;
  if (memory.offers >= MAX_INSTALL_OFFERS) return null;
  if (trigger === "card-saved") return platform;
  // A visit offers once, from the member's second day on.
  return input.member && memory.visitDays >= 2 && memory.offers === 0 ? platform : null;
}
