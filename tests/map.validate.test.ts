import { describe, expect, it } from "vitest";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { validateLayout } from "@/lib/map/validate";
import { formatRM, parseRMToSen } from "@/lib/money";

const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

describe("validateLayout", () => {
  it("accepts a valid layout and computes route distances", () => {
    const layout = parseAsciiLayout([
      "SSSSS",
      "E====",
      "SSSSB",
      "#####",
      "#####",
    ]);
    const v = validateLayout(layout);
    expect(v.errors).toEqual([]);
    expect(v.warnings).toEqual([]);
    const byLabel = new Map(layout.slots.map((s) => [s.label, v.routeDistances.get(s.key)]));
    expect(byLabel.get("A-01")).toBe(1); // directly above the entrance
    expect(byLabel.get("A-05")).toBe(5);
  });

  it("requires exactly one entry gate", () => {
    const none = validateLayout(parseAsciiLayout(["=====", "S....", ".....", ".....", "....."]));
    expect(none.errors.find((e) => e.code === "entrance")?.message).toBe("Add an entry gate.");
    const two = validateLayout(parseAsciiLayout(["E===E", ".....", ".....", ".....", "....."]));
    expect(two.errors.find((e) => e.code === "entrance")?.message).toBe("Use exactly one entry gate.");
    expect(codes(validateLayout(parseAsciiLayout(["=====", "S....", ".....", ".....", "....."])).errors)).toContain("entrance");
    expect(codes(validateLayout(parseAsciiLayout(["E===E", ".....", ".....", ".....", "....."])).errors)).toContain("entrance");
  });

  it("rejects duplicate labels case-insensitively and bad labels", () => {
    const layout = parseAsciiLayout(["SSE==", ".....", ".....", ".....", "....."]);
    layout.slots[1]!.label = "a-01";
    expect(codes(validateLayout(layout).errors)).toContain("duplicateLabel");
    layout.slots[1]!.label = "bad label!";
    expect(codes(validateLayout(layout).errors)).toContain("label");
  });

  it("rejects overlaps, out-of-bounds items and one-way lanes without a direction", () => {
    const layout = parseAsciiLayout(["E=S..", ".....", ".....", ".....", "....."]);
    layout.cells.push({ x: 2, y: 0, kind: "road" }, { x: 9, y: 9, kind: "road" }, { x: 3, y: 3, kind: "oneway" });
    expect(codes(validateLayout(layout).errors)).toEqual(expect.arrayContaining(["overlap", "bounds", "oneway"]));
  });

  it("warns about slots that face no road or are cut off, and gives them no distance", () => {
    const layout = parseAsciiLayout([
      "E=.==",
      "S#.S.",
      ".....",
      ".....",
      ".....",
    ]);
    const v = validateLayout(layout);
    expect(v.errors).toEqual([]);
    const cutOff = layout.slots.find((s) => s.x === 3)!;
    expect(v.routeDistances.get(cutOff.key)).toBeNull();
    expect(v.warnings.find((w) => w.key === cutOff.key)?.message).toMatch(/cannot be reached/);

    layout.slots[0]!.facing = "E"; // now faces the obstacle
    const v2 = validateLayout(layout);
    expect(v2.warnings.find((w) => w.key === layout.slots[0]!.key)?.message).toMatch(/does not face a road/);
  });
});


describe("money", () => {
  it("parses ringgit into sen", () => {
    expect(parseRMToSen("3")).toBe(300);
    expect(parseRMToSen("3.5")).toBe(350);
    expect(parseRMToSen(" 12.05 ")).toBe(1205);
    expect(parseRMToSen("0")).toBe(0);
  });

  it("rejects invalid amounts", () => {
    for (const bad of ["", "-1", "3.555", "abc", "1,000", "1234567"]) expect(parseRMToSen(bad)).toBeNull();
  });

  it("formats sen", () => {
    expect(formatRM(350)).toBe("RM 3.50");
  });
});
