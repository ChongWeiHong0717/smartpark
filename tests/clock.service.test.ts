import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { createSession, validateSessionToken } from "@/lib/auth/session";
import { AuthorizationError, type Actor } from "@/lib/roles";
import { appNow, CLOCK_DISABLED, CLOCK_OUT_OF_RANGE, getClock, resetClock, setClock, shiftClock } from "@/services/clock";
import { runTimedRules } from "@/services/jobs";
import { payPenaltyOnline } from "@/services/penalties";
import { checkIn, checkOut, createReservation } from "@/services/reservations";
import { booking, bookingCarpark, customerWithCredit, klAt } from "./support/booking";
import { createUser, resetDb } from "./support/db";

const REAL = new Date("2026-12-01T00:00:00Z"); // 08:00 in Kuala Lumpur

beforeEach(async () => {
  await resetDb();
  vi.stubEnv("SIMULATED_CLOCK", "on");
  vi.useFakeTimers({ now: REAL, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("simulated clock", () => {
  it("shifts, sets and resets business time while real time keeps ticking", async () => {
    const user = await createUser("customer");
    expect((await appNow()).toISOString()).toBe(REAL.toISOString());

    const shifted = await shiftClock(user, "90");
    if (!shifted.ok) throw new Error(shifted.error);
    expect(shifted.data.offsetSeconds).toBe(90 * 60);
    expect((await appNow()).toISOString()).toBe("2026-12-01T01:30:00.000Z");

    vi.setSystemTime(new Date(REAL.getTime() + 60_000)); // a real minute passes
    expect((await appNow()).toISOString()).toBe("2026-12-01T01:31:00.000Z");

    const set = await setClock(user, { date: "2026-12-02", time: "14:15" });
    if (!set.ok) throw new Error(set.error);
    expect((await appNow()).toISOString()).toBe(klAt("14:15", "2026-12-02").toISOString());

    const back = await shiftClock(user, -15);
    if (!back.ok) throw new Error(back.error);
    expect((await appNow()).toISOString()).toBe(klAt("14:00", "2026-12-02").toISOString());

    await resetClock(user);
    expect((await getClock()).offsetSeconds).toBe(0);
    expect((await db.simulatedClock.findUniqueOrThrow({ where: { id: 1 } })).updatedById).toBe(user.id);
  });

  it("can be moved by every role but not by an unknown actor", async () => {
    for (const role of ["customer", "security", "admin"] as const) {
      const user = await createUser(role);
      expect((await shiftClock(user, 15)).ok).toBe(true);
    }
    await expect(shiftClock(null as unknown as Actor, 15)).rejects.toThrow(AuthorizationError);
  });

  it("rejects bad input and moves of more than a year", async () => {
    const user = await createUser("customer");
    expect((await shiftClock(user, "abc")).ok).toBe(false);
    expect((await shiftClock(user, 0)).ok).toBe(false);
    expect((await shiftClock(user, 1.5)).ok).toBe(false);
    expect((await setClock(user, { date: "2026-02-30", time: "10:00" })).ok).toBe(false);
    expect(await setClock(user, { date: "2028-06-01", time: "10:00" })).toEqual({ ok: false, error: CLOCK_OUT_OF_RANGE });
  });

  it("is ignored when turned off or in production, and cannot be changed then", async () => {
    const user = await createUser("customer");
    await shiftClock(user, 60);

    vi.stubEnv("SIMULATED_CLOCK", "");
    expect((await appNow()).toISOString()).toBe(REAL.toISOString());
    expect(await shiftClock(user, 60)).toEqual({ ok: false, error: CLOCK_DISABLED });
    expect((await getClock()).enabled).toBe(false);

    vi.stubEnv("SIMULATED_CLOCK", "on");
    vi.stubEnv("NODE_ENV", "production");
    expect((await appNow()).toISOString()).toBe(REAL.toISOString());
    expect(await resetClock(user)).toEqual({ ok: false, error: CLOCK_DISABLED });
  });

  it("drives check-in, no-shows and overstay charges, while sessions stay on real time", async () => {
    const { carpark } = await bookingCarpark();
    const { user, vehicle } = await customerWithCredit(5000);
    const { token } = await createSession(user.id);

    // Real time 08:00. Book 10:00–11:00 and another at 12:00–13:00, without passing a time.
    const first = await createReservation(user, booking(carpark.id, vehicle.id, "10:00", 60));
    const second = await createReservation(user, booking(carpark.id, vehicle.id, "12:00", 60));
    if (!first.ok || !second.ok) throw new Error("booking failed");
    expect((await checkIn(user, first.data.id)).ok).toBe(false); // too early

    await setClock(user, { date: "2026-12-01", time: "09:50" });
    expect((await checkIn(user, first.data.id)).ok).toBe(true);

    // Jump past the second booking's grace period and the first booking's end.
    await setClock(user, { date: "2026-12-01", time: "12:20" });
    expect(await runTimedRules()).toEqual({ noShows: 1, overstaysFlagged: 1, compensationExpired: 0 });
    expect((await db.reservation.findUniqueOrThrow({ where: { id: second.data.id } })).status).toBe("no_show");

    // The overstay penalty, stamped with the app clock, is paid before check-out.
    const penalty = await db.penalty.findFirstOrThrow({ where: { reservationId: first.data.id } });
    expect(penalty.issuedAt.toISOString()).toBe(new Date("2026-12-01T12:20:00+08:00").toISOString());
    expect((await payPenaltyOnline(user, penalty.id)).ok).toBe(true);

    // 1 h 20 min over: 2 started hours at 200% of RM 3.00.
    const out = await checkOut(user, first.data.id);
    if (!out.ok) throw new Error(out.error);
    expect(out.data.overstayFeeSen).toBe(1200);

    // Sessions last 7 days of real time: jumping the clock 8 days ahead does not log anyone out.
    await shiftClock(user, 8 * 24 * 60);
    expect(await validateSessionToken(token)).not.toBeNull();
  });
});
