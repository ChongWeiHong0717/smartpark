import { existsSync, readdirSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AuthorizationError, type Actor } from "@/lib/roles";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { photoDir } from "@/lib/violations/photos";
import { balanceOf, expireCompensation } from "@/services/credits";
import { runTimedRules } from "@/services/jobs";
import {
  hasUnpaidPenalty,
  listBlockedCustomers,
  listUnpaidPenalties,
  payPenaltyOnline,
  recordPenaltyPaidAtOffice,
} from "@/services/penalties";
import { checkIn, createReservation, flagOverstays, PENALTY_UNPAID } from "@/services/reservations";
import { updateSettings } from "@/services/settings";
import {
  ALREADY_REPORTED,
  CANNOT_APPROVE,
  decideReport,
  getMyReport,
  getPhotoForViewer,
  getReportForStaff,
  NOT_CHECKED_IN,
  REPORT_DECIDED,
  startReview,
  submitReport,
} from "@/services/violations";
import { decideCompensation } from "@/services/compensation";
import { booking, bookingCarpark, customerWithCredit, klAt, NOW } from "./support/booking";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

const JPEG = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]) };

async function book(user: Actor, carparkId: number, vehicleId: number, time: string, minutes: number) {
  const result = await createReservation(user, booking(carparkId, vehicleId, time, minutes), NOW);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

/** A customer booked 10:00–11:00 (RM 3.00) and checked in at 10:00. */
async function checkedIn(carparkId: number, plate: string) {
  const c = await customerWithCredit(5000, plate);
  const res = await book(c.user, carparkId, c.vehicle.id, "10:00", 60);
  const ci = await checkIn(c.user, res.id, klAt("10:00"));
  if (!ci.ok) throw new Error(ci.error);
  return { ...c, res };
}

async function report(user: Actor, reservationId: number, at = "10:05") {
  const r = await submitReport(user, { reservationId: String(reservationId), description: "A red car is in my slot" }, [JPEG], klAt(at));
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

/** An administrator approves the compensation created for a report. */
async function approveCompensation(reportId: number, at: Date) {
  const c = await db.compensation.findUniqueOrThrow({ where: { reportId } });
  const out = await decideCompensation(await createUser("admin"), { compensationId: String(c.id), decision: "approve" }, at);
  if (!out.ok) throw new Error(out.error);
  return out.data;
}

const approve = (reportId: number, offenderPlate: string, extra: Record<string, unknown> = {}) => ({
  reportId: String(reportId),
  decision: "approve",
  offenderPlate,
  vehicleOnSite: true,
  photosClear: true,
  reason: "Car found in the slot",
  notes: "Checked at 10:20",
  ...extra,
});

describe("submitReport", () => {
  it("moves the booking to a buffer slot first, at no charge, and stores the report and photos", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    expect(a.res.slotLabel).toBe("A-01");

    const out = await report(a.user, a.res.id);
    expect(out).toMatchObject({ moved: true, slotLabel: "A-04" });

    const res = await db.reservation.findUniqueOrThrow({ where: { id: a.res.id } });
    expect(res).toMatchObject({ status: "checked_in", slotLabel: "A-04" });
    expect(await balanceOf(a.user.id)).toBe(4700);
    const rep = await db.violationReport.findUniqueOrThrow({ where: { id: out.reportId }, include: { photos: true } });
    expect(rep).toMatchObject({ status: "submitted", slotLabel: "A-01", outcome: "moved", movedToSlotLabel: "A-04", reporterId: a.user.id });
    expect(rep.submittedAt.toISOString()).toBe(klAt("10:05").toISOString());
    expect(rep.slotBlockedUntil.toISOString()).toBe(klAt("11:00").toISOString());
    expect(rep.photos).toHaveLength(1);
    expect(existsSync(`${photoDir()}/${rep.photos[0]!.fileName}`)).toBe(true);
    const event = await db.reservationEvent.findFirstOrThrow({ where: { reservationId: a.res.id, note: { startsWith: "Moved" } } });
    expect(event.note).toContain("from slot A-01 to A-04");
  });

  it("uses the nearest regular slot once the buffer is taken, skipping the reported slot", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1"); // A-01
    const b = await checkedIn(carpark.id, "BBB2"); // A-02
    await report(a.user, a.res.id); // -> A-04 (buffer)
    // A-01 is held by the open report, A-02 is b's own slot, so b goes to A-03.
    expect(await report(b.user, b.res.id)).toMatchObject({ moved: true, slotLabel: "A-03" });
  });

  it("cancels and refunds the fee when no slot is free", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1"); // A-01
    const b = await checkedIn(carpark.id, "BBB2"); // A-02
    await checkedIn(carpark.id, "CCC3"); // A-03
    await report(a.user, a.res.id); // -> A-04

    const out = await report(b.user, b.res.id);
    expect(out).toMatchObject({ moved: false, refundSen: 300 });
    expect((await db.reservation.findUniqueOrThrow({ where: { id: b.res.id } })).status).toBe("cancelled");
    expect(await balanceOf(b.user.id)).toBe(5000);
    expect(await db.violationReport.findUniqueOrThrow({ where: { id: out.reportId } })).toMatchObject({ outcome: "cancelled", movedToSlotLabel: null });
  });

  it("is allowed once, only on your own checked-in booking, with valid photos; failures leave no files", async () => {
    const { carpark } = await bookingCarpark();
    const c = await customerWithCredit(5000, "AAA1");
    const booked = await book(c.user, carpark.id, c.vehicle.id, "10:00", 60);
    const filesBefore = existsSync(photoDir()) ? readdirSync(photoDir()).length : 0;

    const input = { reservationId: String(booked.id) };
    expect(await submitReport(c.user, input, [JPEG], klAt("09:50"))).toEqual({ ok: false, error: NOT_CHECKED_IN });
    await checkIn(c.user, booked.id, klAt("09:50"));
    const stranger = await createUser("customer");
    expect((await submitReport(stranger, input, [JPEG], klAt("09:55"))).ok).toBe(false);
    expect(await submitReport(c.user, input, [], klAt("09:55"))).toMatchObject({ ok: false, field: "photos" });
    expect(await submitReport(c.user, input, [{ bytes: new Uint8Array(Buffer.from("hello")) }], klAt("09:55"))).toMatchObject({
      ok: false,
      field: "photos",
    });
    expect(readdirSync(photoDir()).length).toBe(filesBefore);

    await report(c.user, booked.id, "09:55");
    expect(await submitReport(c.user, input, [JPEG], klAt("09:56"))).toEqual({ ok: false, error: ALREADY_REPORTED });
    const security = await createUser("security");
    await expect(submitReport(security, input, [JPEG])).rejects.toThrow(AuthorizationError);
  });

  it("keeps the reported slot out of new bookings while the report is open", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    const { reportId } = await report(a.user, a.res.id);
    const other = await customerWithCredit(5000, "OTH1");
    const before = await createReservation(other.user, booking(carpark.id, other.vehicle.id, "10:30", 30), klAt("10:06"));
    expect(before).toMatchObject({ ok: true, data: { slotLabel: "A-02" } });

    const security = await createUser("security");
    const rejected = await decideReport(
      security,
      { reportId: String(reportId), decision: "reject", vehicleOnSite: false, photosClear: false, reason: "Slot was empty" },
      klAt("10:10"),
    );
    expect(rejected.ok).toBe(true);
    const after = await createReservation(other.user, booking(carpark.id, other.vehicle.id, "10:30", 30), klAt("10:11"));
    expect(after).toMatchObject({ ok: true, data: { slotLabel: "A-01" } });
  });
});

