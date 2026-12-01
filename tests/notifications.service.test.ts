import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { balanceOf } from "@/services/credits";
import { listMyNotifications, markAllRead, unreadCount } from "@/services/notifications";
import { checkIn, createReservation, flagOverstays } from "@/services/reservations";
import { updateSettings } from "@/services/settings";
import { decideReport, submitReport } from "@/services/violations";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

const JPEG = [{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]) }];

/** A customer checked in on A-01 at 10:00 who has reported the slot at 10:05. */
async function reported(carparkName = "Test Carpark") {
  const { carpark } = await bookingCarpark(carparkName);
  const c = await customerWithCredit(5000, "AAA1");
  const r = await createReservation(c.user, booking(carpark.id, c.vehicle.id, "10:00", 60), NOW);
  if (!r.ok) throw new Error(r.error);
  await checkIn(c.user, r.data.id, klAt("10:00"));
  const rep = await submitReport(c.user, { reservationId: String(r.data.id) }, JPEG, klAt("10:05"));
  if (!rep.ok) throw new Error(rep.error);
  return { carpark, reporter: c.user, reservationId: r.data.id, reportId: rep.data.reportId, security: await createUser("security") };
}

const decision = (reportId: number, decision: "approve" | "reject", plate = "BAD1") => ({
  reportId: String(reportId),
  decision,
  offenderPlate: plate,
  vehicleOnSite: true,
  photosClear: true,
  reason: decision === "approve" ? "Car found in the slot" : "Slot was empty",
});

describe("report decision notifications and compensation", () => {
  it("security approval tells the reporter 2 hours of compensation awaits an administrator", async () => {
    const { reporter, reservationId, reportId, security } = await reported();
    const out = await decideReport(security, decision(reportId, "approve"), klAt("10:20"));
    expect(out).toMatchObject({ ok: true, data: { compensationPendingSen: 600 } });
    expect(await balanceOf(reporter.id)).toBe(4700); // nothing credited yet

    const [n] = await listMyNotifications(reporter);
    expect(n).toMatchObject({ title: "Report approved", link: `/customer/reservations/${reservationId}`, readAt: null });
    expect(n!.body).toContain("Compensation of RM 6.00 is waiting for an administrator's approval");
    expect(await unreadCount(reporter)).toBe(1);
  });

  it("rejection tells the reporter why, with no credit", async () => {
    const { reporter, reportId, security } = await reported();
    await decideReport(security, decision(reportId, "reject"), klAt("10:20"));
    const [n] = await listMyNotifications(reporter);
    expect(n).toMatchObject({ title: "Report rejected" });
    expect(n!.body).toContain("Slot was empty");
    expect(await balanceOf(reporter.id)).toBe(4700);
  });

  it("uses the configured hours, and 0 hours gives no credit but still notifies", async () => {
    const admin = await createUser("admin");
    const saved = await updateSettings(admin, { ...DEFAULT_SETTINGS, compensationHours: 0 });
    if (!saved.ok) throw new Error(saved.error);
    const { reporter, reportId, security } = await reported();
    expect(await decideReport(security, decision(reportId, "approve"), klAt("10:20"))).toMatchObject({ data: { compensationPendingSen: 0 } });
    expect(await db.compensation.count()).toBe(0);
    expect((await listMyNotifications(reporter))[0]?.body).toBe("Your report on slot A-01 was approved.");
  });

  it("tells a registered offender about the fine, and nobody for an unregistered plate", async () => {
    const offender = await customerWithCredit(0, "BAD1");
    const { reportId, security } = await reported();
    await decideReport(security, decision(reportId, "approve", "BAD1"), klAt("10:20"));
    const [n] = await listMyNotifications(offender.user);
    expect(n).toMatchObject({ title: "Fine recorded", link: "/customer/penalties" });
    expect(n!.body).toContain("RM 50.00");

    const second = await reported("Second Carpark");
    await decideReport(second.security, decision(second.reportId, "approve", "NOBODY9"), klAt("10:20"));
    expect(await db.notification.count({ where: { title: "Fine recorded" } })).toBe(1);
  });

  it("writes nothing when the decision fails", async () => {
    const { reporter, reportId, security } = await reported();
    const bad = await decideReport(security, { ...decision(reportId, "approve"), vehicleOnSite: false, photosClear: false });
    expect(bad.ok).toBe(false);
    await decideReport(security, decision(reportId, "reject"), klAt("10:20"));
    expect((await decideReport(security, decision(reportId, "approve"))).ok).toBe(false); // already decided
    expect(await db.notification.count({ where: { userId: reporter.id } })).toBe(1);
  });
});

describe("overstay fine notification", () => {
  it("is sent once, when the fine is recorded", async () => {
    const { carpark } = await bookingCarpark();
    const c = await customerWithCredit(5000);
    const r = await createReservation(c.user, booking(carpark.id, c.vehicle.id, "10:00", 60), NOW);
    if (!r.ok) throw new Error(r.error);
    await checkIn(c.user, r.data.id, klAt("10:00"));
    await flagOverstays(klAt("11:05"));
    await flagOverstays(klAt("11:30"));
    const list = await listMyNotifications(c.user);
    expect(list.map((n) => n.title)).toEqual(["Overstay fine"]);
  });
});

describe("reading notifications", () => {
  it("shows each user only their own, and marks all as read", async () => {
    const { reporter, reportId, security } = await reported();
    await decideReport(security, decision(reportId, "approve"), klAt("10:20"));
    const other = await createUser("customer");
    expect(await listMyNotifications(other)).toEqual([]);
    expect(await markAllRead(other)).toBe(0);
    expect(await unreadCount(reporter)).toBe(1);

    expect(await markAllRead(reporter)).toBe(1);
    expect(await unreadCount(reporter)).toBe(0);
    expect((await listMyNotifications(reporter))[0]?.readAt).not.toBeNull();
    expect(await markAllRead(reporter)).toBe(0);
  });
});
