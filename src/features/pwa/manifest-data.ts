import type { MetadataRoute } from "next";
import { appIconPath } from "@/features/pwa/app-icons";
import { OFFLINE_PATH } from "@/features/pwa/constants";

/** --brand in src/app/globals.css, also the viewport theme colour in src/app/layout.tsx. */
export const APP_THEME_COLOR = "#1f35d8";
/** --background in src/app/globals.css: the splash screen behind the icon. */
export const APP_BACKGROUND_COLOR = "#f7f7f5";

export type ManifestNames = { name: string; shortName: string; description: string };

/** The manifest exactly as it was before the installable app: what an operator gets with the switch off. */
export function previousManifest({ name, shortName, description }: ManifestNames): MetadataRoute.Manifest {
  return {
    name,
    short_name: shortName,
    description,
    start_url: "/",
    display: "standalone",
    background_color: "#f4f5f8",
    theme_color: "#111a42",
  };
}

function png(file: string, size: number, purpose?: "maskable") {
  return { src: appIconPath(file), sizes: `${size}x${size}`, type: "image/png", ...(purpose ? { purpose } : {}) };
}

/**
 * The installable manifest. The saved-card shortcut is only listed while the
 * offline card is switched on.
 */
export function installableManifest({
  name,
  shortName,
  description,
  offlineCard,
}: ManifestNames & { offlineCard: boolean }): MetadataRoute.Manifest {
  return {
    id: "/",
    name,
    short_name: shortName,
    description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: APP_BACKGROUND_COLOR,
    theme_color: APP_THEME_COLOR,
    categories: ["business", "productivity"],
    icons: [
      png("icon-192.png", 192),
      png("icon-512.png", 512),
      png("maskable-192.png", 192, "maskable"),
      png("maskable-512.png", 512, "maskable"),
    ],
    shortcuts: [
      {
        name: "My passport",
        short_name: "Passport",
        description: "Open your professional passport",
        url: "/passport",
        icons: [png("shortcut-passport.png", 96)],
      },
      {
        name: "Jobs and gigs",
        short_name: "Jobs",
        description: "Find work and openings",
        url: "/jobs",
        icons: [png("shortcut-jobs.png", 96)],
      },
      ...(offlineCard
        ? [
            {
              name: "Saved passport card",
              short_name: "Saved card",
              description: "Show your passport QR code, even with no signal",
              url: OFFLINE_PATH,
              icons: [png("shortcut-card.png", 96)],
            },
          ]
        : []),
    ],
  };
}
