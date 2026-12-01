import { beforeEach, describe, expect, it } from "vitest";
import { slotStatusAt, type SlotBooking } from "@/lib/booking/occupancy";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/roles";
import { listCarparks } from "@/services/carparks";
import { getLiveOccupancy } from "@/services/occupancy";
import { checkIn, createReservation } from "@/services/reservations";
import { submitReport } from "@/services/violations";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { createUser, resetDb } from "./support/db";

const at = (t: string) => klAt(t);
const res = (status: SlotBooking["status"], start: string, end: string, id = 1): SlotBooking => ({
  id,
  status,
  startAt: at(start),
  endAt: at(end),
  plateNumber: "WXY1",
});

describe("slotStatusAt", () => {
  const slot = { isUnavailable: false };

  it("is unavailable when switched off, whatever else is on it", () => {
    expect(slotStatusAt({ isUnavailable: true }, [res("checked_in", "10:00", "11:00")], [], at("10:30"), 15).status).toBe("unavailable");
  });

  it("is occupied by a checked-in car, even one overstaying past its end", () => {
    expect(slotStatusAt(slot, [res("checked_in", "10:00", "11:00")], [], at("10:30"), 15).status).toBe("occupied");
    expect(slotStatusAt(slot, [res("checked_in", "10:00", "11:00")], [], at("13:00"), 15).status).toBe("occupied");
  });

  it("is occupied while an open report holds it, and not before or after", () => {
    const report = { id: 1, submittedAt: at("10:05"), slotBlockedUntil: at("11:00") };
    expect(slotStatusAt(slot, [], [report], at("10:30"), 15)).toMatchObject({ status: "occupied", report: { id: 1 } });
    expect(slotStatusAt(slot, [], [report], at("10:00"), 15).status).toBe("available");
    expect(slotStatusAt(slot, [], [report], at("11:00"), 15).status).toBe("available");
  });

  it("is reserved while a booking holds it, gap included", () => {
    const b = [res("booked", "10:00", "11:00")];
    expect(slotStatusAt(slot, b, [], at("09:44"), 15).status).toBe("available");
    expect(slotStatusAt(slot, b, [], at("09:45"), 15).status).toBe("reserved");
    expect(slotStatusAt(slot, b, [], at("11:14"), 15).status).toBe("reserved");
    expect(slotStatusAt(slot, b, [], at("11:15"), 15).status).toBe("available");
  });

  it("prefers occupied over reserved", () => {
    const both = [res("booked", "11:00", "12:00", 2), res("checked_in", "10:00", "11:00", 1)];
    expect(slotStatusAt(slot, both, [], at("10:50"), 15)).toMatchObject({ status: "occupied", booking: { id: 1 } });
  });
});

describe("getLiveOccupancy", () => {
  beforeEach(resetDb);

  async function book(user: Actor, carparkId: number, vehicleId: number, time: string) {
    const r = await createReservation(user, booking(carparkId, vehicleId, time, 60), NOW);
    if (!r.ok) throw new Error(r.error);
    return r.data;
  }

  it("counts free, reserved, occupied and unavailable slots, with plates for staff only", async () => {
    const { carpark } = await bookingCarpark();
    const a = await customerWithCredit(5000, "AAA1");
    const b = await customerWithCredit(5000, "BBB2");
    const ra = await book(a.user, carpark.id, a.vehicle.id, "10:00"); // A-01
    await book(b.user, carpark.id, b.vehicle.id, "10:00"); // A-02
    await checkIn(a.user, ra.id, klAt("10:00"));

    const security = await createUser("security");
    const live = (await getLiveOccupancy(security, carpark.id, klAt("10:30")))!;
    // A-01 occupied, A-02 reserved, A-03 free; A-04 buffer (free), A-05 unavailable, A-06 unreachable.
    expect(live.counts).toEqual({ freeNow: 1, reserved: 1, occupied: 1, unavailable: 1, buffer: 1 });
    expect(live.taken.map((t) => [t.label, t.status, t.detail?.kind === "booking" ? t.detail.plateNumber : null])).toEqual([
      ["A-01", "occupied", "AAA1"],
      ["A-02", "reserved", "BBB2"],
    ]);

    const customer = (await getLiveOccupancy(a.user, carpark.id, klAt("10:30")))!;
    expect(customer.counts).toEqual(live.counts);
    expect(customer.statusByKey).toEqual(live.statusByKey);
    expect(customer.taken).toEqual([]);

    expect(await listCarparks(a.user, klAt("10:30"))).toEqual([expect.objectContaining({ freeNowCount: 1, assignableCount: 3 })]);
    // After b's booking and its gap (11:15), only the checked-in car (now overstaying) still takes a slot.
    expect(await listCarparks(a.user, klAt("11:15"))).toEqual([expect.objectContaining({ freeNowCount: 2 })]);
  });

  it("shows a reported slot as occupied by an unknown car until the report is decided", async () => {
    const { carpark, slotId } = await bookingCarpark();
    const a = await customerWithCredit(5000, "AAA1");
    const ra = await book(a.user, carpark.id, a.vehicle.id, "10:00");
    await checkIn(a.user, ra.id, klAt("10:00"));
    const rep = await submitReport(a.user, { reservationId: String(ra.id) }, [{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 1]) }], klAt("10:05"));
    if (!rep.ok) throw new Error(rep.error);

    const admin = await createUser("admin");
    const live = (await getLiveOccupancy(admin, carpark.id, klAt("10:10")))!;
    expect(live.statusByKey[`slot${slotId.get("A-01")}`]).toBe("occupied");
    expect(live.statusByKey[`slot${slotId.get("A-04")}`]).toBe("occupied"); // the reporter, moved to the buffer
    expect(live.taken.find((t) => t.label === "A-01")?.detail).toMatchObject({ kind: "report", reportId: rep.data.reportId });

    await db.violationReport.update({ where: { id: rep.data.reportId }, data: { status: "rejected" } });
    const after = (await getLiveOccupancy(admin, carpark.id, klAt("10:10")))!;
    expect(after.statusByKey[`slot${slotId.get("A-01")}`]).toBe("available");
  });

  it("counts a checked-in car as occupied even before its booked start", async () => {
    const { carpark, slotId } = await bookingCarpark();
    const a = await customerWithCredit(5000, "AAA1");
    const ra = await book(a.user, carpark.id, a.vehicle.id, "10:00");
    await checkIn(a.user, ra.id, klAt("09:50")); // early check-in
    const live = (await getLiveOccupancy(a.user, carpark.id, klAt("09:20")))!; // e.g. the test clock moved back
    expect(live.statusByKey[`slot${slotId.get("A-01")}`]).toBe("occupied");
  });

  it("returns null for an unknown carpark", async () => {
    expect(await getLiveOccupancy(await createUser("customer"), 999_999)).toBeNull();
  });
});
