"use client";

import { useEffect } from "react";
import { InstallOfferHost } from "@/features/pwa/install-offer-host";
import { isFramed, readLocal, writeLocal } from "@/features/pwa/local-store";
import { CARD_SWITCH_KEY, parseCardSwitch, shouldStoreCardSwitch } from "@/features/pwa/offline-card";
import { syncServiceWorker } from "@/features/pwa/service-worker";

/**
 * Mounted once in the root layout, beside every page.
 *
 * - Registers the service worker while the installable app is switched on,
 *   and removes it (and its caches) while it is off.
 * - Records the offline card switch with the time the server read it, for the
 *   /offline page (see newerCardSwitch in offline-card.ts).
 * - Shows the install offer, only while the installable app is on.
 *
 * Inside an iframe (embed cards on other sites) it does nothing. With both
 * switches off it renders nothing and only removes an earlier worker.
 */
export function PwaRoot({
  installable,
  offlineCard,
  switchesReadAt,
  member,
}: Readonly<{
  installable: boolean;
  offlineCard: boolean;
  /** Server time (ms) the switches above were read. */
  switchesReadAt: number;
  /** A Supabase session cookie came with the request. */
  member: boolean;
}>) {
  useEffect(() => {
    if (isFramed()) return;
    const next = { on: offlineCard, at: switchesReadAt };
    if (shouldStoreCardSwitch(parseCardSwitch(readLocal(CARD_SWITCH_KEY)), next)) writeLocal(CARD_SWITCH_KEY, JSON.stringify(next));
  }, [offlineCard, switchesReadAt]);

  useEffect(() => {
    if (isFramed()) return;
    return syncServiceWorker(installable);
  }, [installable]);

  return installable ? <InstallOfferHost member={member} /> : null;
}
