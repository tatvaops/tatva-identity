import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { summarizeTatvaVendor } from "@/lib/tatva-ops/vendors";

const ID = "6aabc6b4807b2da6c9fb0cb9";

describe("summarizeTatvaVendor", () => {
  it("reads a vendor list entry", () => {
    const summary = summarizeTatvaVendor({
      vendor: { _id: ID, companyName: "Aurum", phoneNumber: "9876543210", isArchived: false },
      services: [],
    });
    assert.deepEqual(summary, { id: ID, name: "Aurum", phone: "9876543210", archived: false });
  });

  it("reads a vendor detail body, where the vendor sits under data", () => {
    const summary = summarizeTatvaVendor({
      success: true,
      data: { vendor: { _id: ID, fullName: "Ravi Kumar", phoneNumber: "+91 98765 43210", isArchived: true }, services: [] },
    });
    assert.deepEqual(summary, { id: ID, name: "Ravi Kumar", phone: "+91 98765 43210", archived: true });
  });

  it("returns null without an id, or with an id that is not a TatvaOps ObjectId", () => {
    assert.equal(summarizeTatvaVendor({ vendor: { companyName: "No id" } }), null);
    assert.equal(summarizeTatvaVendor({ vendor: { _id: "v1", companyName: "Made up" } }), null);
  });
});
