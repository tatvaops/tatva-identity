/**
 * Layout and filtering for the work-graph explorer. Each kind of link gets
 * its own sector around the member so people, organisations and projects
 * stay visually grouped, and no two nodes ever overlap. No scoring.
 */

export const GRAPH_NODE_KINDS = ["worked_with", "colleague", "organisation", "project"] as const;
export type GraphNodeKind = (typeof GRAPH_NODE_KINDS)[number];

export type GraphItem = { id: string; kind: GraphNodeKind; label: string };

export type Point = { x: number; y: number };

/** Sector centre (degrees, 0 = right, clockwise) for each kind. */
const SECTOR_CENTRE: Record<GraphNodeKind, number> = {
  worked_with: 270,
  colleague: 200,
  organisation: 110,
  project: 20,
};

/**
 * Explorer nodes are wide pills (up to 13rem by about 38px), so points on an
 * arc collide long before the arc looks full. Slots sit on a brick grid
 * instead: one pill per cell, odd rows shifted half a column. Two different
 * cells are always a full pill apart, so nodes can never cover each other.
 */
export const GRAPH_NODE_BOX = { width: 208, height: 38 } as const;
const COLUMN_WIDTH = GRAPH_NODE_BOX.width + 16;
const ROW_HEIGHT = GRAPH_NODE_BOX.height + 14;
/** Nothing is placed closer to the member than this. */
const CLEAR_RADIUS = 200;
/** Columns are much wider than rows; weigh x down so sectors grow evenly rather than as one tall stack. */
const X_WEIGHT = 0.5;

function angularDistance(a: number, b: number) {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}

/** The kind whose sector centre is nearest to this direction. Every direction belongs to exactly one kind. */
function sectorOf(x: number, y: number): GraphNodeKind {
  const degrees = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  let best: GraphNodeKind = GRAPH_NODE_KINDS[0];
  for (const kind of GRAPH_NODE_KINDS) {
    if (angularDistance(degrees, SECTOR_CENTRE[kind]) < angularDistance(degrees, SECTOR_CENTRE[best])) best = kind;
  }
  return best;
}

/** Free grid cells for each kind's sector, nearest to the member first. */
function sectorSlots(reach: number): Record<GraphNodeKind, Point[]> {
  const slots: Record<GraphNodeKind, Point[]> = { worked_with: [], colleague: [], organisation: [], project: [] };
  for (let row = -reach * 4; row <= reach * 4; row += 1) {
    const shift = row % 2 === 0 ? 0 : COLUMN_WIDTH / 2;
    for (let column = -reach - 1; column <= reach; column += 1) {
      const x = column * COLUMN_WIDTH + shift;
      const y = row * ROW_HEIGHT;
      if (Math.hypot(x, y) < CLEAR_RADIUS) continue;
      slots[sectorOf(x, y)].push({ x, y });
    }
  }
  const weight = (point: Point) => Math.hypot(point.x * X_WEIGHT, point.y);
  for (const kind of GRAPH_NODE_KINDS) {
    slots[kind].sort((a, b) => weight(a) - weight(b) || a.y - b.y || a.x - b.x);
  }
  return slots;
}

/** Lay items out around a centre point, one sector per kind, filling each sector outwards from the member. */
export function radialLayout(items: GraphItem[], centre: Point = { x: 0, y: 0 }): Map<string, Point> {
  const positions = new Map<string, Point>();
  const groups = GRAPH_NODE_KINDS.map((kind) => ({ kind, group: items.filter((item) => item.kind === kind) }));
  let reach = 3 + Math.ceil(Math.sqrt(items.length));
  let slots = sectorSlots(reach);
  // The grid is sized generously; widen it in the unlikely case one sector still runs out.
  while (groups.some(({ kind, group }) => group.length > slots[kind].length)) {
    reach *= 2;
    slots = sectorSlots(reach);
  }
  for (const { kind, group } of groups) {
    group.forEach((item, index) => {
      const slot = slots[kind][index];
      positions.set(item.id, { x: Math.round(centre.x + slot.x), y: Math.round(centre.y + slot.y) });
    });
  }
  return positions;
}

export function normalizeGraphQuery(query: string) {
  return query.normalize("NFKD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

/** True when every word of the query appears in the label. Empty queries match nothing. */
export function matchesGraphQuery(label: string, query: string) {
  const needle = normalizeGraphQuery(query);
  if (!needle) return false;
  const haystack = normalizeGraphQuery(label);
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}

export function countByKind(items: GraphItem[]): Record<GraphNodeKind, number> {
  const counts: Record<GraphNodeKind, number> = { worked_with: 0, colleague: 0, organisation: 0, project: 0 };
  for (const item of items) counts[item.kind] += 1;
  return counts;
}

/**
 * People can be both a co-contributor and a colleague. Keep the stronger,
 * project-evidenced link ("worked with") and drop the duplicate.
 */
export function dedupeGraphItems(items: GraphItem[]): GraphItem[] {
  const seen = new Set<string>();
  const order: GraphNodeKind[] = ["worked_with", "colleague", "organisation", "project"];
  const sorted = [...items].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const kept = new Set<GraphItem>();
  for (const item of sorted) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    kept.add(item);
  }
  return items.filter((item) => kept.has(item));
}
