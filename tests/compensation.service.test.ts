import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AuthorizationError } from "@/lib/roles";
import {
  COMPENSATION_DECIDED,
  countPendingCompensation,
  decideCompensation,
  listCompensation,
} from "@/services/compensation";
import { balanceOf } from "@/services/credits";
import { listMyNotifications } from "@/services/notifications";
import { checkIn, createReservation } from "@/services/reservations";
import { decideReport, getMyReport, submitReport } from "@/services/violations";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

const JPEG = [{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]) }];

/** A report on A-01 approved by security at 10:20, leaving RM 6.00 compensation pending. */
async function pendingCompensation(carparkName = "Test Carpark", plate = "AAA1") {
  const { carpark } = await bookingCarpark(carparkName);
  const c = await customerWithCredit(5000, plate);
  const r = await createReservation(c.user, booking(carpark.id, c.vehicle.id, "10:00", 60), NOW);
  if (!r.ok) throw new Error(r.error);
  await checkIn(c.user, r.data.id, klAt("10:00"));
  const rep = await submitReport(c.user, { reservationId: String(r.data.id) }, JPEG, klAt("10:05"));
  if (!rep.ok) throw new Error(rep.error);
  const security = await createUser("security");
  const decided = await decideReport(
    security,
    { reportId: String(rep.data.reportId), decision: "approve", offenderPlate: "BAD1", vehicleOnSite: true, photosClear: true, reason: "Found" },
    klAt("10:20"),
  );
  if (!decided.ok) throw new Error(decided.error);
  const comp = await db.compensation.findUniqueOrThrow({ where: { reportId: rep.data.reportId } });
  return { reporter: c.user, reservationId: r.data.id, compensationId: comp.id, security, admin: await createUser("admin") };
}

describe("decideCompensation", () => {
  it("approval credits the reporter, expiring 12 months after approval, and tells them", async () => {
    const { reporter, reservationId, compensationId, admin } = await pendingCompensation();
    expect(await getMyReport(reporter, reservationId)).toMatchObject({ compensation: { status: "pending", amountSen: 600 } });

    const out = await decideCompensation(admin, { compensationId: String(compensationId), decision: "approve" }, klAt("15:00"));
    expect(out).toMatchObject({ ok: true, data: { status: "approved", amountSen: 600 } });
    expect(await balanceOf(reporter.id)).toBe(4700 + 600);

    const entry = await db.creditEntry.findFirstOrThrow({ where: { userId: reporter.id, kind: "compensation" } });
    expect(entry).toMatchObject({ amountSen: 600, reservationId, createdById: admin.id });
    expect(entry.expiresAt?.toISOString()).toBe(new Date("2027-12-01T15:00:00+08:00").toISOString());
    expect(await db.compensation.findUniqueOrThrow({ where: { id: compensationId } })).toMatchObject({
      status: "approved",
      decidedById: admin.id,
      creditEntryId: entry.id,
    });
    expect((await listMyNotifications(reporter))[0]).toMatchObject({ title: "Compensation added" });
    expect(await getMyReport(reporter, reservationId)).toMatchObject({ compensation: { status: "approved" } });
  });

  it("can be decided only once, even when two admins click at the same time", async () => {
    const { reporter, compensationId, admin } = await pendingCompensation();
    const other = await createUser("admin");
    const input = { compensationId: String(compensationId), decision: "approve" };
    const results = await Promise.all([decideCompensation(admin, input, klAt("15:00")), decideCompensation(other, input, klAt("15:00"))]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: COMPENSATION_DECIDED });
    expect(await balanceOf(reporter.id)).toBe(4700 + 600);
    expect(await decideCompensation(admin, { ...input, decision: "decline", reason: "x" })).toEqual({ ok: false, error: COMPENSATION_DECIDED });
  });

  it("declining needs a reason, adds no credit and tells the reporter why", async () => {
    const { reporter, reservationId, compensationId, admin } = await pendingCompensation();
    expect(await decideCompensation(admin, { compensationId: String(compensationId), decision: "decline", reason: " " })).toMatchObject({
      ok: false,
      field: "reason",
    });
    const out = await decideCompensation(
      admin,
      { compensationId: String(compensationId), decision: "decline", reason: "Several reports for fun this week" },
      klAt("15:00"),
    );
    expect(out).toMatchObject({ ok: true, data: { status: "declined" } });
    expect(await balanceOf(reporter.id)).toBe(4700);
    expect(await db.creditEntry.count({ where: { kind: "compensation" } })).toBe(0);
    const [n] = await listMyNotifications(reporter);
    expect(n).toMatchObject({ title: "Compensation declined" });
    expect(n!.body).toContain("Several reports for fun this week");
    expect(await getMyReport(reporter, reservationId)).toMatchObject({
      compensation: { status: "declined", declineReason: "Several reports for fun this week" },
    });
  });

  it("is admin-only", async () => {
    const { reporter, compensationId, security } = await pendingCompensation();
    const input = { compensationId: String(compensationId), decision: "approve" };
    await expect(decideCompensation(security, input)).rejects.toThrow(AuthorizationError);
    await expect(decideCompensation(reporter, input)).rejects.toThrow(AuthorizationError);
    await expect(listCompensation(security)).rejects.toThrow(AuthorizationError);
    expect(await balanceOf(reporter.id)).toBe(4700);
  });
});

describe("listCompensation", () => {
  it("lists pending payouts with each reporter's history, and recent decisions", async () => {
    const first = await pendingCompensation("First", "AAA1");
    await decideCompensation(first.admin, { compensationId: String(first.compensationId), decision: "decline", reason: "No" });
    const second = await pendingCompensation("Second", "BBB2");

    expect(await countPendingCompensation(second.admin)).toBe(1);
    const { pending, recent } = await listCompensation(second.admin);
    expect(pending.map((c) => c.id)).toEqual([second.compensationId]);
    expect(pending[0]).toMatchObject({ amountSen: 600, hours: 2, hourlyRateSen: 300, report: { slotLabel: "A-01", offenderPlate: "BAD1" } });
    expect(pending[0]!.reporterHistory).toEqual({ approved: 0, declined: 0, pending: 1 });
    expect(recent.map((c) => [c.id, c.status, c.reporterHistory.declined])).toEqual([[first.compensationId, "declined", 1]]);
  });
});
