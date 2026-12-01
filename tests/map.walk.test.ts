import { describe, expect, it } from "vitest";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { walkFromAccess } from "@/lib/map/walk";

const byLabel = (rows: string[]) => {
  const layout = parseAsciiLayout(rows);
  const walks = walkFromAccess(layout);
  return Object.fromEntries(layout.slots.map((s) => [s.label, walks[s.key]]));
};

describe("walkFromAccess", () => {
  it("measures steps from each slot to the nearest access point, with the path", () => {
    // Lift on the east wall: A-03 is next to it, A-01 is three steps away.
    const w = byLabel(["#SSSL", "E===X"]);
    expect(w["A-03"]).toMatchObject({ distance: 1, access: { kind: "lift", x: 4, y: 0 } });
    expect(w["A-01"]?.distance).toBe(3);
    expect(w["A-01"]?.path).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
    ]);
  });

  it("picks the closest of several kinds, walking over roads against one-way arrows", () => {
    const w = byLabel(["M#S#S#/", "E<<<<<X"]);
    expect(w["A-01"]).toMatchObject({ distance: 4, access: { kind: "mall_entrance" } });
    expect(w["A-02"]).toMatchObject({ distance: 4, access: { kind: "escalator" } });
  });

  it("does not walk through obstacles, empty ground or other access points", () => {
    const w = byLabel(["S#L", "E=X", "...", "S.."]);
    expect(w["A-01"]?.distance).toBe(4); // around the wall, via the road
    expect(w["A-02"]).toBeNull(); // only empty ground around it
  });

  it("is null everywhere when the carpark has no access points", () => {
    expect(Object.values(byLabel(["#SS#", "E==X"]))).toEqual([null, null]);
  });
});
