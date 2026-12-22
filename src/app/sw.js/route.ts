import { OFFLINE_PATH, PWA_FLAGS } from "@/features/pwa/constants";
import { removalServiceWorkerSource, serviceWorkerSource, serviceWorkerVersion } from "@/features/pwa/sw-source";
import { isFeatureEnabled } from "@/lib/features/flags";

/**
 * The service worker script (see src/features/pwa/sw-source.ts). Read per
 * request so the operator switch and the deployment id are current: browsers
 * check this file for changes on page loads, and a new deployment or a switch
 * change gives them a different script. With the switch off it is a worker
 * that removes itself.
 */
export const dynamic = "force-dynamic";

const HEADERS = {
  "Content-Type": "application/javascript; charset=utf-8",
  "Cache-Control": "no-cache",
  "Service-Worker-Allowed": "/",
  "X-Robots-Tag": "noindex",
};

export async function GET() {
  const on = await isFeatureEnabled(PWA_FLAGS.installableApp);
  const body = on
    ? serviceWorkerSource({
        version: serviceWorkerVersion({
          VERCEL_DEPLOYMENT_ID: process.env.VERCEL_DEPLOYMENT_ID,
          VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA,
        }),
        offlinePath: OFFLINE_PATH,
      })
    : removalServiceWorkerSource();
  return new Response(body, { headers: HEADERS });
}
