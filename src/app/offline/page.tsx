import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PWA_FLAGS } from "@/features/pwa/constants";
import { OfflineCardScreen } from "@/features/pwa/offline-card-screen";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";
import { isFeatureEnabled } from "@/lib/features/flags";

/**
 * The saved passport card, and the page the service worker shows when the
 * network fails. Outside the app shell on purpose: one task, full screen,
 * outdoor-readable. The card is drawn in the browser from what the member
 * saved on this phone, so the HTML carries no personal data and the service
 * worker can keep a copy (fetched without cookies).
 */
export const metadata: Metadata = {
  title: "Saved passport card",
  robots: NOINDEX_ROBOTS,
};

/** The server's clock for this request, so the screen can tell a fresh switch reading from a saved copy's. */
function requestClock(): number {
  return Date.now();
}

export default async function OfflinePage() {
  const [installable, offlineCard] = await Promise.all([
    isFeatureEnabled(PWA_FLAGS.installableApp),
    isFeatureEnabled(PWA_FLAGS.offlineCard),
  ]);
  // With both switches off the page does not exist, as before.
  if (!installable && !offlineCard) notFound();
  return <OfflineCardScreen cardEnabled={offlineCard} renderedAt={requestClock()} />;
}
