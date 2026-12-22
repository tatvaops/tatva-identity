"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * False during SSR and hydration, true afterwards (and on client navigations).
 * Times and day labels depend on the viewer's time zone, so they render only
 * once it is known instead of flashing the server's zone or breaking hydration.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
