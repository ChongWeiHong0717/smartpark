import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AuthorizationError, type Actor } from "@/lib/roles";
import { balanceOf } from "@/services/credits";
import { getCarparkLayout, saveLayout } from "@/services/layouts";
import {
  cancelReservation,
  checkIn,
  checkOut,
  confirmVehicleLeft,
  createReservation,
  getMyReservation,
  INSUFFICIENT_CREDIT,
  listOverstays,
  listUnsettled,
  NO_SLOT_FREE,
  OUTSTANDING_UNPAID,
  quoteReservation,
  RESERVATION_NOT_FOUND,
  PENALTY_UNPAID,
  settleOutstanding,
} from "@/services/reservations";
import { payPenaltyOnline } from "@/services/penalties";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

async function book(user: Actor, carparkId: number, vehicleId: number, time: string, minutes: number) {
  const result = await createReservation(user, booking(carparkId, vehicleId, time, minutes), NOW);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("createReservation", () => {
  it("assigns the nearest slot, charges every started hour and records the charge", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const result = await createReservation(user, booking(carpark.id, vehicle.id, "10:00", 75), NOW);
    if (!result.ok) throw new Error(result.error);

    expect(result.data).toMatchObject({ slotLabel: "A-01", feeSen: 600, balanceSen: 4400 });
    expect(await balanceOf(user.id)).toBe(4400);
    const res = await db.reservation.findUniqueOrThrow({ where: { id: result.data.id } });
    expect(res).toMatchObject({ status: "booked", plateNumber: "WXY1234", hourlyRateSen: 300, feeSen: 600 });
    expect(res.startAt.toISOString()).toBe("2026-12-01T02:00:00.000Z");
    expect(res.endAt.toISOString()).toBe("2026-12-01T03:15:00.000Z");
    const entries = await db.creditEntry.findMany({ where: { reservationId: res.id } });
    expect(entries).toEqual([expect.objectContaining({ amountSen: -600, kind: "booking_charge" })]);
    expect(await db.reservationEvent.count({ where: { reservationId: res.id, toStatus: "booked" } })).toBe(1);
  });

  it("skips buffer, unavailable and unreachable slots and reports when none is free", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(10_000);
    const labels = [];
    for (let i = 0; i < 3; i++) labels.push((await book(user, carpark.id, vehicle.id, "10:00", 60)).slotLabel);
    expect(labels).toEqual(["A-01", "A-02", "A-03"]);
    const fourth = await createReservation(user, booking(carpark.id, vehicle.id, "10:00", 60), NOW);
    expect(fourth).toEqual({ ok: false, error: NO_SLOT_FREE });
    expect(await balanceOf(user.id)).toBe(10_000 - 900);
  });

  it("keeps the gap between bookings on the same slot", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(10_000);
    await book(user, carpark.id, vehicle.id, "10:00", 60); // A-01 until 11:00
    // 11:00 and 11:10 are inside the 15-minute gap, so they go elsewhere.
    expect((await book(user, carpark.id, vehicle.id, "11:00", 60)).slotLabel).toBe("A-02");
    // 11:15 is exactly the gap after A-01's booking, so A-01 is free again.
    expect((await book(user, carpark.id, vehicle.id, "11:15", 60)).slotLabel).toBe("A-01");
    // 09:00-10:00 ends inside the gap before A-01's 10:00 start, so it skips A-01; A-02 is free then.
    expect((await book(user, carpark.id, vehicle.id, "09:00", 60)).slotLabel).toBe("A-02");
  });

  it("refuses when credit is short and writes nothing", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(500);
    const result = await createReservation(user, booking(carpark.id, vehicle.id, "10:00", 75), NOW);
    expect(result).toEqual({ ok: false, error: INSUFFICIENT_CREDIT });
    expect(await db.reservation.count()).toBe(0);
    expect(await balanceOf(user.id)).toBe(500);
  });

  it("validates the window, the vehicle and the carpark", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const other = await customerWithCredit(0, "ABC123");
    expect(await createReservation(user, booking(carpark.id, vehicle.id, "07:45", 60), NOW)).toMatchObject({ ok: false, field: "time" });
    expect(await createReservation(user, booking(carpark.id, vehicle.id, "10:05", 60), NOW)).toMatchObject({ ok: false, field: "time" });
    expect(await createReservation(user, booking(carpark.id, vehicle.id, "10:00", 50), NOW)).toMatchObject({ ok: false, field: "duration" });
    expect(await createReservation(user, booking(carpark.id, other.vehicle.id, "10:00", 60), NOW)).toMatchObject({ ok: false, field: "vehicleId" });
    expect(await createReservation(user, booking(99999, vehicle.id, "10:00", 60), NOW)).toMatchObject({ ok: false, field: "carparkId" });
    expect(await createReservation(user, { ...booking(carpark.id, vehicle.id, "10:00", 60), date: "nope" }, NOW)).toMatchObject({ ok: false });
    expect(await db.reservation.count()).toBe(0);
  });

  it("never double-books a slot under simultaneous requests", async () => {
    const { carpark } = await bookingCarpark();
    const customers = await Promise.all([1, 2, 3, 4, 5].map((i) => customerWithCredit(5000, `CAR${i}`)));
    const results = await Promise.all(
      customers.map(({ user, vehicle }) => createReservation(user, booking(carpark.id, vehicle.id, "10:00", 60), NOW)),
    );
    const booked = results.filter((r) => r.ok);
    expect(booked).toHaveLength(3);
    expect(results.filter((r) => !r.ok).map((r) => (r.ok ? null : r.error))).toEqual([NO_SLOT_FREE, NO_SLOT_FREE]);
    expect(new Set(booked.map((r) => (r.ok ? r.data.slotLabel : null)))).toEqual(new Set(["A-01", "A-02", "A-03"]));
  });

  it("never spends the same credit twice under simultaneous requests", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(500);
    const results = await Promise.all([
      createReservation(user, booking(carpark.id, vehicle.id, "10:00", 60), NOW),
      createReservation(user, booking(carpark.id, vehicle.id, "13:00", 60), NOW),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: INSUFFICIENT_CREDIT });
    expect(await balanceOf(user.id)).toBe(200);
  });

  it("is customer-only", async () => {
    const { carpark } = await bookingCarpark();
    const security = await createUser("security");
    await expect(createReservation(security, booking(carpark.id, 1, "10:00", 60), NOW)).rejects.toThrow(AuthorizationError);
  });
});

