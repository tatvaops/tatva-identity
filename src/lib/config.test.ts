import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { firstPartyAnalyticsEnabled } from "./config";

describe("firstPartyAnalyticsEnabled", () => {
  it("is on unless it is switched off", () => {
    for (const value of [undefined, "", "on", "true", "1"]) {
      assert.equal(firstPartyAnalyticsEnabled({ FIRST_PARTY_ANALYTICS: value }), true, String(value));
    }
    for (const value of ["off", " OFF ", "false", "0"]) {
      assert.equal(firstPartyAnalyticsEnabled({ FIRST_PARTY_ANALYTICS: value }), false, value);
    }
  });

  /**
   * The setting exists so that local and test visits never reach the shared counters. One recorder
   * that did not ask was enough to break that, so every write to a counter is checked here.
   */
  it("is asked by every function that counts a view or records an event", () => {
    const write =
      /\.from\("(?:profile_views|organisation_views|project_views|search_appearances|product_events)"\)\s*\.(?:insert|upsert)\(|\.rpc\("record_(?:product_event|search_appearances)"/g;
    const found: string[] = [];
    const unguarded: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) {
          const text = readFileSync(full, "utf8");
          for (const match of text.matchAll(write)) {
            const before = text.slice(0, match.index);
            const starts = [...before.matchAll(/^(?:export )?(?:default )?(?:async )?function (\w+)/gm)];
            const start = starts.at(-1);
            const name = `${path.relative(process.cwd(), full).replaceAll("\\", "/")}: ${start?.[1] ?? "top level"}`;
            found.push(name);
            if (!before.slice(start?.index ?? 0).includes("firstPartyAnalyticsEnabled()")) unguarded.push(name);
          }
        }
      }
    };
    walk(path.join(process.cwd(), "src"));
    assert.ok(found.length >= 5, `expected to find the known recorders, found: ${found.join(", ")}`);
    assert.deepEqual(unguarded, []);
  });
});
