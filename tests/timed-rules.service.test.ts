import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/roles";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { balanceOf } from "@/services/credits";
import { runTimedRules } from "@/services/jobs";
import { payPenaltyOnline } from "@/services/penalties";
import {
  checkIn,
  checkOut,
  createReservation,
  flagOverstays,
  listOverstays,
  markNoShows,
  PENALTY_UNPAID,
} from "@/services/reservations";
import { updateSettings } from "@/services/settings";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

const MIN = 60_000;

async function book(user: Actor, carparkId: number, vehicleId: number, time: string, minutes: number) {
  const result = await createReservation(user, booking(carparkId, vehicleId, time, minutes), NOW);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

/** A booking at 10:00–11:00 KL (RM 3.00) for a fresh customer with RM 50. */
async function setup() {
  const { carpark } = await bookingCarpark();
  const { user, vehicle } = await customerWithCredit(5000);
  const res = await book(user, carpark.id, vehicle.id, "10:00", 60);
  return { carpark, user, vehicle, res };
}

describe("no-shows", () => {
  it("fire only after the grace period, give no refund and are logged as a system change", async () => {
    const { user, res } = await setup();
    const graceEnd = new Date(klAt("10:00").getTime() + DEFAULT_SETTINGS.gracePeriodMinutes * MIN);

    expect(await markNoShows(graceEnd)).toBe(0);
    expect((await db.reservation.findUniqueOrThrow({ where: { id: res.id } })).status).toBe("booked");

    expect(await markNoShows(new Date(graceEnd.getTime() + 1))).toBe(1);
    expect((await db.reservation.findUniqueOrThrow({ where: { id: res.id } })).status).toBe("no_show");
    expect(await balanceOf(user.id)).toBe(4700);
    expect(await db.creditEntry.count({ where: { reservationId: res.id, kind: "cancellation_refund" } })).toBe(0);
    const event = await db.reservationEvent.findFirstOrThrow({ where: { reservationId: res.id, toStatus: "no_show" } });
    expect(event).toMatchObject({ fromStatus: "booked", actorId: null });
  });

  it("release the slot and block a late check-in; a rerun changes nothing", async () => {
    const { carpark, user, res } = await setup();
    const later = klAt("10:20");
    await runTimedRules(later);

    const again = await runTimedRules(later);
    expect(again).toEqual({ noShows: 0, overstaysFlagged: 0, compensationExpired: 0 });
    expect(await db.reservationEvent.count({ where: { reservationId: res.id } })).toBe(2);

    const late = await checkIn(user, res.id, klAt("10:14"));
    expect(late.ok).toBe(false);

    // Another customer can now take the same slot for an overlapping time.
    const other = await customerWithCredit(5000, "ABC123");
    const now = klAt("10:20");
    const taken = await createReservation(other.user, booking(carpark.id, other.vehicle.id, "10:30", 30), now);
    if (!taken.ok) throw new Error(taken.error);
    expect(taken.data.slotLabel).toBe("A-01");
  });

  it("leave cancelled and checked-in bookings alone", async () => {
    const { carpark, user, vehicle, res } = await setup();
    const second = await book(user, carpark.id, vehicle.id, "12:00", 60);
    await db.reservation.update({ where: { id: second.id }, data: { status: "cancelled" } });
    const ci = await checkIn(user, res.id, klAt("10:05"));
    if (!ci.ok) throw new Error(ci.error);

    expect(await markNoShows(klAt("13:00"))).toBe(0);
    expect((await db.reservation.findUniqueOrThrow({ where: { id: res.id } })).status).toBe("checked_in");
    expect((await db.reservation.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("cancelled");
  });

  it("follow the configured grace period", async () => {
    const { res } = await setup();
    const admin = await createUser("admin");
    const saved = await updateSettings(admin, { ...DEFAULT_SETTINGS, gracePeriodMinutes: 30 });
    if (!saved.ok) throw new Error(saved.error);

    expect(await markNoShows(klAt("10:20"))).toBe(0);
    expect(await markNoShows(klAt("10:31"))).toBe(1);
    expect((await db.reservation.findUniqueOrThrow({ where: { id: res.id } })).status).toBe("no_show");
  });

  it("never both succeed against a check-in at the same moment", async () => {
    for (let i = 0; i < 3; i++) {
      await resetDb();
      const { user, res } = await setup();
      const graceEnd = new Date(klAt("10:00").getTime() + DEFAULT_SETTINGS.gracePeriodMinutes * MIN);
      const [noShows, ci] = await Promise.all([markNoShows(new Date(graceEnd.getTime() + 1)), checkIn(user, res.id, graceEnd)]);

      const final = await db.reservation.findUniqueOrThrow({ where: { id: res.id } });
      expect(noShows + (ci.ok ? 1 : 0)).toBe(1);
      expect(final.status).toBe(ci.ok ? "checked_in" : "no_show");
      expect(await db.reservationEvent.count({ where: { reservationId: res.id } })).toBe(2);
    }
  });
});

describe("overstay flags", () => {
  it("are set once, after the end time, and logged without changing the status", async () => {
    const { user, res } = await setup();
    const ci = await checkIn(user, res.id, klAt("10:00"));
    if (!ci.ok) throw new Error(ci.error);

    expect(await flagOverstays(klAt("11:00"))).toBe(0);
    expect(await flagOverstays(klAt("11:01"))).toBe(1);
    expect(await flagOverstays(klAt("11:30"))).toBe(0);

    const flagged = await db.reservation.findUniqueOrThrow({ where: { id: res.id } });
    expect(flagged.status).toBe("checked_in");
    expect(flagged.overstayFlaggedAt?.toISOString()).toBe(klAt("11:01").toISOString());
    const events = await db.reservationEvent.findMany({ where: { reservationId: res.id, note: { startsWith: "Overstay flagged" } } });
    expect(events).toEqual([expect.objectContaining({ fromStatus: "checked_in", toStatus: "checked_in", actorId: null })]);
  });

  it("keep the slot blocked, show the charge so far and still charge at check-out", async () => {
    const { carpark, user, res } = await setup();
    const ci = await checkIn(user, res.id, klAt("10:00"));
    if (!ci.ok) throw new Error(ci.error);
    await runTimedRules(klAt("11:10"));

    // The overstaying car holds A-01 until now + the gap (11:25), so an 11:15 booking gets the next slot.
    const other = await customerWithCredit(5000, "ABC123");
    const next = await createReservation(other.user, booking(carpark.id, other.vehicle.id, "11:15", 30), klAt("11:10"));
    if (!next.ok) throw new Error(next.error);
    expect(next.data.slotLabel).toBe("A-02");

    const security = await createUser("security");
    const [row] = await listOverstays(security, klAt("11:10"));
    expect(row).toMatchObject({ id: res.id, overMinutes: 10, overstaySoFarSen: 600 });
    expect(row!.overstayFlaggedAt).not.toBeNull();

    // The flag recorded the overstay penalty; check-out is blocked until it is paid.
    expect(await checkOut(user, res.id, klAt("11:10"))).toEqual({ ok: false, error: PENALTY_UNPAID });
    const penalty = await db.penalty.findFirstOrThrow({ where: { reservationId: res.id } });
    expect(penalty.issuedAt.toISOString()).toBe(klAt("11:10").toISOString());
    await payPenaltyOnline(user, penalty.id, klAt("11:10"));
    const out = await checkOut(user, res.id, klAt("11:10"));
    if (!out.ok) throw new Error(out.error);
    expect(out.data).toEqual({ overstayFeeSen: 600, fromCreditsSen: 600, outstandingSen: 0 });
  });

  it("record the overstay penalty once, and none when it is set to 0", async () => {
    const { carpark, user, res } = await setup();
    await checkIn(user, res.id, klAt("10:00"));
    await flagOverstays(klAt("11:01"));
    await flagOverstays(klAt("11:30"));
    await checkOut(user, res.id, klAt("11:40"));
    expect(await db.penalty.count({ where: { reservationId: res.id } })).toBe(1);

    const admin = await createUser("admin");
    const saved = await updateSettings(admin, { ...DEFAULT_SETTINGS, overstayPenaltySen: 0 });
    if (!saved.ok) throw new Error(saved.error);
    const other = await customerWithCredit(5000, "ZZZ9");
    const late = await book(other.user, carpark.id, other.vehicle.id, "12:00", 60);
    await checkIn(other.user, late.id, klAt("12:00"));
    await flagOverstays(klAt("13:30"));
    expect(await db.penalty.count({ where: { reservationId: late.id } })).toBe(0);
    expect((await checkOut(other.user, late.id, klAt("13:30"))).ok).toBe(true);
  });

  it("are never set on completed bookings", async () => {
    const { user, res } = await setup();
    await checkIn(user, res.id, klAt("10:00"));
    const out = await checkOut(user, res.id, klAt("10:50"));
    if (!out.ok) throw new Error(out.error);
    expect(await flagOverstays(klAt("12:00"))).toBe(0);
    expect((await db.reservation.findUniqueOrThrow({ where: { id: res.id } })).overstayFlaggedAt).toBeNull();
  });
});
