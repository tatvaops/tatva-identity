import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

/**
 * Seed lint: demonstration data must not bring stock photographs. Three early
 * migrations did (they are applied, so they cannot be edited; the clean-up is
 * supabase/proposals/remove_stock_demo_media.sql). No other migration or seed
 * file may add a stock-photo URL, and the legacy list may only shrink.
 */
const STOCK_HOST = /\b(?:images|plus|source)\.unsplash\.com\b|\bpexels\.com\b|\bpixabay\.com\b|\bistockphoto\.com\b|\bshutterstock\.com\b/i;

const LEGACY_STOCK_MIGRATIONS = new Set([
  "20260905121000_identiti_seed.sql",
  "20260905130000_identiti_media_connect.sql",
  "20260905140000_identiti_ui_media_repair.sql",
]);

const SUPABASE_DIR = path.join(process.cwd(), "supabase");

function sqlFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

describe("seed media lint", () => {
  it("no migration after the three legacy seed files contains a stock-photo URL", () => {
    const dir = path.join(SUPABASE_DIR, "migrations");
    const offenders = sqlFiles(dir).filter(
      (name) => !LEGACY_STOCK_MIGRATIONS.has(name) && STOCK_HOST.test(readFileSync(path.join(dir, name), "utf8")),
    );
    assert.deepEqual(offenders, [], "real images only: seed rows must not point at stock photographs");
  });

  it("seed.sql and unseed.sql contain no stock-photo URL", () => {
    for (const name of ["seed.sql", "unseed.sql"]) {
      assert.equal(STOCK_HOST.test(readFileSync(path.join(SUPABASE_DIR, name), "utf8")), false, name);
    }
  });

  it("the legacy list names only files that exist and still carry stock URLs", () => {
    const dir = path.join(SUPABASE_DIR, "migrations");
    const present = new Set(sqlFiles(dir));
    for (const name of LEGACY_STOCK_MIGRATIONS) {
      assert.ok(present.has(name), `${name} is listed as legacy but is gone: remove it from the list`);
      assert.ok(STOCK_HOST.test(readFileSync(path.join(dir, name), "utf8")), `${name} no longer has stock URLs: remove it from the list`);
    }
  });
});