describe("decideReport", () => {
  it("approves: wrong-slot penalty on the registered owner, compensation that expires, owner blocked until paid", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    const offender = await customerWithCredit(5000, "BAD123");
    const { reportId } = await report(a.user, a.res.id);
    const security = await createUser("security");

    expect(await startReview(security, reportId, klAt("10:10"))).toEqual({ ok: true, data: null });
    expect((await startReview(security, reportId)).ok).toBe(false);
    const decided = await decideReport(security, approve(reportId, "bad 123"), klAt("10:20"));
    expect(decided).toEqual({
      ok: true,
      data: { status: "approved", penalty: { reason: "wrong_slot", amountSen: 5000, registered: true }, compensationPendingSen: 600 },
    });

    const rep = await db.violationReport.findUniqueOrThrow({ where: { id: reportId } });
    expect(rep).toMatchObject({
      status: "approved",
      offenderPlate: "BAD123",
      reviewerId: security.id,
      decisionReason: "Car found in the slot",
      investigationNotes: "Checked at 10:20",
      vehicleOnSite: true,
      photosClear: true,
    });
    expect(rep.reviewStartedAt?.toISOString()).toBe(klAt("10:10").toISOString());

    // Compensation waits for an administrator: no credit until then.
    expect(await db.compensation.findUniqueOrThrow({ where: { reportId } })).toMatchObject({ status: "pending", amountSen: 600 });
    expect(await balanceOf(a.user.id)).toBe(4700);
    await approveCompensation(reportId, klAt("10:30"));
    const comp = await db.creditEntry.findFirstOrThrow({ where: { userId: a.user.id, kind: "compensation" } });
    expect(comp.amountSen).toBe(600); // 2 hours at RM 3.00
    expect(comp.expiresAt?.toISOString()).toBe(new Date("2027-12-01T10:30:00+08:00").toISOString());
    expect(await balanceOf(a.user.id)).toBe(4700 + 600);

    // The offender is blocked from booking until the penalty is paid at the office.
    expect(await createReservation(offender.user, booking(carpark.id, offender.vehicle.id, "14:00", 60), NOW)).toEqual({
      ok: false,
      error: PENALTY_UNPAID,
    });
    const admin = await createUser("admin");
    const blocked = await listBlockedCustomers(admin);
    expect(blocked.map((b) => [b.id, b.totalOwedSen])).toEqual([[offender.user.id, 5000]]);
    const [penalty] = await listUnpaidPenalties(security);
    expect(penalty).toMatchObject({ reason: "wrong_slot", plateNumber: "BAD123", customer: { id: offender.user.id } });
    expect(await recordPenaltyPaidAtOffice(security, penalty!.id, klAt("10:30"))).toEqual({ ok: true, data: null });
    expect(await listBlockedCustomers(admin)).toEqual([]);
    expect((await createReservation(offender.user, booking(carpark.id, offender.vehicle.id, "14:00", 60), NOW)).ok).toBe(true);

    expect(await decideReport(security, approve(reportId, "BAD123"))).toEqual({ ok: false, error: REPORT_DECIDED });
  });

  it("records the penalty against an unregistered plate without blocking anyone", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    const { reportId } = await report(a.user, a.res.id);
    const security = await createUser("security");
    const decided = await decideReport(security, approve(reportId, "NOBODY1"), klAt("10:20"));
    expect(decided).toMatchObject({ ok: true, data: { penalty: { reason: "wrong_slot", registered: false }, compensationPendingSen: 600 } });
    expect(await db.penalty.findFirstOrThrow({ where: { plateNumber: "NOBODY1" } })).toMatchObject({ userId: null, settledAt: null });
  });

  it("treats the overstaying previous booking as an overstay, with one penalty in total", async () => {
    const { carpark } = await bookingCarpark();
    const prev = await customerWithCredit(5000, "LATE1");
    const p = await book(prev.user, carpark.id, prev.vehicle.id, "09:00", 60); // A-01 until 10:00
    await checkIn(prev.user, p.id, klAt("09:00"));
    const next = await customerWithCredit(5000, "NEXT1");
    const n = await book(next.user, carpark.id, next.vehicle.id, "10:15", 60); // A-01 again
    expect(n.slotLabel).toBe("A-01");
    await checkIn(next.user, n.id, klAt("10:15"));
    const { reportId } = await report(next.user, n.id, "10:16");

    const security = await createUser("security");
    const decided = await decideReport(security, approve(reportId, "LATE1"), klAt("10:20"));
    expect(decided).toMatchObject({ ok: true, data: { penalty: { reason: "overstay", amountSen: 5000, registered: true } } });
    await flagOverstays(klAt("10:21"));
    const penalties = await db.penalty.findMany({ where: { plateNumber: "LATE1" } });
    expect(penalties).toEqual([expect.objectContaining({ reason: "overstay", reservationId: p.id, violationReportId: reportId })]);
    expect(await hasUnpaidPenalty(db, prev.user.id)).toBe(true);
  });

  it("requires the car on site or clear photos to approve, a reason, and staff", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    const { reportId } = await report(a.user, a.res.id);
    const security = await createUser("security");

    expect(await decideReport(security, approve(reportId, "BAD1", { vehicleOnSite: false, photosClear: false }))).toEqual({
      ok: false,
      error: CANNOT_APPROVE,
    });
    expect((await decideReport(security, approve(reportId, "BAD1", { vehicleOnSite: false, photosClear: true }), klAt("10:20"))).ok).toBe(
      true,
    );
    await expect(decideReport(a.user, approve(reportId, "BAD1"))).rejects.toThrow(AuthorizationError);

    const b = await checkedIn(carpark.id, "BBB2");
    const second = await report(b.user, b.res.id);
    expect(await decideReport(security, approve(second.reportId, ""))).toMatchObject({ ok: false, field: "offenderPlate" });
    expect(await decideReport(security, approve(second.reportId, "BBB2"))).toMatchObject({ ok: false, field: "offenderPlate" });
    expect(await decideReport(security, { ...approve(second.reportId, ""), decision: "reject", reason: " " })).toMatchObject({
      ok: false,
      field: "reason",
    });
  });

  it("rejects with no penalty and no compensation", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    const { reportId } = await report(a.user, a.res.id);
    const security = await createUser("security");
    const out = await decideReport(
      security,
      { reportId: String(reportId), decision: "reject", vehicleOnSite: false, photosClear: false, reason: "Photos do not show a plate" },
      klAt("10:30"),
    );
    expect(out).toEqual({ ok: true, data: { status: "rejected", penalty: null, compensationPendingSen: 0 } });
    expect(await db.penalty.count()).toBe(0);
    expect(await balanceOf(a.user.id)).toBe(4700);
    expect(await getMyReport(a.user, a.res.id)).toMatchObject({ status: "rejected", decisionReason: "Photos do not show a plate" });
  });

  it("uses the configured penalty and compensation amounts", async () => {
    const admin = await createUser("admin");
    const saved = await updateSettings(admin, { ...DEFAULT_SETTINGS, wrongSlotPenaltySen: 8000, compensationHours: 5, compensationExpiryMonths: 6 });
    if (!saved.ok) throw new Error(saved.error);
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    const { reportId } = await report(a.user, a.res.id);
    const security = await createUser("security");
    await decideReport(security, approve(reportId, "BAD1"), klAt("10:20"));
    await approveCompensation(reportId, klAt("10:20"));
    expect((await db.penalty.findFirstOrThrow()).amountSen).toBe(8000);
    const comp = await db.creditEntry.findFirstOrThrow({ where: { kind: "compensation" } });
    expect(comp.amountSen).toBe(1500); // 5 hours at RM 3.00
    expect(comp.expiresAt?.toISOString()).toBe(new Date("2027-06-01T10:20:00+08:00").toISOString());
  });
});

