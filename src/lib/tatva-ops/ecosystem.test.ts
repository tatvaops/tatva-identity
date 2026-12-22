import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TATVA_DEV_APP_ORIGIN, TATVA_PROD_APP_ORIGIN } from "@/lib/tatva-ops/stack";
import {
  safeTatvaOpsOrigin,
  tatvaEcosystemApps,
  tatvaOpsAdHref,
  visibleTatvaEcosystemApps,
} from "@/lib/tatva-ops/ecosystem";

describe("Tatva ecosystem launcher", () => {
  it("keeps Ops on the two known web hosts", () => {
    assert.equal(safeTatvaOpsOrigin(TATVA_PROD_APP_ORIGIN), TATVA_PROD_APP_ORIGIN);
    assert.equal(safeTatvaOpsOrigin(TATVA_DEV_APP_ORIGIN), TATVA_DEV_APP_ORIGIN);
    assert.equal(safeTatvaOpsOrigin("https://evil.example"), TATVA_DEV_APP_ORIGIN);
    assert.equal(safeTatvaOpsOrigin(undefined), TATVA_DEV_APP_ORIGIN);
  });

  it("marks IDENTITI as the current app and lists the other platforms", () => {
    const apps = visibleTatvaEcosystemApps(TATVA_PROD_APP_ORIGIN);
    const current = apps.filter((app) => app.current);
    assert.equal(current.length, 1);
    assert.equal(current[0]?.id, "identiti");
    assert.equal(current[0]?.href, undefined);
    assert.deepEqual(
      apps.map((app) => app.id),
      ["ops", "direct", "finance", "vantage", "vision", "compare", "drawn2", "identiti"],
    );
    assert.equal(apps.find((app) => app.id === "ops")?.href, TATVA_PROD_APP_ORIGIN);
    assert.equal(apps.find((app) => app.id === "drawn2")?.href, "https://drawn2.withtatva.ai");
    assert.equal(apps.find((app) => app.id === "vantage")?.href, "https://vantage.withtatva.ai");
  });

  it("hides Connect until that host is ready", () => {
    assert.equal(
      tatvaEcosystemApps(TATVA_DEV_APP_ORIGIN).some((app) => app.id === "connect" && app.hidden),
      true,
    );
    assert.equal(
      visibleTatvaEcosystemApps(TATVA_DEV_APP_ORIGIN).some((app) => app.id === "connect"),
      false,
    );
  });

  it("builds TatvaOps ad links on the allowed origin", () => {
    const href = tatvaOpsAdHref(TATVA_PROD_APP_ORIGIN, "home");
    const url = new URL(href);
    assert.equal(url.origin, TATVA_PROD_APP_ORIGIN);
    assert.equal(url.searchParams.get("utm_source"), "identiti");
    assert.equal(url.searchParams.get("utm_content"), "home");
    assert.equal(new URL(tatvaOpsAdHref("https://evil.example", "home")).origin, TATVA_DEV_APP_ORIGIN);
  });
});
