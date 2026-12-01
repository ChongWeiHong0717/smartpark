import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { AuthorizationError } from "@/lib/roles";
import { CARPARK_NOT_FOUND, createCarpark, deleteCarpark, listCarparks, NAME_TAKEN, updateCarpark } from "@/services/carparks";
import { saveLayout } from "@/services/layouts";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

async function newCarpark(name = "Basement 1", hourlyRate = "3.50") {
  const admin = await createUser("admin");
  const result = await createCarpark(admin, { name, hourlyRate });
  if (!result.ok) throw new Error(result.error);
  return { admin, carpark: result.data };
}

describe("createCarpark", () => {
  it("stores the rate in sen with an empty default-size layout", async () => {
    const { carpark } = await newCarpark("  Basement 1  ", "3.5");
    expect(carpark).toMatchObject({ name: "Basement 1", hourlyRateSen: 350 });
    const row = await db.carpark.findUniqueOrThrow({ where: { id: carpark.id } });
    expect(row).toMatchObject({ gridWidth: 20, gridHeight: 12, layoutVersion: 0 });
  });

  it("rejects a duplicate name regardless of case", async () => {
    const { admin } = await newCarpark("Basement 1");
    expect(await createCarpark(admin, { name: "BASEMENT 1", hourlyRate: "2" })).toEqual({
      ok: false,
      error: NAME_TAKEN,
      field: "name",
    });
    expect(await db.carpark.count()).toBe(1);
  });

  it("validates the name and rate", async () => {
    const admin = await createUser("admin");
    for (const hourlyRate of ["", "-1", "3.555", "abc", "1000.01"]) {
      expect(await createCarpark(admin, { name: "A", hourlyRate })).toMatchObject({ ok: false, field: "hourlyRate" });
    }
    expect(await createCarpark(admin, { name: "  ", hourlyRate: "3" })).toMatchObject({ ok: false, field: "name" });
    expect(await createCarpark(admin, { name: "x".repeat(61), hourlyRate: "3" })).toMatchObject({ ok: false, field: "name" });
    expect(await createCarpark(admin, { name: "Free", hourlyRate: "0" })).toMatchObject({ ok: true, data: { hourlyRateSen: 0 } });
    expect(await db.carpark.count()).toBe(1);
  });
});

describe("updateCarpark", () => {
  it("renames and changes the rate without touching the layout", async () => {
    const { admin, carpark } = await newCarpark();
    await saveLayout(admin, carpark.id, 0, parseAsciiLayout(["E====", "SSSSS", ".....", ".....", "....."]));

    const result = await updateCarpark(admin, carpark.id, { name: "Level G", hourlyRate: "4.00" });
    expect(result).toEqual({ ok: true, data: { id: carpark.id, name: "Level G", hourlyRateSen: 400 } });
    expect(await db.slot.count({ where: { carparkId: carpark.id } })).toBe(5);
  });

  it("rejects a name another carpark uses, and unknown carparks", async () => {
    const { admin, carpark } = await newCarpark("A");
    await createCarpark(admin, { name: "B", hourlyRate: "1" });
    expect(await updateCarpark(admin, carpark.id, { name: "b", hourlyRate: "1" })).toMatchObject({ ok: false, error: NAME_TAKEN });
    expect(await updateCarpark(admin, carpark.id, { name: "a", hourlyRate: "1" })).toMatchObject({ ok: true });
    expect(await updateCarpark(admin, 99999, { name: "C", hourlyRate: "1" })).toEqual({ ok: false, error: CARPARK_NOT_FOUND });
  });
});

describe("deleteCarpark", () => {
  it("deletes the carpark with its cells, slots and navigation graph", async () => {
    const { admin, carpark } = await newCarpark();
    await saveLayout(admin, carpark.id, 0, parseAsciiLayout(["E====", "SSSSS", ".....", ".....", "....."]));

    expect(await deleteCarpark(admin, carpark.id)).toEqual({ ok: true, data: null });
    for (const count of [db.carpark.count(), db.slot.count(), db.layoutCell.count(), db.navNode.count(), db.navEdge.count()]) {
      expect(await count).toBe(0);
    }
    expect(await deleteCarpark(admin, carpark.id)).toEqual({ ok: false, error: CARPARK_NOT_FOUND });
  });
});

describe("access", () => {
  it("lets every role list carparks with slot counts, but only admins write", async () => {
    const { admin, carpark } = await newCarpark("A");
    // 3 normal, 1 buffer, 1 unavailable, 1 cut off.
    await saveLayout(admin, carpark.id, 0, parseAsciiLayout(["E====.=", "SSSBU.S", ".......", ".......", "......."]));

    for (const role of ["customer", "security"] as const) {
      const actor = await createUser(role);
      expect(await listCarparks(actor)).toEqual([
        {
          id: carpark.id,
          name: "A",
          hourlyRateSen: 350,
          slotCount: 6,
          bufferCount: 1,
          unavailableCount: 1,
          unreachableCount: 1,
          assignableCount: 3,
          freeNowCount: 3,
        },
      ]);
      await expect(createCarpark(actor, { name: "X", hourlyRate: "1" })).rejects.toThrow(AuthorizationError);
      await expect(updateCarpark(actor, carpark.id, { name: "X", hourlyRate: "1" })).rejects.toThrow(AuthorizationError);
      await expect(deleteCarpark(actor, carpark.id)).rejects.toThrow(AuthorizationError);
    }
    expect((await db.carpark.findUniqueOrThrow({ where: { id: carpark.id } })).name).toBe("A");
  });
});
