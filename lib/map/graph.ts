import { DIRS, isDrivable, opposite, pointKey, step, type Cell, type Layout } from "./types";

export type GraphNode = {
  key: string;
  x: number;
  y: number;
  kind: "road" | "entrance" | "exit" | "slot";
  slotKey?: string;
};
export type GraphEdge = { from: string; to: string; weight: number };
export type Graph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  adjacency: Map<string, { to: string; weight: number }[]>;
  entranceKey: string | null;
};

const STEP_WEIGHT = 1;

/**
 * Builds the directed navigation graph from a layout.
 * - Road, one-way, entrance and exit cells are nodes; each connects to its drivable orthogonal neighbours.
 * - A one-way cell may only be left in its arrow direction and cannot be entered against the arrow.
 * - A slot is a dead-end node reached only from the drivable cell on its facing side (both directions).
 */
export function buildGraph(layout: Layout): Graph {
  const cellAt = new Map<string, Cell>();
  for (const c of layout.cells) cellAt.set(pointKey(c), c);

  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  let entranceKey: string | null = null;

  for (const c of layout.cells) {
    if (!isDrivable(c.kind)) continue;
    const key = pointKey(c);
    const kind = c.kind === "entrance" ? "entrance" : c.kind === "exit" ? "exit" : "road";
    nodes.push({ key, x: c.x, y: c.y, kind });
    if (c.kind === "entrance" && entranceKey === null) entranceKey = key;

    for (const d of DIRS) {
      if (c.kind === "oneway" && d !== c.direction) continue;
      const neighbour = cellAt.get(pointKey(step(c, d)));
      if (!neighbour || !isDrivable(neighbour.kind)) continue;
      if (neighbour.kind === "oneway" && neighbour.direction && d === opposite(neighbour.direction)) continue;
      edges.push({ from: key, to: pointKey(neighbour), weight: STEP_WEIGHT });
    }
  }

  for (const s of layout.slots) {
    const key = pointKey(s);
    nodes.push({ key, x: s.x, y: s.y, kind: "slot", slotKey: s.key });
    const access = cellAt.get(pointKey(step(s, s.facing)));
    if (access && isDrivable(access.kind)) {
      edges.push({ from: pointKey(access), to: key, weight: STEP_WEIGHT });
      edges.push({ from: key, to: pointKey(access), weight: STEP_WEIGHT });
    }
  }

  const adjacency = new Map<string, { to: string; weight: number }[]>();
  for (const n of nodes) adjacency.set(n.key, []);
  for (const e of edges) adjacency.get(e.from)?.push({ to: e.to, weight: e.weight });

  return { nodes, edges, adjacency, entranceKey };
}
