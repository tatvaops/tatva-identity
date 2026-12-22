import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { operatingYears, projectDelivery, type ProjectFactRow } from "./service-brand-facts";

const BRAND = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function row(id: string, status: ProjectFactRow["status"], client: string | null, contractor: string | null): ProjectFactRow {
  return { id, status, clientOrganisationId: client, mainContractorId: contractor };
}

describe("operatingYears", () => {
  it("counts whole calendar years since founding", () => {
    assert.equal(operatingYears(2016, new Date("2026-06-15T06:00:00Z")), 10);
    assert.equal(operatingYears(2025, new Date("2026-06-15T06:00:00Z")), 1);
  });

  it("uses India's calendar, whatever the server clock's zone", () => {
    // 19:00 UTC on 31 December is already 00:30 on 1 January in India.
    assert.equal(operatingYears(2016, new Date("2025-12-31T19:00:00Z")), 10);
    // 18:00 UTC on 31 December is still 23:30 on 31 December in India.
    assert.equal(operatingYears(2016, new Date("2025-12-31T18:00:00Z")), 9);
  });

  it("shows nothing for the founding year, a future year, or no year", () => {
    const now = new Date("2026-03-01T00:00:00Z");
    assert.equal(operatingYears(2026, now), null);
    assert.equal(operatingYears(2030, now), null);
    assert.equal(operatingYears(null, now), null);
    assert.equal(operatingYears(undefined, now), null);
    assert.equal(operatingYears(2016.5, now), null);
    assert.equal(operatingYears(2016, new Date(Number.NaN)), null);
  });
});

describe("projectDelivery", () => {
  it("counts only completed projects the brand built as main contractor", () => {
    const delivery = projectDelivery(BRAND, [
      row("built", "completed", OTHER, BRAND),
      row("commissioned", "completed", BRAND, OTHER),
      row("running", "in_progress", OTHER, BRAND),
      row("handing-over", "handover", null, BRAND),
    ]);
    assert.deepEqual(delivery.deliveredIds, ["built"]);
  });

  it("records the brand's role and the status of each linked project", () => {
    const delivery = projectDelivery(BRAND, [
      row("built", "completed", OTHER, BRAND),
      row("commissioned", "completed", BRAND, OTHER),
      row("own-build", "completed", BRAND, BRAND),
    ]);
    assert.deepEqual(delivery.byId, {
      built: { status: "completed", role: "main_contractor" },
      commissioned: { status: "completed", role: "client" },
      "own-build": { status: "completed", role: "client_and_contractor" },
    });
    // Building its own project still counts as delivered work.
    assert.deepEqual(delivery.deliveredIds, ["built", "own-build"]);
  });

  it("ignores rows that do not name the brand and repeated rows", () => {
    const delivery = projectDelivery(BRAND, [
      row("elsewhere", "completed", OTHER, OTHER),
      row("built", "completed", null, BRAND),
      row("built", "completed", null, BRAND),
    ]);
    assert.deepEqual(Object.keys(delivery.byId), ["built"]);
    assert.deepEqual(delivery.deliveredIds, ["built"]);
  });

  it("returns nothing delivered for a brand with no linked projects", () => {
    assert.deepEqual(projectDelivery(BRAND, []), { deliveredIds: [], byId: {}, complete: true });
  });

  it("marks a read that stopped at its page size as incomplete", () => {
    const rows = [row("built", "completed", null, BRAND), row("running", "in_progress", null, BRAND)];
    assert.equal(projectDelivery(BRAND, rows).complete, true);
    assert.equal(projectDelivery(BRAND, rows, 2).complete, true);
    assert.equal(projectDelivery(BRAND, rows, 140).complete, false);
  });
});
