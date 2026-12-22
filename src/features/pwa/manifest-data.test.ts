import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { APP_ICON_BASE, APP_ICON_METADATA, APP_ICONS, findAppIcon } from "@/features/pwa/app-icons";
import { APP_BACKGROUND_COLOR, APP_THEME_COLOR, installableManifest, previousManifest } from "@/features/pwa/manifest-data";

const names = { name: "Tatva IDENTITI", shortName: "IDENTITI", description: "Verified professional identity" };

/** Every icon path a manifest or the layout points at must be one the icon route draws, at the size it claims. */
function assertDrawn(src: string, sizes?: string) {
  assert.ok(src.startsWith(`${APP_ICON_BASE}/`), src);
  const icon = findAppIcon(src.slice(APP_ICON_BASE.length + 1));
  assert.ok(icon, `${src} is not drawn by the icon route`);
  if (sizes) assert.equal(sizes, `${icon.size}x${icon.size}`, src);
}

describe("app icons", () => {
  it("have unique PNG file names", () => {
    const files = APP_ICONS.map((icon) => icon.file);
    assert.equal(new Set(files).size, files.length);
    for (const file of files) assert.match(file, /^[a-z0-9-]+\.png$/);
  });

  it("back every icon the layout links", () => {
    for (const icon of [...APP_ICON_METADATA.icon, ...APP_ICON_METADATA.apple]) assertDrawn(icon.url, icon.sizes);
    assert.equal(findAppIcon("apple-touch-icon.png")?.art, "full-bleed");
    assert.equal(findAppIcon("nope.png"), null);
  });
});

describe("web app manifest", () => {
  it("is exactly the old manifest while the installable app is switched off", () => {
    assert.deepEqual(previousManifest(names), {
      name: "Tatva IDENTITI",
      short_name: "IDENTITI",
      description: "Verified professional identity",
      start_url: "/",
      display: "standalone",
      background_color: "#f4f5f8",
      theme_color: "#111a42",
    });
  });

  it("is installable with 192 and 512 icons, maskable versions and the brand colours", () => {
    const manifest = installableManifest({ ...names, offlineCard: true });
    assert.equal(manifest.id, "/");
    assert.equal(manifest.scope, "/");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.theme_color, APP_THEME_COLOR);
    assert.equal(manifest.background_color, APP_BACKGROUND_COLOR);
    const icons = manifest.icons ?? [];
    for (const icon of icons) assertDrawn(icon.src, icon.sizes);
    const has = (sizes: string, purpose?: string) => icons.some((icon) => icon.sizes === sizes && icon.purpose === purpose);
    assert.ok(has("192x192") && has("512x512") && has("192x192", "maskable") && has("512x512", "maskable"));
    for (const icon of icons.filter((entry) => entry.purpose === "maskable")) {
      assert.equal(findAppIcon(icon.src.slice(APP_ICON_BASE.length + 1))?.art, "full-bleed", "maskable icons fill the square");
    }
  });

  it("has shortcuts to the passport and jobs, and the saved card only while the card is on", () => {
    const on = installableManifest({ ...names, offlineCard: true });
    assert.deepEqual(
      on.shortcuts?.map((shortcut) => shortcut.url),
      ["/passport", "/jobs", "/offline"],
    );
    for (const shortcut of on.shortcuts ?? []) for (const icon of shortcut.icons ?? []) assertDrawn(icon.src, icon.sizes);
    const off = installableManifest({ ...names, offlineCard: false });
    assert.deepEqual(
      off.shortcuts?.map((shortcut) => shortcut.url),
      ["/passport", "/jobs"],
    );
  });
});
