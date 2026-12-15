import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { groupSkillsByCategory } from "./skill-catalog";

describe("skill catalogue grouping", () => {
  it("groups by category and leaves uncategorised skills last", () => {
    const grouped = groupSkillsByCategory([
      { id: "1", name: "Welding", category: "Trade" },
      { id: "2", name: "BIM", category: null },
      { id: "3", name: "Carpentry", category: " Trade " },
      { id: "4", name: "Estimation", category: "Office" },
    ]);
    assert.deepEqual(
      grouped.map(([category, skills]) => [category, skills.map((skill) => skill.name)]),
      [
        ["Office", ["Estimation"]],
        ["Trade", ["Welding", "Carpentry"]],
        ["Other", ["BIM"]],
      ],
    );
  });
});
