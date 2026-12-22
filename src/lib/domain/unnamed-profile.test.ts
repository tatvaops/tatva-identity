import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { isNamedProfile, UNNAMED_PROFILE, UNNAMED_PROFILE_FILTER } from "./unnamed-profile";

describe("unnamed profiles", () => {
  it("counts only a name the person entered", () => {
    assert.equal(isNamedProfile("Asha Rao"), true);
    assert.equal(isNamedProfile(UNNAMED_PROFILE), false);
    assert.equal(isNamedProfile("  "), false);
    assert.equal(isNamedProfile(null), false);
  });

  it("is applied by the shared people query and the sitemap", () => {
    assert.equal(UNNAMED_PROFILE_FILTER, '("New professional","")');
    for (const file of ["src/lib/data/network.ts", "src/app/sitemap.ts"]) {
      assert.match(readFileSync(file, "utf8"), /\.not\("full_name", "in", UNNAMED_PROFILE_FILTER\)/, file);
    }
  });
});
