import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { AuthorizationError } from "@/lib/roles";
import { balanceOf, getMyBalance, listLedger, listMyEntries, topUp } from "@/services/credits";
import { deleteCarpark } from "@/services/carparks";
import { getSettings, updateSettings } from "@/services/settings";
import { booking, bookingCarpark, customerWithCredit, NOW } from "./support/booking";
import { createReservation } from "@/services/reservations";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

describe("topUp", () => {
  it("adds credit as a ledger entry and the balance is the sum of entries", async () => {
    const customer = await createUser("customer");
    expect(await getMyBalance(customer)).toBe(0);
    expect(await topUp(customer, "20")).toEqual({ ok: true, data: { amountSen: 2000, balanceSen: 2000 } });
    expect(await topUp(customer, "15.50")).toEqual({ ok: true, data: { amountSen: 1550, balanceSen: 3550 } });
    const entries = await listMyEntries(customer);
    expect(entries.map((e) => [e.kind, e.amountSen])).toEqual([
      ["topup", 1550],
      ["topup", 2000],
    ]);
    expect(await balanceOf(customer.id)).toBe(entries.reduce((sum, e) => sum + e.amountSen, 0));
  });

  it("enforces the configured limits and amount format", async () => {
    const customer = await createUser("customer");
    expect(await topUp(customer, "9.99")).toMatchObject({ ok: false, field: "amount" });
    expect(await topUp(customer, "500.01")).toMatchObject({ ok: false, field: "amount" });
    expect(await topUp(customer, "-5")).toMatchObject({ ok: false, field: "amount" });
    expect(await topUp(customer, "abc")).toMatchObject({ ok: false, field: "amount" });
    expect((await topUp(customer, "500")).ok).toBe(true);
    expect(await db.creditEntry.count()).toBe(1);
  });

  it("is customer-only; the full ledger is admin-only", async () => {
    const security = await createUser("security");
    const admin = await createUser("admin");
    await expect(topUp(security, "20")).rejects.toThrow(AuthorizationError);
    await expect(listLedger(security)).rejects.toThrow(AuthorizationError);
    expect(await listLedger(admin)).toEqual([]);
  });
});

describe("settings", () => {
  const all = (overrides: Record<string, number> = {}) =>
    Object.fromEntries(Object.entries({ ...DEFAULT_SETTINGS, ...overrides }).map(([k, v]) => [k, String(v)]));

  it("uses defaults until an admin changes them, and the change takes effect", async () => {
    const admin = await createUser("admin");
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
    const result = await updateSettings(admin, all({ topUpMinSen: 2000 }));
    expect(result.ok).toBe(true);
    expect((await getSettings()).topUpMinSen).toBe(2000);
    const customer = await createUser("customer");
    expect((await topUp(customer, "15")).ok).toBe(false);
  });

  it("validates ranges and consistency, and is admin-only", async () => {
    const admin = await createUser("admin");
    expect(await updateSettings(admin, all({ gapMinutes: -1 }))).toMatchObject({ ok: false, field: "gapMinutes" });
    expect(await updateSettings(admin, { ...all(), gapMinutes: "1.5" })).toMatchObject({ ok: false, field: "gapMinutes" });
    expect((await updateSettings(admin, all({ topUpMinSen: 60_000, topUpMaxSen: 50_000 }))).ok).toBe(false);
    expect(await db.setting.count()).toBe(0);
    await expect(updateSettings(await createUser("customer"), all())).rejects.toThrow(AuthorizationError);
  });
});

describe("deleteCarpark", () => {
  it("keeps carparks that have booking history", async () => {
    const { admin, carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const booked = await createReservation(user, booking(carpark.id, vehicle.id, "10:00", 60), NOW);
    expect(booked.ok).toBe(true);
    expect((await deleteCarpark(admin, carpark.id)).ok).toBe(false);
    expect(await db.carpark.count()).toBe(1);
  });
});
