/**
 * The PNG app icons, drawn from the IDENTITI brand mark by
 * src/app/icons/[file]/route.tsx and served at /icons/<file>. Paths end in
 * .png, so the session proxy skips them (see the matcher in src/proxy.ts).
 *
 * - mark: the brand mark as it appears in the site header, rounded plate on a
 *   transparent ground (favicon, "any" manifest icons).
 * - full-bleed: the plate fills the square and the mark sits in the middle
 *   72%, inside the circle Android may cut a maskable icon to (radius 40%).
 *   iOS rounds the corners of its touch icon itself and fills transparency
 *   with black, so the touch icon is full-bleed too.
 * - shortcut: a white line glyph on the plate, for the manifest shortcuts.
 */
export type AppIconArt = "mark" | "full-bleed" | "shortcut";
export type ShortcutGlyph = "passport" | "jobs" | "card";

export type AppIcon = {
  file: string;
  size: number;
  art: AppIconArt;
  glyph?: ShortcutGlyph;
};

export const APP_ICON_BASE = "/icons";

export const APP_ICONS: readonly AppIcon[] = [
  { file: "favicon-32.png", size: 32, art: "mark" },
  { file: "icon-192.png", size: 192, art: "mark" },
  { file: "icon-512.png", size: 512, art: "mark" },
  { file: "maskable-192.png", size: 192, art: "full-bleed" },
  { file: "maskable-512.png", size: 512, art: "full-bleed" },
  { file: "apple-touch-icon.png", size: 180, art: "full-bleed" },
  { file: "shortcut-passport.png", size: 96, art: "shortcut", glyph: "passport" },
  { file: "shortcut-jobs.png", size: 96, art: "shortcut", glyph: "jobs" },
  { file: "shortcut-card.png", size: 96, art: "shortcut", glyph: "card" },
];

export function appIconPath(file: string): string {
  return `${APP_ICON_BASE}/${file}`;
}

export function findAppIcon(file: string): AppIcon | null {
  return APP_ICONS.find((icon) => icon.file === file) ?? null;
}

/** Browser tab and iOS home screen icons, for the root layout's metadata. Always on: the site had none. */
export const APP_ICON_METADATA = {
  icon: [
    { url: appIconPath("favicon-32.png"), sizes: "32x32", type: "image/png" },
    { url: appIconPath("icon-192.png"), sizes: "192x192", type: "image/png" },
  ],
  apple: [{ url: appIconPath("apple-touch-icon.png"), sizes: "180x180", type: "image/png" }],
};
