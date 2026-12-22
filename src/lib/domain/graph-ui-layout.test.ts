import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GRAPH_NODE_BOX,
  GRAPH_NODE_KINDS,
  countByKind,
  dedupeGraphItems,
  matchesGraphQuery,
  radialLayout,
  type GraphItem,
  type GraphNodeKind,
} from "./graph-ui-layout";

const items: GraphItem[] = [
  { id: "p1", kind: "worked_with", label: "Asha Rao" },
  { id: "p2", kind: "colleague", label: "Vikram Iyer" },
  { id: "p1", kind: "colleague", label: "Asha Rao" },
  { id: "o1", kind: "organisation", label: "Prestige Builders" },
  { id: "j1", kind: "project", label: "Whitefield Villa Fit-out" },
];

describe("work graph layout", () => {
  it("places every unique item at a distinct point away from the centre", () => {
    const unique = dedupeGraphItems(items);
    const many: GraphItem[] = Array.from({ length: 20 }, (_, index) => ({
      id: `w${index}`,
      kind: "worked_with",
      label: `Person ${index}`,
    }));
    const positions = radialLayout([...unique, ...many]);
    assert.equal(positions.size, unique.length + many.length);
    const keys = new Set([...positions.values()].map((point) => `${point.x}:${point.y}`));
    assert.equal(keys.size, positions.size);
    for (const point of positions.values()) assert.ok(Math.hypot(point.x, point.y) >= 200);
  });

  it("never lets two node pills overlap, or cover the member in the middle", () => {
    const build = (counts: Record<GraphNodeKind, number>): GraphItem[] =>
      GRAPH_NODE_KINDS.flatMap((kind) =>
        Array.from({ length: counts[kind] }, (_, index) => ({ id: `${kind}-${index}`, kind, label: `${kind} ${index}` })),
      );
    const cases: Record<GraphNodeKind, number>[] = [
      { worked_with: 7, colleague: 3, organisation: 0, project: 0 },
      { worked_with: 2, colleague: 2, organisation: 2, project: 2 },
      { worked_with: 7, colleague: 7, organisation: 7, project: 7 },
      { worked_with: 0, colleague: 0, organisation: 40, project: 1 },
      { worked_with: 60, colleague: 45, organisation: 12, project: 80 },
    ];
    for (const counts of cases) {
      const points = [{ x: 0, y: 0 }, ...radialLayout(build(counts)).values()];
      assert.equal(points.length, 1 + Object.values(counts).reduce((sum, count) => sum + count, 0));
      for (let a = 0; a < points.length; a += 1) {
        for (let b = a + 1; b < points.length; b += 1) {
          const apart =
            Math.abs(points[a].x - points[b].x) >= GRAPH_NODE_BOX.width ||
            Math.abs(points[a].y - points[b].y) >= GRAPH_NODE_BOX.height;
          assert.ok(apart, `${JSON.stringify(points[a])} overlaps ${JSON.stringify(points[b])}`);
        }
      }
    }
  });

  it("keeps each kind on its own side of the member", () => {
    const positions = radialLayout([
      { id: "w", kind: "worked_with", label: "W" },
      { id: "c", kind: "colleague", label: "C" },
      { id: "o", kind: "organisation", label: "O" },
      { id: "p", kind: "project", label: "P" },
    ]);
    assert.ok((positions.get("w")?.y ?? 0) < 0);
    assert.ok((positions.get("c")?.x ?? 0) < 0);
    assert.ok((positions.get("o")?.y ?? 0) > 0);
    assert.ok((positions.get("p")?.x ?? 0) > 0);
  });

  it("offsets positions by the given centre", () => {
    const item: GraphItem = { id: "w", kind: "worked_with", label: "W" };
    const base = radialLayout([item]).get("w");
    const moved = radialLayout([item], { x: 100, y: -50 }).get("w");
    assert.ok(base && moved);
    assert.deepEqual(moved, { x: base.x + 100, y: base.y - 50 });
  });

  it("keeps the stronger link when a person appears twice", () => {
    const unique = dedupeGraphItems(items);
    assert.equal(unique.length, 4);
    assert.equal(unique.find((item) => item.id === "p1")?.kind, "worked_with");
  });

  it("counts by kind", () => {
    assert.deepEqual(countByKind(dedupeGraphItems(items)), { worked_with: 1, colleague: 1, organisation: 1, project: 1 });
  });
});

describe("work graph search", () => {
  it("matches every word, ignoring case and accents", () => {
    assert.equal(matchesGraphQuery("Whitefield Villa Fit-out", "villa white"), true);
    assert.equal(matchesGraphQuery("José Mathew", "jose"), true);
    assert.equal(matchesGraphQuery("Asha Rao", "vikram"), false);
    assert.equal(matchesGraphQuery("Asha Rao", "   "), false);
  });
});
