import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { serviceWorkerAllowed } from "@/features/pwa/service-worker";

describe("serviceWorkerAllowed", () => {
  it("runs in production builds", () => {
    assert.equal(serviceWorkerAllowed({ production: true }), true);
  });

  it("runs on a development server only when asked", () => {
    assert.equal(serviceWorkerAllowed({ production: false }), false);
    assert.equal(serviceWorkerAllowed({ production: false, envOptIn: "on" }), true);
    assert.equal(serviceWorkerAllowed({ production: false, localOptIn: "on" }), true);
    assert.equal(serviceWorkerAllowed({ production: false, envOptIn: "yes", localOptIn: null }), false);
  });
});
