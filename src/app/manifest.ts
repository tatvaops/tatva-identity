import type { MetadataRoute } from "next";
import { installableManifest, previousManifest } from "@/features/pwa/manifest-data";
import { PWA_FLAGS } from "@/features/pwa/constants";
import { product } from "@/lib/config";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SITE_SHORT_NAME } from "@/lib/seo/site";

/** Regenerated at most once a minute, so an operator switch change reaches browsers soon after. */
export const revalidate = 60;

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const names = { name: product.name, shortName: SITE_SHORT_NAME, description: product.tagline };
  const [installable, offlineCard] = await Promise.all([
    isFeatureEnabled(PWA_FLAGS.installableApp),
    isFeatureEnabled(PWA_FLAGS.offlineCard),
  ]);
  // Switched off: the manifest as it was, without icons, so browsers do not offer to install.
  if (!installable) return previousManifest(names);
  return installableManifest({ ...names, offlineCard });
}