describe("penalty payment", () => {
  it("lets a customer pay only their own penalty, once", async () => {
    const owner = await customerWithCredit(0, "OWN1");
    const other = await customerWithCredit(0, "OTH1");
    const p = await db.penalty.create({
      data: { plateNumber: "OWN1", userId: owner.user.id, reason: "wrong_slot", amountSen: 5000, issuedAt: NOW },
    });
    expect((await payPenaltyOnline(other.user, p.id)).ok).toBe(false);
    expect(await payPenaltyOnline(owner.user, p.id, NOW)).toEqual({ ok: true, data: null });
    expect(await db.penalty.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ settledVia: "online_card", settledById: owner.user.id });
    expect((await payPenaltyOnline(owner.user, p.id)).ok).toBe(false);
    const security = await createUser("security");
    expect((await recordPenaltyPaidAtOffice(security, p.id)).ok).toBe(false);
    await expect(recordPenaltyPaidAtOffice(owner.user, p.id)).rejects.toThrow(AuthorizationError);
    await expect(listBlockedCustomers(security)).rejects.toThrow(AuthorizationError);
  });
});

describe("compensation expiry", () => {
  it("removes unspent compensation once it expires, and only once", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1"); // 4700 left
    const { reportId } = await report(a.user, a.res.id);
    const security = await createUser("security");
    await decideReport(security, approve(reportId, "BAD1"), klAt("10:20"));
    await approveCompensation(reportId, klAt("10:20")); // +600 (2 h at RM 3.00), expires 1 Dec 2027 10:20
    // Spending takes the soonest-expiring credit first, so this comes out of the compensation.
    await db.creditEntry.create({ data: { userId: a.user.id, amountSen: -400, kind: "booking_charge", note: "test spend" } });

    const expiry = new Date("2027-12-01T10:20:00+08:00");
    expect(await expireCompensation(new Date(expiry.getTime() - 1))).toBe(0);
    expect(await runTimedRules(expiry)).toMatchObject({ compensationExpired: 1 });
    // 600 compensation, 400 spent from it first: 200 expires.
    const entry = await db.creditEntry.findFirstOrThrow({ where: { userId: a.user.id, kind: "compensation_expiry" } });
    expect(entry.amountSen).toBe(-200);
    expect(await balanceOf(a.user.id)).toBe(4700 + 600 - 400 - 200);
    expect(await expireCompensation(new Date(expiry.getTime() + 60_000))).toBe(0);
  });
});

