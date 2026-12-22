import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { orderServicesDetailFirst, pageSlice, serviceHasDetail } from "@/lib/domain/service-order";

const seed = (name: string) => ({
  name,
  description: "Demonstration service. Describes a fictional offering in Pune. Not a quote and not a Vertex package.",
  pricingModel: "Quoted per project (demonstration)",
});

describe("serviceHasDetail", () => {
  it("is false for seed filler and empty rows", () => {
    assert.equal(serviceHasDetail(seed("A")), false);
    assert.equal(serviceHasDetail({ name: "A", description: null, pricingModel: null }), false);
    assert.equal(serviceHasDetail({ name: "A", description: "  ", pricingModel: " " }), false);
  });

  it("is true when the card would show a description or pricing", () => {
    assert.equal(serviceHasDetail({ name: "A", description: "Erection crews and equipment.", pricingModel: null }), true);
    assert.equal(serviceHasDetail({ name: "A", description: null, pricingModel: "retainer" }), true);
    assert.equal(serviceHasDetail({ ...seed("A"), pricingModel: "annual" }), true);
  });
});

describe("orderServicesDetailFirst", () => {
  it("leads with described services and keeps A to Z inside each group", () => {
    const rows = [
      seed("Acoustics"),
      { name: "Campus electrical operations", description: "Occupied-site electrical.", pricingModel: "annual" },
      seed("Flooring"),
      { name: "Workplace design", description: "Interior packages.", pricingModel: "retainer" },
      seed("Zinc cladding"),
    ];
    assert.deepEqual(
      orderServicesDetailFirst(rows).map((row) => row.name),
      ["Campus electrical operations", "Workplace design", "Acoustics", "Flooring", "Zinc cladding"],
    );
    assert.equal(orderServicesDetailFirst(rows).length, rows.length);
  });
});

describe("pageSlice", () => {
  const items = Array.from({ length: 49 }, (_, index) => index + 1);

  it("cuts pages and reports the range shown", () => {
    const first = pageSlice(items, 1, 24);
    assert.deepEqual([first.rows.length, first.first, first.last, first.pages, first.hasMore], [24, 1, 24, 3, true]);
    const last = pageSlice(items, 3, 24);
    assert.deepEqual([last.rows, last.first, last.last, last.hasMore], [[49], 49, 49, false]);
  });

  it("gives an empty page past the end and treats bad input as page 1", () => {
    const past = pageSlice(items, 9, 24);
    assert.deepEqual([past.rows.length, past.first, past.last, past.hasMore, past.pages], [0, 0, 0, false, 3]);
    assert.equal(pageSlice(items, -3, 24).first, 1);
    assert.equal(pageSlice(items, Number.NaN, 24).page, 1);
    assert.equal(pageSlice([], 1, 24).pages, 1);
  });
});
