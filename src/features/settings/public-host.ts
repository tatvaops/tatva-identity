"use client";

import { useSyncExternalStore } from "react";

/** Production host, shown during server render; the browser swaps in its real host after hydration. */
export const DEFAULT_PUBLIC_HOST = "identiti.withtatva.ai";

const noopSubscribe = () => () => {};

/** The host people would see in a shared link, without a hydration mismatch. */
export function usePublicHost(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.host,
    () => DEFAULT_PUBLIC_HOST,
  );
}

/** Copy text, returning whether the browser accepted it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
