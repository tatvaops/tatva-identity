import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateRequirementFit,
  FIT_LEVEL_LABELS,
  MIN_PUBLISHED_FACTS,
  publishedFactCount,
  REQUIREMENT_OPTIONS,
  requirementCards,
  showRequirementFit,
  type RequirementFitInput,
} from "./requirement-fit";

/** A brand that has published nothing the fit could use. */
const NOTHING_PUBLISHED: RequirementFitInput = {
  designCapability: false,
  executionCapability: false,
  typicalMinInr: null,
  typicalMaxInr: null,
  serviceAreas: [],
  servingRegions: null,
  deliverySlots: null,
  capabilityChips: [],
  projectTypes: [],
};

function card(fit: ReturnType<typeof calculateRequirementFit>, id: string) {
  const found = fit.cards.find((item) => item.id === id);
  assert.ok(found, `card ${id} is missing`);
  return found;
}

describe("requirement fit", () => {
  it("marks premium interiors as a strong design match for a design+execution brand", () => {
    const fit = calculateRequirementFit("premium_interiors", {
      designCapability: true,
      executionCapability: true,
      typicalMinInr: 1_500_000,
      typicalMaxInr: 18_000_000,
      serviceAreas: ["Bengaluru"],
      servingRegions: "Bengaluru, Mysuru",
      deliverySlots: 3,
      capabilityChips: ["Turnkey interiors"],
      projectTypes: ["interior", "villa"],
    });
    assert.equal(card(fit, "design").level, "strong");
    // The level comes from the brand's own declaration: the reason must say so and not imply ratings.
    assert.equal(card(fit, "design").reason, "Says it offers design");
    assert.equal(card(fit, "complexity").reason, "Says it runs site execution");
    assert.equal(card(fit, "budget").level, "strong");
    assert.equal(card(fit, "capacity").reason, "3 open delivery slots");
    assert.ok(fit.overall !== "clarify" && fit.overall !== "unknown");
  });

  it("asks for clarification when budget and design sit outside the brief", () => {
    const fit = calculateRequirementFit("villa_construction", {
      designCapability: false,
      executionCapability: false,
      typicalMinInr: 200_000,
      typicalMaxInr: 400_000,
      serviceAreas: [],
      servingRegions: null,
      deliverySlots: 0,
      capabilityChips: [],
      projectTypes: ["solar"],
    });
    assert.ok(fit.clarify.length > 0);
    assert.equal(card(fit, "budget").level, "clarify");
    // Public projects exist but none is large or structural work.
    assert.equal(card(fit, "complexity").level, "clarify");
    assert.equal(card(fit, "capacity").level, "clarify");
  });

  it("never calls unpublished data a match", () => {
    for (const option of REQUIREMENT_OPTIONS) {
      const fit = calculateRequirementFit(option.id, NOTHING_PUBLISHED);
      for (const item of fit.cards) {
        assert.equal(item.level, "unknown", `${option.id} / ${item.id} should be unknown`);
      }
      assert.equal(fit.overall, "unknown");
      assert.deepEqual(fit.clarify, []);
    }
  });

  it("treats a missing budget range as not published, not as a good match", () => {
    const fit = calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, designCapability: true });
    assert.equal(card(fit, "budget").level, "unknown");
    assert.equal(card(fit, "budget").reason, "Usual project value not published");
  });

  it("treats missing delivery slots as not published and zero slots as a question", () => {
    assert.equal(card(calculateRequirementFit("premium_interiors", NOTHING_PUBLISHED), "capacity").level, "unknown");
    const none = calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, deliverySlots: 0 });
    assert.equal(card(none, "capacity").level, "clarify");
    const one = calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, deliverySlots: 1 });
    assert.equal(card(one, "capacity").reason, "1 open delivery slot");
  });

  it("reads complexity from execution, then from public project types", () => {
    const villa = calculateRequirementFit("villa_construction", { ...NOTHING_PUBLISHED, projectTypes: ["", "villa_construction"] });
    assert.equal(card(villa, "complexity").level, "good");
    assert.equal(card(villa, "complexity").reason, "Named on public villa construction projects");
    const blank = calculateRequirementFit("villa_construction", { ...NOTHING_PUBLISHED, projectTypes: ["", "  "] });
    assert.equal(card(blank, "complexity").level, "unknown");
  });

  it("names a design chip instead of claiming declared design", () => {
    const fit = calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, capabilityChips: [" Turnkey interiors "] });
    assert.equal(card(fit, "design").level, "good");
    assert.equal(card(fit, "design").reason, "Lists “Turnkey interiors” among its capabilities");
  });

  it("uses one published end of the value range and repairs a reversed range", () => {
    const floorOnly = calculateRequirementFit("budget_interiors", { ...NOTHING_PUBLISHED, typicalMinInr: 500_000 });
    assert.equal(card(floorOnly, "budget").level, "strong");
    const tooHigh = calculateRequirementFit("budget_interiors", { ...NOTHING_PUBLISHED, typicalMinInr: 5_000_000 });
    assert.equal(card(tooHigh, "budget").level, "clarify");
    const reversed = calculateRequirementFit("premium_interiors", {
      ...NOTHING_PUBLISHED,
      typicalMinInr: 18_000_000,
      typicalMaxInr: 1_500_000,
    });
    assert.equal(card(reversed, "budget").level, "strong");
  });

  it("never rates a published service area above a good match", () => {
    const fit = calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, serviceAreas: ["Pune", " "] });
    assert.equal(card(fit, "location").level, "good");
    assert.equal(card(fit, "location").reason, "Serves Pune");
    const regions = calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, servingRegions: "South India" });
    assert.equal(card(regions, "location").reason, "Serves South India");
  });

  it("averages only the published facts", () => {
    const fit = calculateRequirementFit("premium_interiors", {
      ...NOTHING_PUBLISHED,
      designCapability: true,
      executionCapability: true,
    });
    assert.equal(fit.overall, "strong");
  });

  it("shows the module only when at least two of its cards are published", () => {
    const one = requirementCards(calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, designCapability: true }));
    assert.equal(publishedFactCount(one), 1);
    assert.equal(showRequirementFit(one), false);
    const two = requirementCards(
      calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, designCapability: true, typicalMaxInr: 2_000_000 }),
    );
    assert.equal(publishedFactCount(two), 2);
    assert.equal(showRequirementFit(two), true);
    assert.equal(MIN_PUBLISHED_FACTS, 2);
    // Location and capacity are not part of the module, so they do not count towards it.
    const elsewhere = requirementCards(
      calculateRequirementFit("premium_interiors", { ...NOTHING_PUBLISHED, servingRegions: "Pune", deliverySlots: 2 }),
    );
    assert.equal(showRequirementFit(elsewhere), false);
  });

  it("keeps the module's visibility the same whichever requirement is picked", () => {
    const input = { ...NOTHING_PUBLISHED, designCapability: true, typicalMinInr: 300_000, typicalMaxInr: 900_000 };
    const shown = REQUIREMENT_OPTIONS.map((option) => showRequirementFit(requirementCards(calculateRequirementFit(option.id, input))));
    assert.deepEqual(new Set(shown), new Set([true]));
  });

  it("returns the module's cards in page order", () => {
    const cards = requirementCards(calculateRequirementFit("premium_interiors", NOTHING_PUBLISHED));
    assert.deepEqual(
      cards.map((item) => item.id),
      ["design", "complexity", "budget"],
    );
  });

  it("labels the unknown level as not published", () => {
    assert.equal(FIT_LEVEL_LABELS.unknown, "Not published");
    assert.equal(FIT_LEVEL_LABELS.good, "Good match");
  });
});