describe("quoteReservation", () => {
  it("previews fee, balance and availability without writing", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(500);
    const quote = await quoteReservation(user, booking(carpark.id, vehicle.id, "10:00", 75), NOW);
    expect(quote).toMatchObject({ ok: true, data: { feeSen: 600, balanceSen: 500, enoughCredit: false, slotAvailable: true } });
    expect(await db.reservation.count()).toBe(0);
  });
});

describe("cancelReservation", () => {
  it("refunds the full fee as credits up to the cut-off", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 120);
    expect(await balanceOf(user.id)).toBe(4400);

    expect(await cancelReservation(user, id, klAt("09:00"))).toEqual({ ok: true, data: null });
    expect(await balanceOf(user.id)).toBe(5000);
    expect(await db.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "cancelled" });
    expect(await db.creditEntry.count({ where: { reservationId: id, kind: "cancellation_refund", amountSen: 600 } })).toBe(1);
    // Already cancelled: a second cancel is refused.
    expect((await cancelReservation(user, id, klAt("09:00"))).ok).toBe(false);
    expect(await balanceOf(user.id)).toBe(5000);
  });

  it("refuses after the cut-off and for other customers", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const other = await createUser("customer");
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60);
    expect((await cancelReservation(user, id, new Date(klAt("09:00").getTime() + 1000))).ok).toBe(false);
    expect(await cancelReservation(other, id, NOW)).toEqual({ ok: false, error: RESERVATION_NOT_FOUND });
    expect(await db.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "booked" });
  });
});

