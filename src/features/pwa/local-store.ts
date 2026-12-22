import { useSyncExternalStore } from "react";

/**
 * Small values kept in this browser's localStorage (the saved card, the install
 * memory). Reads never throw: private browsing or a full disk reads as nothing
 * stored. Components subscribe through useLocalValue, which also hears changes
 * made in other tabs.
 */

/** Fired after this tab changes a value: the storage event only reaches other tabs. */
const LOCAL_CHANGE_EVENT = "identiti:local-store";

export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** False when the browser refused to store the value. */
export function writeLocal(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  return true;
}

export function removeLocal(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage is blocked, so nothing was stored under the key either.
  }
  window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(LOCAL_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(LOCAL_CHANGE_EVENT, onChange);
  };
}

/** The stored string for `key`: undefined while server rendering and hydrating, then the value or null. */
export function useLocalValue(key: string): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => readLocal(key),
    () => undefined,
  );
}

/** True inside an iframe (embed cards on other sites): nothing here runs there. */
export function isFramed(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}
