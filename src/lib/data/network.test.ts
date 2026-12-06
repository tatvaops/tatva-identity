import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GIG_OCCUPATIONS, idListFilter, PROFESSIONAL_OCCUPATIONS } from "@/lib/data/network";
import { isGigOccupation } from "@/lib/domain/identiti-routes";
import type { OccupationMode } from "@/lib/types/identity";

describe("people directory partition", () => {
  it("every occupation lands in exactly one directory, matching the public URL rule", () => {
    const all: OccupationMode[] = ["white_collar", "blue_collar", "freelancer", "contractor"];
    for (const mode of all) {
      const inGig = GIG_OCCUPATIONS.includes(mode);
      const inProfessional = PROFESSIONAL_OCCUPATIONS.includes(mode);
      assert.notEqual(inGig, inProfessional, mode);
      assert.equal(inGig, isGigOccupation(mode), mode);
    }
  });
});

describe("idListFilter", () => {
  it("builds a PostgREST list from UUIDs only, de-duplicated", () => {
    assert.equal(
      idListFilter([
        "c0000000-0000-4000-8000-000000000005",
        "c0000000-0000-4000-8000-000000000005",
        "a0000000-0000-4000-8000-000000000001",
      ]),
      "(c0000000-0000-4000-8000-000000000005,a0000000-0000-4000-8000-000000000001)",
    );
  });

  it("drops anything that could change the filter and returns null when nothing is left", () => {
    assert.equal(idListFilter(["x),or(id.neq.0", ""]), null);
    assert.equal(idListFilter([]), null);
  });
});
