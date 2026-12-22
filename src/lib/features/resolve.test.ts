import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FEATURE_REGISTRY } from "@/lib/features/registry";
import { auditFeatureRegistry, featureEnabled, isFlagsTableMissing, resolveFeatureFlags } from "@/lib/features/resolve";

describe("feature flags", () => {
  it("defaults every feature to on", () => {
    assert.equal(featureEnabled({}, "profile-anything"), true);
    assert.equal(featureEnabled(null, "profile-anything"), true);
    assert.deepEqual(resolveFeatureFlags(null), {});
  });

  it("switches off only rows stored as disabled", () => {
    const flags = resolveFeatureFlags([
      { key: "profile-a", enabled: false },
      { key: "profile-b", enabled: true },
    ]);
    assert.equal(featureEnabled(flags, "profile-a"), false);
    assert.equal(featureEnabled(flags, "profile-b"), true);
  });

  it("applies a registry default of off until an operator saves a switch", () => {
    const registry = [{ key: "settings-off-by-default", defaultEnabled: false }];
    assert.equal(featureEnabled(resolveFeatureFlags([], registry), "settings-off-by-default"), false);
    assert.equal(featureEnabled(resolveFeatureFlags(null, registry), "settings-off-by-default"), false);
    const saved = resolveFeatureFlags([{ key: "settings-off-by-default", enabled: true }], registry);
    assert.equal(featureEnabled(saved, "settings-off-by-default"), true);
  });

  it("ignores malformed keys", () => {
    const flags = resolveFeatureFlags([{ key: "Bad Key!", enabled: false }]);
    assert.deepEqual(flags, {});
  });

  it("keeps the registry well-formed", () => {
    assert.deepEqual(auditFeatureRegistry(FEATURE_REGISTRY), []);
  });
});

describe("isFlagsTableMissing", () => {
  it("is true only for the not-migrated codes", () => {
    assert.equal(isFlagsTableMissing({ code: "42P01" }), true);
    assert.equal(isFlagsTableMissing({ code: "PGRST205" }), true);
    assert.equal(isFlagsTableMissing({ code: "57014" }), false);
    assert.equal(isFlagsTableMissing({}), false);
    assert.equal(isFlagsTableMissing(null), false);
  });
});
