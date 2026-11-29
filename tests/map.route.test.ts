import { describe, expect, it } from "vitest";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { routePoints, routesFromEntrance, type Route } from "@/lib/map/route";
import { validateLayout } from "@/lib/map/validate";
import type { Layout } from "@/lib/map/types";

function slotKey(layout: Layout, label: string) {
  return layout.slots.find((s) => s.label === label)!.key;
}

function expectConnected(route: Route) {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!;
    const b = route[i]!;
    expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBe(1);
  }
}

describe("routesFromEntrance", () => {
  it("runs from the entry gate to the slot one orthogonal cell at a time", () => {
    const layout = parseAsciiLayout(["#SSS#", "E===X", "#####", "#####", "#####"]);
    const route = routePoints(layout, slotKey(layout, "A-03"))!;
    expect(route[0]).toEqual({ x: 0, y: 1 });
    expect(route.at(-1)).toEqual({ x: 3, y: 0 });
    expectConnected(route);
    expect(route).toHaveLength(5);
  });

  it("follows one-way lanes instead of the shorter way against the arrow", () => {
    // The direct way east from the entrance is blocked by an arrow pointing back at it.
    const layout = parseAsciiLayout(["E<=S", "=.=.", "===.", "....", "...."]);
    const route = routePoints(layout, slotKey(layout, "A-01"))!;
    expect(route.map((p) => `${p.x},${p.y}`)).toEqual(["0,0", "0,1", "0,2", "1,2", "2,2", "2,1", "2,0", "3,0"]);
  });

  it("returns null for a slot that cannot be reached", () => {
    const layout = parseAsciiLayout(["E=.==", "S...S", ".....", ".....", "....."]);
    const routes = routesFromEntrance(layout);
    expect(routes[slotKey(layout, "A-01")]).not.toBeNull();
    expect(routes[slotKey(layout, "A-02")]).toBeNull();
  });

  it("matches the route distance stored by validation", () => {
    const layout = parseAsciiLayout(["#SSSSS#", "E=====X", "#SSSSB#", "#=>>>=#", "#######"]);
    const { routeDistances } = validateLayout(layout);
    const routes = routesFromEntrance(layout);
    for (const s of layout.slots) {
      expect(routes[s.key]!.length - 1).toBe(routeDistances.get(s.key));
    }
  });

  it("gives no routes without exactly one entry gate", () => {
    const none = parseAsciiLayout(["=S===", ".....", ".....", ".....", "....."]);
    expect(Object.values(routesFromEntrance(none))).toEqual([null]);
    const two = parseAsciiLayout(["ES=E=", ".....", ".....", ".....", "....."]);
    expect(Object.values(routesFromEntrance(two))).toEqual([null]);
  });
});