describe("check-in and check-out", () => {
  it("checks in within the window only", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60);
    expect((await checkIn(user, id, klAt("09:44"))).ok).toBe(false);
    expect((await checkIn(user, id, klAt("10:16"))).ok).toBe(false);
    expect(await checkIn(user, id, klAt("09:45"))).toEqual({ ok: true, data: null });
    const res = await db.reservation.findUniqueOrThrow({ where: { id } });
    expect(res.status).toBe("checked_in");
    expect(res.checkedInAt?.toISOString()).toBe(klAt("09:45").toISOString());
    expect((await checkIn(user, id, klAt("09:50"))).ok).toBe(false);
  });

  it("checks in at the entrance even while the previous car is still on the slot", async () => {
    const { carpark } = await bookingCarpark();
    const first = await customerWithCredit(5000, "AAA1");
    const second = await customerWithCredit(5000, "BBB2");
    const a = await book(first.user, carpark.id, first.vehicle.id, "09:00", 60); // A-01 until 10:00
    const b = await book(second.user, carpark.id, second.vehicle.id, "10:15", 60); // A-01 again, after the gap
    expect(b.slotLabel).toBe(a.slotLabel);
    await checkIn(first.user, a.id, klAt("09:00"));
    // Check-in stands for the plate scanner; the occupied slot is handled by a violation report.
    expect(await checkIn(second.user, b.id, klAt("10:15"))).toEqual({ ok: true, data: null });
  });

  it("checks out on time with no extra charge", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60);
    await checkIn(user, id, klAt("10:00"));
    expect(await checkOut(user, id, klAt("10:40"))).toEqual({
      ok: true,
      data: { overstayFeeSen: 0, fromCreditsSen: 0, outstandingSen: 0 },
    });
    expect(await db.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "completed", overstayFeeSen: 0 });
    expect(await balanceOf(user.id)).toBe(4700);
  });

  it("charges overstay from credits at the overstay rate, after the overstay penalty is paid", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60);
    await checkIn(user, id, klAt("10:00"));
    // Leaving late records the RM 50 overstay penalty, which must be paid before check-out.
    expect(await checkOut(user, id, klAt("12:10"))).toEqual({ ok: false, error: PENALTY_UNPAID });
    const penalty = await db.penalty.findFirstOrThrow({ where: { reservationId: id } });
    expect(penalty).toMatchObject({ reason: "overstay", amountSen: 5000, userId: user.id, plateNumber: "WXY1234", settledAt: null });
    expect(await payPenaltyOnline(user, penalty.id, klAt("12:10"))).toEqual({ ok: true, data: null });
    // 11:00 end, left 12:10: two started hours at 200% of RM 3.00 = RM 12.00, from credits.
    expect(await checkOut(user, id, klAt("12:10"))).toEqual({
      ok: true,
      data: { overstayFeeSen: 1200, fromCreditsSen: 1200, outstandingSen: 0 },
    });
    expect(await balanceOf(user.id)).toBe(5000 - 300 - 1200);
    expect(await db.creditEntry.count({ where: { reservationId: id, kind: "overstay_charge", amountSen: -1200 } })).toBe(1);
  });

  it("leaves the shortfall outstanding, blocks new bookings until it is paid at the gate", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(1000);
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60); // 700 left
    await checkIn(user, id, klAt("10:00"));
    await checkOut(user, id, klAt("12:10")); // refused: records the overstay penalty
    const penalty = await db.penalty.findFirstOrThrow({ where: { reservationId: id } });
    await payPenaltyOnline(user, penalty.id, klAt("12:10"));
    expect(await checkOut(user, id, klAt("12:10"))).toEqual({
      ok: true,
      data: { overstayFeeSen: 1200, fromCreditsSen: 700, outstandingSen: 500 },
    });
    expect(await balanceOf(user.id)).toBe(0);
    await db.creditEntry.create({ data: { userId: user.id, amountSen: 5000, kind: "topup", note: "t" } });
    expect(await createReservation(user, booking(carpark.id, vehicle.id, "14:00", 60), NOW)).toEqual({
      ok: false,
      error: OUTSTANDING_UNPAID,
    });

    const security = await createUser("security");
    expect((await listUnsettled(security)).map((r) => r.id)).toEqual([id]);
    await expect(settleOutstanding(security, id, "gate_card")).rejects.toThrow(AuthorizationError);
    expect(await settleOutstanding(user, id, "gate_card", klAt("12:12"))).toEqual({ ok: true, data: null });
    expect(await db.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ settledVia: "gate_card", settledById: user.id });
    expect((await settleOutstanding(user, id, "gate_card")).ok).toBe(false);
    expect(await listUnsettled(security)).toEqual([]);
    expect((await createReservation(user, booking(carpark.id, vehicle.id, "14:00", 60), NOW)).ok).toBe(true);
  });

  it("lets security close an overstay and record payment at the office", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(300);
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60); // 0 left
    await checkIn(user, id, klAt("10:00"));
    const security = await createUser("security");
    expect((await listOverstays(security, klAt("11:30"))).map((r) => r.id)).toEqual([id]);
    expect(await listOverstays(security, klAt("10:30"))).toEqual([]);

    expect(await confirmVehicleLeft(security, id, klAt("11:30"))).toEqual({
      ok: true,
      data: { overstayFeeSen: 600, fromCreditsSen: 0, outstandingSen: 600 },
    });
    await expect(settleOutstanding(user, id, "office")).rejects.toThrow(AuthorizationError);
    expect(await settleOutstanding(security, id, "office", klAt("11:40"))).toEqual({ ok: true, data: null });
    const events = await db.reservationEvent.findMany({ where: { reservationId: id }, orderBy: { id: "asc" } });
    // booked, checked in, overstay penalty recorded, completed, payment recorded.
    expect(events.map((e) => e.toStatus)).toEqual(["booked", "checked_in", "checked_in", "completed", "completed"]);
    // Security closing the booking still records the penalty, which then blocks new bookings.
    expect(await db.penalty.count({ where: { reservationId: id, reason: "overstay", settledAt: null } })).toBe(1);
    expect(await createReservation(user, booking(carpark.id, vehicle.id, "14:00", 60), NOW)).toEqual({
      ok: false,
      error: PENALTY_UNPAID,
    });
    expect(events.at(-1)).toMatchObject({ actorId: security.id, note: expect.stringContaining("security office") });
  });

  it("rejects actions that do not fit the status", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const security = await createUser("security");
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60);
    expect((await checkOut(user, id, klAt("10:00"))).ok).toBe(false);
    expect((await confirmVehicleLeft(security, id, klAt("10:00"))).ok).toBe(false);
    await checkIn(user, id, klAt("10:00"));
    expect((await cancelReservation(user, id, klAt("10:00"))).ok).toBe(false);
    await checkOut(user, id, klAt("10:30"));
    expect((await checkIn(user, id, klAt("10:30"))).ok).toBe(false);
    expect((await checkOut(user, id, klAt("10:30"))).ok).toBe(false);
  });
});

