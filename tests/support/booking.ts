import { db } from "@/lib/db";
import { parseAsciiLayout } from "@/lib/map/ascii";
import { saveLayout } from "@/services/layouts";
import { createUser } from "./db";
import { createCarpark } from "./map";

/**
 * 5x5 carpark at RM 3.00/h. Assignable slots by route distance: A-01 (2), A-02 (3), A-03 (4).
 * A-04 is a buffer slot, A-05 is unavailable and A-06 cannot be reached from the entry gate.
 */
export const BOOKING_ROWS = ["#SSS#", "E===X", "#B#U#", "#####", "S=###"];

/** "Now" for booking tests: 08:00 in Kuala Lumpur on 1 Dec 2026. */
export const NOW = new Date("2026-12-01T00:00:00Z");

export async function bookingCarpark(name = "Test Carpark") {
  const admin = await createUser("admin");
  const carpark = await createCarpark(name);
  const saved = await saveLayout(admin, carpark.id, 0, parseAsciiLayout(BOOKING_ROWS));
  if (!saved.ok) throw new Error(saved.error);
  const slotId = new Map(saved.data.layout.slots.map((s) => [s.label, s.id!]));
  return { admin, carpark, slotId };
}

/** A customer with one vehicle and the given credit balance (one top-up entry). */
export async function customerWithCredit(balanceSen: number, plate = "WXY1234") {
  const user = await createUser("customer");
  const vehicle = await db.vehicle.create({ data: { userId: user.id, plateNumber: plate } });
  if (balanceSen > 0) {
    await db.creditEntry.create({ data: { userId: user.id, amountSen: balanceSen, kind: "topup", note: "Test top-up" } });
  }
  return { user, vehicle };
}

/** Booking form input in KL time on 1 Dec 2026 (the day of NOW). */
export function booking(carparkId: number, vehicleId: number, time: string, durationMinutes: number, date = "2026-12-01") {
  return { carparkId: String(carparkId), vehicleId: String(vehicleId), date, time, durationMinutes: String(durationMinutes) };
}

export function klAt(time: string, date = "2026-12-01"): Date {
  return new Date(`${date}T${time}:00+08:00`);
}
