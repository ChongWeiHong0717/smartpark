import { DIRS, isDrivable, isPedestrian, pointKey, step, type Layout, type PedestrianKind, type Point } from "./types";

export type AccessPoint = Point & { kind: PedestrianKind };

/** The nearest walk-in access point from a slot, and the walking path between them. */
export type WalkInfo = {
  access: AccessPoint;
  /** Steps from the slot to the access point. */
  distance: number;
  /** Cells from the slot to the access point, both included. */
  path: Point[];
};

/**
 * Walking distance from every slot to its nearest mall entrance, lift or escalator, keyed by slot key.
 * People walk in four directions over roads (ignoring one-way arrows), gates and slots, but not
 * through obstacles, empty ground or other access points. Null when no access point can be reached,
 * including when the carpark has none. Ties go to the access point first in reading order.
 */
export function walkFromAccess(layout: Layout): Record<string, WalkInfo | null> {
  const kindAt = new Map(layout.cells.map((c) => [pointKey(c), c.kind]));
  const slotAt = new Set(layout.slots.map(pointKey));
  const walkable = (p: Point) => slotAt.has(pointKey(p)) || isDrivable(kindAt.get(pointKey(p)));

  const sources: AccessPoint[] = layout.cells
    .filter((c) => isPedestrian(c.kind))
    .map((c) => ({ x: c.x, y: c.y, kind: c.kind as PedestrianKind }))
    .sort((a, b) => a.y - b.y || a.x - b.x);

  // Multi-source breadth-first search: every cell learns its distance to the nearest source.
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const origin = new Map<string, AccessPoint>();
  const queue: Point[] = [];
  for (const s of sources) {
    const key = pointKey(s);
    dist.set(key, 0);
    origin.set(key, s);
    queue.push(s);
  }
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!;
    const key = pointKey(cell);
    for (const d of DIRS) {
      const next = step(cell, d);
      const nextKey = pointKey(next);
      if (dist.has(nextKey) || !walkable(next)) continue;
      dist.set(nextKey, dist.get(key)! + 1);
      prev.set(nextKey, key);
      origin.set(nextKey, origin.get(key)!);
      queue.push(next);
    }
  }

  const result: Record<string, WalkInfo | null> = {};
  for (const slot of layout.slots) {
    const key = pointKey(slot);
    if (!dist.has(key)) {
      result[slot.key] = null;
      continue;
    }
    const path: Point[] = [];
    let current: string | undefined = key;
    while (current !== undefined) {
      const [x, y] = current.split(",").map(Number);
      path.push({ x: x!, y: y! });
      current = prev.get(current);
    }
    result[slot.key] = { access: origin.get(key)!, distance: dist.get(key)!, path };
  }
  return result;
}

export const ACCESS_LABEL: Record<PedestrianKind, string> = {
  mall_entrance: "mall entrance",
  lift: "lift",
  escalator: "escalator",
};
