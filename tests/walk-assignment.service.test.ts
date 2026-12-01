import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { AuthorizationError, type Actor } from "@/lib/roles";
import { getCarparkLayout, refreshWalkDistances, saveLayout } from "@/services/layouts";
import { checkIn, createReservation, getMyReservation, listReservations, parseReservationSearch } from "@/services/reservations";
import { submitReport } from "@/services/violations";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { createUser, resetDb } from "./support/db";
import { createCarpark } from "./support/map";

beforeEach(resetDb);

/** The usual test carpark with a lift on the east wall, next to A-03: walking order is A-03, A-02, A-01. */
const LIFT_ROWS = ["#SSSL", "E===X", "#B#U#", "#####", "S=###"];

async function liftCarpark() {
  const admin = await createUser("admin");
  const carpark = await createCarpark("Lift Carpark");
  const saved = await saveLayout(admin, carpark.id, 0, parseAsciiLayout(LIFT_ROWS));
  if (!saved.ok) throw new Error(saved.error);
  return { admin, carpark };
}

async function book(user: Actor, carparkId: number, vehicleId: number, time = "10:00") {
  const result = await createReservation(user, booking(carparkId, vehicleId, time, 60), NOW);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("slot assignment by walking distance", () => {
  it("stores each slot's walking distance when the layout is saved", async () => {
    const { carpark } = await liftCarpark();
    const slots = await db.slot.findMany({ where: { carparkId: carpark.id }, orderBy: { label: "asc" } });
    expect(slots.map((s) => [s.label, s.walkDistance])).toEqual([
      ["A-01", 3],
      ["A-02", 2],
      ["A-03", 1],
      ["A-04", 5], // buffer, below the road
      ["A-05", 3], // unavailable
      ["A-06", null], // walled in
    ]);
  });

  it("gives the slot closest to the lift first, still skipping buffer and unavailable slots", async () => {
    const { carpark } = await liftCarpark();
    const { user, vehicle } = await customerWithCredit(10_000);
    const labels = [];
    for (let i = 0; i < 3; i++) labels.push((await book(user, carpark.id, vehicle.id)).slotLabel);
    expect(labels).toEqual(["A-03", "A-02", "A-01"]);
    expect((await createReservation(user, booking(carpark.id, vehicle.id, "10:00", 60), NOW)).ok).toBe(false);
  });

  it("keeps the entry-gate order for carparks without access points", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    expect((await book(user, carpark.id, vehicle.id)).slotLabel).toBe("A-01");
  });

  it("moves a reporter to the buffer, then to the slot nearest the lift", async () => {
    const { carpark } = await liftCarpark();
    const a = await customerWithCredit(5000, "AAA1");
    const b = await customerWithCredit(5000, "BBB2");
    const ra = await book(a.user, carpark.id, a.vehicle.id); // A-03
    const rb = await book(b.user, carpark.id, b.vehicle.id); // A-02
    await checkIn(a.user, ra.id, klAt("10:00"));
    await checkIn(b.user, rb.id, klAt("10:00"));
    const photo = [{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]) }];
    const first = await submitReport(a.user, { reservationId: String(ra.id) }, photo, klAt("10:05"));
    expect(first).toMatchObject({ ok: true, data: { slotLabel: "A-04" } });
    const second = await submitReport(b.user, { reservationId: String(rb.id) }, photo, klAt("10:06"));
    // A-03 is held by a's open report, A-04 by a: the next best by walking is A-01.
    expect(second).toMatchObject({ ok: true, data: { slotLabel: "A-01" } });
  });

  it("shows the customer the nearest access point and the walking path", async () => {
    const { carpark } = await liftCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const { id } = await book(user, carpark.id, vehicle.id);
    const detail = (await getMyReservation(user, id, NOW))!;
    expect(detail.walk).toMatchObject({ distance: 1, access: { kind: "lift", x: 4, y: 0 } });
    expect(detail.walk?.path).toEqual([
      { x: 3, y: 0 },
      { x: 4, y: 0 },
    ]);
  });

  it("refreshes walking distances for layouts saved before they existed", async () => {
    const { admin, carpark } = await liftCarpark();
    await db.slot.updateMany({ where: { carparkId: carpark.id }, data: { walkDistance: null } });
    const before = (await getCarparkLayout(admin, carpark.id))!.carpark.layoutVersion;
    await refreshWalkDistances(carpark.id);
    const a03 = await db.slot.findFirstOrThrow({ where: { carparkId: carpark.id, label: "A-03" } });
    expect(a03.walkDistance).toBe(1);
    expect((await getCarparkLayout(admin, carpark.id))!.carpark.layoutVersion).toBe(before);
  });
});

describe("reservation search", () => {
  async function seedBookings() {
    const { carpark } = await bookingCarpark();
    const one = await customerWithCredit(10_000, "WXY1234");
    const two = await customerWithCredit(10_000, "ABC99");
    const today = await book(one.user, carpark.id, one.vehicle.id, "10:00");
    const tomorrow = (await createReservation(one.user, booking(carpark.id, one.vehicle.id, "10:00", 60, "2026-12-02"), NOW)) as {
      data: { id: number };
    };
    const other = await book(two.user, carpark.id, two.vehicle.id, "12:00");
    return { today: today.id, tomorrow: tomorrow.data.id, other: other.id };
  }

  it("finds bookings by part of a plate, in any case or spacing", async () => {
    const ids = await seedBookings();
    const admin = await createUser("admin");
    expect((await listReservations(admin, { plate: "wxy 12" })).map((r) => r.id).sort()).toEqual([ids.today, ids.tomorrow].sort());
    expect((await listReservations(admin, { plate: "99" })).map((r) => r.id)).toEqual([ids.other]);
    expect(await listReservations(admin, { plate: "ZZZ" })).toEqual([]);
  });

  it("finds bookings that start on a Kuala Lumpur date, combined with plate and status", async () => {
    const ids = await seedBookings();
    const admin = await createUser("admin");
    expect((await listReservations(admin, { date: "2026-12-01" })).map((r) => r.id).sort()).toEqual([ids.today, ids.other].sort());
    expect((await listReservations(admin, { date: "2026-12-02", plate: "WXY" })).map((r) => r.id)).toEqual([ids.tomorrow]);
    expect(await listReservations(admin, { date: "2026-12-02", status: "cancelled" })).toEqual([]);
    expect(await listReservations(admin, { date: "2026-12-03" })).toEqual([]);
  });

  it("ignores malformed input instead of failing, and stays staff-only", async () => {
    await seedBookings();
    const admin = await createUser("admin");
    expect(parseReservationSearch({ date: "2026-13-45", status: "bogus", plate: "w%x_y" })).toEqual({
      status: "",
      plate: "WXY",
      date: "",
      dateError: true,
    });
    expect(await listReservations(admin, { date: "not a date" })).toHaveLength(3);
    await expect(listReservations(await createUser("customer"), { plate: "WXY" })).rejects.toThrow(AuthorizationError);
  });
});
