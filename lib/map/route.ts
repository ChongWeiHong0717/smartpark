import { dijkstra } from "./dijkstra";
import { buildGraph } from "./graph";
import { pointKey, type Layout, type Point } from "./types";

/** Cells from the entry gate to the slot, both included. */
export type Route = Point[];

function walkBack(prev: Map<string, string>, from: string, to: string): Route {
  const keys = [to];
  let current = to;
  while (current !== from) {
    current = prev.get(current)!;
    keys.push(current);
  }
  return keys.reverse().map((k) => {
    const [x, y] = k.split(",").map(Number);
    return { x: x!, y: y! };
  });
}

/**
 * Shortest route from the entry gate to every slot, keyed by slot key.
 * A slot is null when it cannot be reached or the layout has no single entry gate.
 */
export function routesFromEntrance(layout: Layout): Record<string, Route | null> {
  const routes: Record<string, Route | null> = {};
  const entrances = layout.cells.filter((c) => c.kind === "entrance");
  const graph = buildGraph(layout);
  const source = entrances.length === 1 ? graph.entranceKey : null;
  const { dist, prev } = source ? dijkstra(graph, source) : { dist: new Map<string, number>(), prev: new Map() };

  for (const s of layout.slots) {
    const key = pointKey(s);
    routes[s.key] = source && dist.has(key) ? walkBack(prev, source, key) : null;
  }
  return routes;
}

/** Route from the entry gate to one slot, or null when there is none. */
export function routePoints(layout: Layout, slotKey: string): Route | null {
  return routesFromEntrance(layout)[slotKey] ?? null;
}
