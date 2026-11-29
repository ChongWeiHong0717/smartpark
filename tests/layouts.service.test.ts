import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { parseAsciiLayout } from "@/lib/map/ascii";
import type { Layout } from "@/lib/map/types";
import { AuthorizationError } from "@/lib/roles";
import { getCarparkLayout, LAYOUT_CONFLICT, saveLayout } from "@/services/layouts";
import { createUser, resetDb } from "./support/db";
import { createCarpark } from "./support/map";

beforeEach(resetDb);

// 7x5: entrance on the left, slots above and below a road, a one-way exit lane at the bottom.
const ROWS = [
  "#SSSSS#",
  "E=====X",
  "#SSSSB#",
  "#=>>>=#",
  "#######",
];

async function setup() {
  const admin = await createUser("admin");
  const carpark = await createCarpark();
  return { admin, carpark, layout: parseAsciiLayout(ROWS) };
}

function bySlotLabel(saved: { layout: Layout; routeDistances: Record<string, number | null> }) {
  return new Map(saved.layout.slots.map((s) => [s.label, { ...s, distance: saved.routeDistances[s.key] }]));
}

describe("saveLayout", () => {
  it("stores cells, slots, navigation nodes and edges with route distances", async () => {
    const { admin, carpark, layout } = await setup();
    const result = await saveLayout(admin, carpark.id, 0, layout);
    if (!result.ok) throw new Error(result.error);

    expect(result.data.carpark.layoutVersion).toBe(1);
    expect(await db.layoutCell.count({ where: { carparkId: carpark.id } })).toBe(layout.cells.length);
    expect(await db.slot.count({ where: { carparkId: carpark.id } })).toBe(10);

    const nodes = await db.navNode.count({ where: { carparkId: carpark.id } });
    const drivable = layout.cells.filter((c) => c.kind !== "obstacle").length;
    expect(nodes).toBe(drivable + 10);
    expect(await db.navEdge.count({ where: { carparkId: carpark.id } })).toBeGreaterThan(0);

    const slots = bySlotLabel(result.data);
    expect(slots.get("A-01")!.distance).toBe(2); // (1,0): entrance -> (1,1) -> slot
    expect(slots.get("A-05")!.distance).toBe(6);
    expect(slots.get("A-10")!.isBuffer).toBe(true);

    const slotNode = await db.navNode.findFirstOrThrow({ where: { carparkId: carpark.id, x: 1, y: 0 } });
    expect(slotNode).toMatchObject({ kind: "slot", slotId: slots.get("A-01")!.id });
  });

  it("keeps slot ids across saves, updates them and deletes removed slots", async () => {
    const { admin, carpark, layout } = await setup();
    const first = await saveLayout(admin, carpark.id, 0, layout);
    if (!first.ok) throw new Error(first.error);
    const before = bySlotLabel(first.data);

    // Swap two labels, drop one slot, mark one unavailable.
    const next = structuredClone(first.data.layout);
    const a1 = next.slots.find((s) => s.label === "A-01")!;
    const a2 = next.slots.find((s) => s.label === "A-02")!;
    [a1.label, a2.label] = ["A-02", "A-01"];
    next.slots = next.slots.filter((s) => s.label !== "A-03");
    next.slots.find((s) => s.label === "A-04")!.isUnavailable = true;

    const second = await saveLayout(admin, carpark.id, 1, next);
    if (!second.ok) throw new Error(second.error);
    const after = bySlotLabel(second.data);

    expect(after.get("A-02")!.id).toBe(before.get("A-01")!.id);
    expect(after.get("A-01")!.id).toBe(before.get("A-02")!.id);
    expect(after.has("A-03")).toBe(false);
    expect(await db.slot.findUnique({ where: { id: before.get("A-03")!.id } })).toBeNull();
    expect(after.get("A-04")!.isUnavailable).toBe(true);
    expect(after.get("A-04")!.id).toBe(before.get("A-04")!.id);
  });

  it("stores null distance for unreachable slots and reports a warning", async () => {
    const { admin, carpark } = await setup();
    const layout = parseAsciiLayout(["E==.S", "S....", ".....", ".....", "....."]);
    const result = await saveLayout(admin, carpark.id, 0, layout);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.warnings).toHaveLength(1);
    const cutOff = result.data.layout.slots.find((s) => s.x === 4)!;
    expect((await db.slot.findUniqueOrThrow({ where: { id: cutOff.id } })).routeDistance).toBeNull();
  });

  it("rejects an invalid layout without writing anything", async () => {
    const { admin, carpark } = await setup();
    const noEntrance = parseAsciiLayout(["=====", "SSSSS", ".....", ".....", "....."]);
    const result = await saveLayout(admin, carpark.id, 0, noEntrance);
    expect(result).toMatchObject({ ok: false, error: "Add an entry gate." });

    const garbage = await saveLayout(admin, carpark.id, 0, { width: 1000, cells: "nope" });
    expect(garbage.ok).toBe(false);

    expect(await db.layoutCell.count()).toBe(0);
    expect(await db.slot.count()).toBe(0);
    expect((await db.carpark.findUniqueOrThrow({ where: { id: carpark.id } })).layoutVersion).toBe(0);
  });

  it("rejects a save based on a stale version", async () => {
    const { admin, carpark, layout } = await setup();
    expect((await saveLayout(admin, carpark.id, 0, layout)).ok).toBe(true);
    expect(await saveLayout(admin, carpark.id, 0, layout)).toEqual({ ok: false, error: LAYOUT_CONFLICT, conflict: true });
  });

  it("lets exactly one of two concurrent saves with the same version win", async () => {
    const { admin, carpark, layout } = await setup();
    const results = await Promise.all([
      saveLayout(admin, carpark.id, 0, layout),
      saveLayout(admin, carpark.id, 0, layout),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.conflict)).toHaveLength(1);
    expect(await db.slot.count()).toBe(10);
    expect((await db.carpark.findUniqueOrThrow({ where: { id: carpark.id } })).layoutVersion).toBe(1);
  });

  it("rejects non-admins and unknown carparks", async () => {
    const { carpark, layout } = await setup();
    for (const role of ["customer", "security"] as const) {
      const actor = await createUser(role);
      await expect(saveLayout(actor, carpark.id, 0, layout)).rejects.toThrow(AuthorizationError);
    }
    const admin = await createUser("admin");
    expect(await saveLayout(admin, 99999, 0, layout)).toMatchObject({ ok: false, error: "Carpark not found." });
    expect(await db.slot.count()).toBe(0);
  });
});

describe("getCarparkLayout", () => {
  it("is readable by every role and returns null for unknown ids", async () => {
    const { admin, carpark, layout } = await setup();
    await saveLayout(admin, carpark.id, 0, layout);
    for (const role of ["customer", "security", "admin"] as const) {
      const actor = await createUser(role);
      const result = await getCarparkLayout(actor, carpark.id);
      expect(result?.layout.slots).toHaveLength(10);
      expect(result?.carpark.name).toBe("Test Carpark");
    }
    expect(await getCarparkLayout(admin, 99999)).toBeNull();
    expect(await getCarparkLayout(admin, "abc")).toBeNull();
  });

  it("returns a route from the entry gate for every slot, matching its stored distance", async () => {
    const { admin, carpark, layout } = await setup();
    await saveLayout(admin, carpark.id, 0, layout);
    const customer = await createUser("customer");
    const result = (await getCarparkLayout(customer, carpark.id))!;
    for (const s of result.layout.slots) {
      const route = result.routes[s.key]!;
      expect(route[0]).toEqual({ x: 0, y: 1 });
      expect(route.at(-1)).toEqual({ x: s.x, y: s.y });
      expect(route.length - 1).toBe(result.routeDistances[s.key]);
    }
  });
});
