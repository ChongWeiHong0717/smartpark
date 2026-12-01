import { describe, expect, it } from "vitest";
import { addMonths, expiredUnspent, type LedgerEntry } from "@/lib/credits/expiry";
import { checkPhotos, isSafePhotoName, MAX_PHOTO_BYTES, MAX_PHOTOS, sniffImage } from "@/lib/violations/photos";
import {
  assertReportTransition,
  canApprove,
  canReportTransition,
  InvalidReportTransitionError,
} from "@/lib/violations/status";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]);

describe("photo checks", () => {
  it("detect JPEG, PNG and WebP from the bytes, not the name", () => {
    expect(sniffImage(JPEG)?.mimeType).toBe("image/jpeg");
    expect(sniffImage(PNG)?.mimeType).toBe("image/png");
    expect(sniffImage(WEBP)?.mimeType).toBe("image/webp");
    expect(sniffImage(new Uint8Array(Buffer.from("<svg onload=alert(1)>")))).toBeNull();
  });

  it("need 1 to 4 images, each within the size limit", () => {
    expect(checkPhotos([]).ok).toBe(false);
    expect(checkPhotos([{ bytes: new Uint8Array() }]).ok).toBe(false);
    expect(checkPhotos([{ bytes: JPEG }, { bytes: PNG }])).toMatchObject({ ok: true, types: [{ ext: "jpg" }, { ext: "png" }] });
    expect(checkPhotos(Array.from({ length: MAX_PHOTOS + 1 }, () => ({ bytes: JPEG }))).ok).toBe(false);
    const big = new Uint8Array(MAX_PHOTO_BYTES + 1);
    big.set(JPEG);
    expect(checkPhotos([{ bytes: big }]).ok).toBe(false);
    expect(checkPhotos([{ bytes: new Uint8Array(Buffer.from("not an image")) }]).ok).toBe(false);
  });

  it("only accept server-generated file names", () => {
    expect(isSafePhotoName("3f2c1a9e-1b2c-4d5e-8f90-123456789abc.jpg")).toBe(true);
    expect(isSafePhotoName("../../.env")).toBe(false);
    expect(isSafePhotoName("3f2c1a9e-1b2c-4d5e-8f90-123456789abc.svg")).toBe(false);
  });
});

describe("report status", () => {
  it("allows Submitted -> Under review -> Approved/Rejected and nothing after a decision", () => {
    expect(canReportTransition("submitted", "under_review")).toBe(true);
    expect(canReportTransition("submitted", "approved")).toBe(true);
    expect(canReportTransition("under_review", "rejected")).toBe(true);
    expect(canReportTransition("under_review", "submitted")).toBe(false);
    expect(canReportTransition("approved", "rejected")).toBe(false);
    expect(() => assertReportTransition("rejected", "approved")).toThrow(InvalidReportTransitionError);
  });

  it("approves a car that already left only when the photos are clear", () => {
    expect(canApprove(true, false)).toBe(true);
    expect(canApprove(false, true)).toBe(true);
    expect(canApprove(false, false)).toBe(false);
  });
});

describe("compensation expiry", () => {
  const T = new Date("2027-12-01T00:00:00Z");
  const before = new Date(T.getTime() - 1);
  let id = 0;
  const e = (amountSen: number, kind: LedgerEntry["kind"], expiresAt: Date | null = null): LedgerEntry => ({
    id: ++id,
    amountSen,
    kind,
    expiresAt,
  });

  it("expires only what is unspent, spending compensation before credit that never expires", () => {
    expect(expiredUnspent([e(1000, "compensation", T), e(-300, "booking_charge")], T)).toBe(700);
    expect(expiredUnspent([e(5000, "topup"), e(1000, "compensation", T), e(-800, "booking_charge")], T)).toBe(200);
    expect(expiredUnspent([e(5000, "topup"), e(1000, "compensation", T), e(-1500, "booking_charge")], T)).toBe(0);
  });

  it("counts credit added after spending as a new lot", () => {
    expect(expiredUnspent([e(1000, "topup"), e(-1000, "booking_charge"), e(1000, "compensation", T)], T)).toBe(1000);
  });

  it("waits for the expiry time and is not repeated after an expiry entry", () => {
    const entries = [e(1000, "compensation", T), e(-300, "booking_charge")];
    expect(expiredUnspent(entries, before)).toBe(0);
    expect(expiredUnspent([...entries, e(-700, "compensation_expiry")], T)).toBe(0);
  });

  it("handles several awards with different expiry dates", () => {
    const later = addMonths(T, 1);
    const entries = [e(1000, "compensation", T), e(1000, "compensation", later), e(-1200, "booking_charge")];
    expect(expiredUnspent(entries, T)).toBe(0); // the first award was spent in full
    expect(expiredUnspent(entries, later)).toBe(800);
  });

  it("adds calendar months", () => {
    expect(addMonths(new Date("2026-12-01T02:00:00Z"), 12).toISOString()).toBe("2027-12-01T02:00:00.000Z");
  });
});
