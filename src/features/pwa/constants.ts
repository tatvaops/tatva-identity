/**
 * Shared names for the installable app and the offline passport card. Pure
 * strings, so server code (isFeatureEnabled, routes) and client code
 * (useFeature, the worker registration) share them without pulling each
 * other's modules into their bundles.
 */

/** Operator switches. A key the registry does not list yet counts as on. */
export const PWA_FLAGS = {
  /** Manifest icons and shortcuts, the service worker (/sw.js) and the install offer. */
  installableApp: "settings-installable-app",
  /** "Save card for this phone" on /passport and the saved card on /offline. */
  offlineCard: "passport-offline-card",
} as const;

/** The page the service worker shows when the network fails, and where the saved card opens. */
export const OFFLINE_PATH = "/offline";

/** Fired on window after the member saves their card, so the install offer can follow. */
export const CARD_SAVED_EVENT = "identiti:offline-card-saved";

/** Where the worker script is served; its scope is the whole site. */
export const SW_URL = "/sw.js";

/** Every cache the worker owns starts with this; the page removes them when the switch is off. */
export const SW_CACHE_PREFIX = "identiti-offline-";
