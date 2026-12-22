import { useSyncExternalStore } from "react";

/**
 * Chrome, Edge and Samsung Internet announce that IDENTITI can be installed
 * with a `beforeinstallprompt` event, which can come before React has
 * hydrated. It is caught here, when this module first loads, and held until
 * the install offer uses it. preventDefault keeps the browser's own install
 * banner away, so the offer appears only at the moments in install-offer.ts.
 *
 * The event only fires while the manifest has icons, that is while the
 * installable app is switched on.
 */
export type BeforeInstallPromptEvent = Event & {
  readonly platforms: readonly string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
};

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The held install prompt, or null when the browser has not offered one (or it was used). */
export function useInstallPrompt(): BeforeInstallPromptEvent | null {
  return useSyncExternalStore(
    subscribe,
    () => deferred,
    () => null,
  );
}

/** True once the browser reports IDENTITI installed during this page's life. */
export function useInstalledNow(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => installed,
    () => false,
  );
}

/** Show the browser's install dialog. A prompt can be used once, so it is released first. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = deferred;
  if (!event) return "unavailable";
  deferred = null;
  notify();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice.outcome;
  } catch {
    return "unavailable";
  }
}
