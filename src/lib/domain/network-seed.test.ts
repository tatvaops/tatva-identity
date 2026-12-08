import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const sql = readFileSync(new URL("../../../supabase/migrations/20261208120000_identiti_network_seed.sql", import.meta.url), "utf8");

describe("demonstration network seed", () => {
  it("does not create auth users and stays labelled", () => {
    assert.equal(sql.includes("seed_auth_user"), false);
    assert.match(sql, /Demonstration organisation\./);
    assert.match(sql, /main_contractor_id, verified/);
    assert.doesNotMatch(sql, /verified\s*=\s*true/);
    assert.match(sql, /seed_identiti_network/);
    assert.match(sql, /seed_quality_report/);
    assert.match(sql, /grant execute on function public\.seed_identiti_network\(\) to service_role/);
  });

  it("is idempotent on the demo-net prefix and hides journals with the seed toggle", () => {
    assert.match(sql, /slug like 'demo-net-%'/);
    assert.match(sql, /seed_visible\('journal', id\)/);
  });
});
