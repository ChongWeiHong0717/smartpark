import { describe, expect, it } from "vitest";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { buildGraph } from "@/lib/map/graph";

function hasEdge(graph: ReturnType<typeof buildGraph>, from: string, to: string) {
  return graph.edges.some((e) => e.from === from && e.to === to);
}

describe("buildGraph", () => {
  it("connects two-way roads in both directions", () => {
    const g = buildGraph(parseAsciiLayout(["E=="]));
    expect(hasEdge(g, "0,0", "1,0")).toBe(true);
    expect(hasEdge(g, "1,0", "0,0")).toBe(true);
    expect(hasEdge(g, "1,0", "2,0")).toBe(true);
    expect(hasEdge(g, "2,0", "1,0")).toBe(true);
    expect(g.entranceKey).toBe("0,0");
  });

  it("leaves mall entrances, lifts and escalators out of the driving graph", () => {
    const layout = parseAsciiLayout(["E=M=L=/"]);
    expect(layout.cells.map((c) => c.kind)).toEqual(["entrance", "road", "mall_entrance", "road", "lift", "road", "escalator"]);
    const g = buildGraph(layout);
    expect(g.nodes.map((n) => n.key)).toEqual(["0,0", "1,0", "3,0", "5,0"]);
    expect(hasEdge(g, "1,0", "3,0")).toBe(false);
  });

  it("only lets traffic leave a one-way cell in its arrow direction", () => {
    const g = buildGraph(parseAsciiLayout(["=>=", ".=."]));
    expect(hasEdge(g, "1,0", "2,0")).toBe(true); // along the arrow
    expect(hasEdge(g, "1,0", "0,0")).toBe(false); // backwards
    expect(hasEdge(g, "1,0", "1,1")).toBe(false); // sideways out
  });

  it("does not let traffic enter a one-way cell against its arrow", () => {
    const g = buildGraph(parseAsciiLayout(["=>="]));
    expect(hasEdge(g, "0,0", "1,0")).toBe(true); // entering with the arrow
    expect(hasEdge(g, "2,0", "1,0")).toBe(false); // entering against it
  });

  it("allows entering a one-way cell from the side", () => {
    const g = buildGraph(parseAsciiLayout([".=.", "=>="]));
    expect(hasEdge(g, "1,0", "1,1")).toBe(true);
  });

  it("connects a slot only to the road on its facing side, in both directions", () => {
    const layout = parseAsciiLayout(["S", "=", "S"]);
    // Top slot faces S (the road below), bottom slot faces N.
    expect(layout.slots.map((s) => s.facing)).toEqual(["S", "N"]);
    const g = buildGraph(layout);
    expect(hasEdge(g, "0,1", "0,0")).toBe(true);
    expect(hasEdge(g, "0,0", "0,1")).toBe(true);
    expect(g.edges.filter((e) => e.from === "0,0" || e.to === "0,0")).toHaveLength(2);
  });

  it("never routes through a slot", () => {
    const layout = parseAsciiLayout(["=S="]);
    layout.slots[0]!.facing = "W";
    const g = buildGraph(layout);
    expect(hasEdge(g, "1,0", "2,0")).toBe(false);
    expect(hasEdge(g, "1,0", "0,0")).toBe(true);
  });

  it("gives a slot that faces an obstacle no edges", () => {
    const layout = parseAsciiLayout(["#", "S", "."]);
    layout.slots[0]!.facing = "N";
    const g = buildGraph(layout);
    expect(g.edges).toHaveLength(0);
  });
});
