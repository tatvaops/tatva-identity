import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { employmentTypeLabel, parseEasyApply, parseEmploymentType } from "./opening-filters";

describe("opening filters", () => {
  it("keeps only known employment types", () => {
    assert.equal(parseEmploymentType("contract"), "contract");
    assert.equal(parseEmploymentType("freelance"), undefined);
    assert.equal(employmentTypeLabel("part_time"), "Part time");
  });

  it("treats easy apply as an explicit opt-in", () => {
    assert.equal(parseEasyApply("1"), true);
    assert.equal(parseEasyApply("true"), true);
    assert.equal(parseEasyApply("yes"), false);
    assert.equal(parseEasyApply(undefined), false);
  });
});
