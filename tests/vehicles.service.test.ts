import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AuthorizationError } from "@/lib/roles";
import {
  addVehicle,
  listVehicles,
  PLATE_ALREADY_ADDED,
  removeVehicle,
  VEHICLE_NOT_FOUND,
} from "@/services/vehicles";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

describe("vehicles", () => {
  it("stores the plate normalized", async () => {
    const customer = await createUser("customer");
    const result = await addVehicle(customer, "wxy 1234");
    expect(result).toMatchObject({ ok: true, data: { plateNumber: "WXY1234" } });
  });

  it("rejects an invalid plate without writing", async () => {
    const customer = await createUser("customer");
    const result = await addVehicle(customer, "###");
    expect(result).toMatchObject({ ok: false, field: "plateNumber" });
    expect(await db.vehicle.count()).toBe(0);
  });

  it("rejects the same plate twice on one account, even formatted differently", async () => {
    const customer = await createUser("customer");
    await addVehicle(customer, "WXY1234");
    const result = await addVehicle(customer, "wxy-1234");
    expect(result).toEqual({ ok: false, error: PLATE_ALREADY_ADDED, field: "plateNumber" });
    expect(await db.vehicle.count()).toBe(1);
  });

  it("allows the same plate on two accounts", async () => {
    const a = await createUser("customer");
    const b = await createUser("customer");
    expect((await addVehicle(a, "WXY1234")).ok).toBe(true);
    expect((await addVehicle(b, "WXY1234")).ok).toBe(true);
  });

  it("lists only the actor's own vehicles", async () => {
    const a = await createUser("customer");
    const b = await createUser("customer");
    await addVehicle(a, "AAA111");
    await addVehicle(a, "AAA222");
    await addVehicle(b, "BBB111");

    expect((await listVehicles(a)).map((v) => v.plateNumber)).toEqual(["AAA111", "AAA222"]);
    expect((await listVehicles(b)).map((v) => v.plateNumber)).toEqual(["BBB111"]);
  });

  it("removes the actor's own vehicle", async () => {
    const customer = await createUser("customer");
    const added = await addVehicle(customer, "WXY1234");
    if (!added.ok) throw new Error("setup failed");

    expect(await removeVehicle(customer, String(added.data.id))).toEqual({ ok: true, data: null });
    expect(await db.vehicle.count()).toBe(0);
  });

  it("does not remove another customer's vehicle", async () => {
    const owner = await createUser("customer");
    const other = await createUser("customer");
    const added = await addVehicle(owner, "WXY1234");
    if (!added.ok) throw new Error("setup failed");

    expect(await removeVehicle(other, added.data.id)).toEqual({ ok: false, error: VEHICLE_NOT_FOUND });
    expect(await removeVehicle(other, "not-a-number")).toEqual({ ok: false, error: VEHICLE_NOT_FOUND });
    expect(await db.vehicle.count()).toBe(1);
  });

  it("rejects security and admin actors", async () => {
    for (const role of ["security", "admin"] as const) {
      const actor = await createUser(role);
      await expect(listVehicles(actor)).rejects.toThrow(AuthorizationError);
      await expect(addVehicle(actor, "WXY1234")).rejects.toThrow(AuthorizationError);
      await expect(removeVehicle(actor, 1)).rejects.toThrow(AuthorizationError);
    }
    expect(await db.vehicle.count()).toBe(0);
  });
});
