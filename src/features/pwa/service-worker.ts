import { SW_CACHE_PREFIX, SW_URL } from "@/features/pwa/constants";
import { readLocal } from "@/features/pwa/local-store";

/** localStorage switch for trying the worker on a development server: localStorage.setItem("identiti.sw", "on"). */
export const SW_DEV_OPT_IN_KEY = "identiti.sw";

/**
 * Production builds run the worker. A development server only does when asked,
 * with NEXT_PUBLIC_IDENTITI_SW=on or the localStorage switch above, because a
 * worker in the way of hot reload is confusing.
 */
export function serviceWorkerAllowed(input: { production: boolean; envOptIn?: string | null; localOptIn?: string | null }): boolean {
  if (input.production) return true;
  return input.envOptIn === "on" || input.localOptIn === "on";
}

function allowedHere(): boolean {
  return serviceWorkerAllowed({
    production: process.env.NODE_ENV === "production",
    envOptIn: process.env.NEXT_PUBLIC_IDENTITI_SW,
    localOptIn: readLocal(SW_DEV_OPT_IN_KEY),
  });
}

function isOurs(registration: ServiceWorkerRegistration): boolean {
  const worker = registration.active ?? registration.waiting ?? registration.installing;
  if (!worker) return registration.scope === `${window.location.origin}/`;
  try {
    const script = new URL(worker.scriptURL);
    return script.origin === window.location.origin && script.pathname === SW_URL;
  } catch {
    return false;
  }
}

async function register(): Promise<void> {
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
  } catch {
    // Offline, blocked or an unsupported browser: the site works as before. The next page load tries again.
  }
}

async function unregister(): Promise<void> {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(isOurs).map((registration) => registration.unregister()));
    if ("caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith(SW_CACHE_PREFIX)).map((key) => window.caches.delete(key)));
    }
  } catch {
    // Nothing to remove, or storage is blocked.
  }
}

/**
 * Register the worker (switch on) or remove it and its caches (switch off),
 * once the page has loaded and the browser is idle, so it never competes with
 * the page itself on a slow connection. Returns a cleanup for the effect.
 */
export function syncServiceWorker(on: boolean): () => void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => undefined;
  let cancelled = false;
  let idle: number | null = null;
  let timer: number | null = null;
  const run = () => {
    if (cancelled) return;
    void (on && allowedHere() ? register() : unregister());
  };
  const schedule = () => {
    if (cancelled) return;
    if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(run, { timeout: 5000 });
    else timer = window.setTimeout(run, 1500);
  };
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", schedule);
    if (idle !== null && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
    if (timer !== null) window.clearTimeout(timer);
  };
}

/** True when a service worker controls this page, so the saved card can open with no signal. */
export function offlineReady(): boolean {
  return typeof navigator !== "undefined" && "serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller);
}