describe("report reads and photo access", () => {
  it("show photos to the reporter, security and admins only, and hide internal notes from the customer", async () => {
    const { carpark } = await bookingCarpark();
    const a = await checkedIn(carpark.id, "AAA1");
    const { reportId } = await report(a.user, a.res.id);
    const security = await createUser("security");
    await decideReport(security, approve(reportId, "BAD1"), klAt("10:20"));

    const mine = await getMyReport(a.user, a.res.id);
    expect(mine).toMatchObject({ status: "approved", compensation: { status: "pending", amountSen: 600 }, photoIds: [expect.any(Number)] });
    expect(mine).not.toHaveProperty("investigationNotes");
    const photoId = mine!.photoIds[0]!;

    expect(await getPhotoForViewer(a.user, photoId)).toMatchObject({ mimeType: "image/jpeg" });
    expect(await getPhotoForViewer(security, photoId)).not.toBeNull();
    expect(await getPhotoForViewer(await createUser("admin"), photoId)).not.toBeNull();
    expect(await getPhotoForViewer(await createUser("customer"), photoId)).toBeNull();

    const detail = await getReportForStaff(security, reportId);
    expect(detail).toMatchObject({ investigationNotes: "Checked at 10:20", penalty: { reason: "wrong_slot" }, photos: [{ id: photoId }] });
    await expect(getReportForStaff(a.user, reportId)).rejects.toThrow(AuthorizationError);
  });
});
