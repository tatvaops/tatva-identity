import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { summarizeTatvaVendor } from "@/lib/tatva-ops/vendors";

describe("summarizeTatvaVendor", () => {
  it("reads nested vendor payloads", () => {
    const summary = summarizeTatvaVendor({
      vendor: { _id: "v1", companyName: "Aurum", phoneNumber: "9876543210", isArchived: false },
    });
    assert.deepEqual(summary, { id: "v1", name: "Aurum", phone: "9876543210", archived: false });
  });

  it("returns null without an id", () => {
    assert.equal(summarizeTatvaVendor({ vendor: { companyName: "No id" } }), null);
  });
});
