import { describe, expect, it } from "vitest";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { dijkstra, shortestPath } from "@/lib/map/dijkstra";
import { buildGraph } from "@/lib/map/graph";

describe("dijkstra", () => {
  it("finds shortest distances on a grid", () => {
    const g = buildGraph(parseAsciiLayout(["E====", "=...=", "====="]));
    const { dist } = dijkstra(g, "0,0");
    expect(dist.get("4,0")).toBe(4);
    expect(dist.get("4,2")).toBe(6);
    expect(dist.get("2,2")).toBe(4);
  });

  it("follows one-way lanes even when the direct way is shorter", () => {
    // Direct route E -> (2,0) is blocked by an arrow pointing back at the entrance.
    const g = buildGraph(parseAsciiLayout(["E<=", "=.=", "==="]));
    const { dist } = dijkstra(g, "0,0");
    expect(dist.get("2,0")).toBe(6);
    expect(shortestPath(g, "0,0", "2,0")).toEqual(["0,0", "0,1", "0,2", "1,2", "2,2", "2,1", "2,0"]);
  });

  it("leaves unreachable nodes out", () => {
    const g = buildGraph(parseAsciiLayout(["E=.==", "S...S"]));
    const { dist } = dijkstra(g, "0,0");
    expect(dist.get("0,1")).toBe(1); // slot under the entrance
    expect(dist.has("4,1")).toBe(false); // slot under the disconnected road
    expect(shortestPath(g, "0,0", "4,1")).toBeNull();
  });

  it("returns a path to itself and handles an unknown source", () => {
    const g = buildGraph(parseAsciiLayout(["E="]));
    expect(shortestPath(g, "0,0", "0,0")).toEqual(["0,0"]);
    expect(dijkstra(g, "9,9").dist.size).toBe(0);
  });

  it("is deterministic when several shortest paths exist", () => {
    const g = buildGraph(parseAsciiLayout(["E==", "===", "==="]));
    const first = shortestPath(g, "0,0", "2,2");
    for (let i = 0; i < 5; i++) expect(shortestPath(g, "0,0", "2,2")).toEqual(first);
    expect(first).toHaveLength(5);
  });
});