describe("getMyReservation", () => {
  it("includes the map and the route to the assigned slot, and hides other customers' bookings", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const { id } = await book(user, carpark.id, vehicle.id, "10:00", 60);
    const detail = (await getMyReservation(user, id, NOW))!;
    expect(detail).toMatchObject({ slotLabel: "A-01", carparkName: "Test Carpark", actions: { cancel: true, checkIn: "early" } });
    expect(detail.route?.[0]).toEqual({ x: 0, y: 1 });
    expect(detail.route?.at(-1)).toEqual({ x: 1, y: 0 });
    expect(await getMyReservation(await createUser("customer"), id, NOW)).toBeNull();
  });
});

describe("layout changes with active bookings", () => {
  it("refuses to remove or disable a booked slot, but allows other edits", async () => {
    const { admin, carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    await book(user, carpark.id, vehicle.id, "10:00", 60); // A-01
    const current = (await getCarparkLayout(admin, carpark.id))!;
    const a01 = current.layout.slots.find((s) => s.label === "A-01")!;

    const removed = { ...current.layout, slots: current.layout.slots.filter((s) => s.id !== a01.id) };
    const r1 = await saveLayout(admin, carpark.id, current.carpark.layoutVersion, removed);
    expect(r1).toMatchObject({ ok: false, error: expect.stringContaining("A-01") });

    const disabled = { ...current.layout, slots: current.layout.slots.map((s) => (s.id === a01.id ? { ...s, isUnavailable: true } : s)) };
    expect((await saveLayout(admin, carpark.id, current.carpark.layoutVersion, disabled)).ok).toBe(false);

    const buffered = { ...current.layout, slots: current.layout.slots.map((s) => (s.label === "A-02" ? { ...s, isBuffer: true } : s)) };
    expect((await saveLayout(admin, carpark.id, current.carpark.layoutVersion, buffered)).ok).toBe(true);
  });
});
