import { describe, expect, it } from "vitest";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { validateLayout } from "@/lib/map/validate";
import { SEED_CARPARKS } from "../prisma/seed-layouts";

describe("seed carpark layouts", () => {
  it("has two carparks with different names and slot prefixes", () => {
    expect(SEED_CARPARKS).toHaveLength(2);
    expect(new Set(SEED_CARPARKS.map((c) => c.name)).size).toBe(2);
    expect(new Set(SEED_CARPARKS.map((c) => c.prefix)).size).toBe(2);
  });

  it.each(SEED_CARPARKS)("$name validates with every slot reachable", ({ rows, prefix }) => {
    const layout = parseAsciiLayout(rows, prefix);
    const { errors, warnings } = validateLayout(layout);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    expect(layout.cells.some((c) => c.kind === "exit")).toBe(true);
    expect(layout.slots.filter((s) => s.isBuffer).length).toBeGreaterThan(0);
    for (const kind of ["mall_entrance", "lift", "escalator"]) expect(layout.cells.some((c) => c.kind === kind)).toBe(true);
  });
});
