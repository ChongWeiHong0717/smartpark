import { describe, expect, it } from "vitest";
import { bookingFee, overstayFee, startedHours } from "@/lib/booking/pricing";
import { canCancel, checkInWindow } from "@/lib/booking/rules";
import { assertTransition, canTransition, InvalidTransitionError, RESERVATION_STATUSES, TRANSITIONS } from "@/lib/booking/status";
import { blockedInterval, checkWindow, overlaps } from "@/lib/booking/window";
import { checkSettingsConsistency, DEFAULT_SETTINGS, mergeSettings } from "@/lib/settings";
import { formatDuration, klDateString, klTimeString, parseKLDateTime } from "@/lib/time";

const at = (iso: string) => new Date(iso);
const min = (n: number) => n * 60_000;

describe("pricing", () => {
  it("charges every started hour", () => {
    const start = at("2026-12-01T02:00:00Z");
    expect(startedHours(start, at("2026-12-01T03:00:00Z"))).toBe(1);
    expect(startedHours(start, at("2026-12-01T03:20:00Z"))).toBe(2);
    expect(startedHours(start, at("2026-12-01T02:15:00Z"))).toBe(1);
    expect(startedHours(start, start)).toBe(0);
    expect(startedHours(start, at("2026-12-01T01:00:00Z"))).toBe(0);
    expect(bookingFee(300, start, at("2026-12-01T03:20:00Z"))).toBe(600);
    expect(bookingFee(300, start, at("2026-12-01T05:00:00Z"))).toBe(900);
  });

  it("charges overstay per started hour at the percentage, rounded up to the sen", () => {
    const end = at("2026-12-01T05:00:00Z");
    expect(overstayFee(300, 200, end, end)).toBe(0);
    expect(overstayFee(300, 200, end, at("2026-12-01T04:30:00Z"))).toBe(0);
    expect(overstayFee(300, 200, end, at("2026-12-01T05:00:01Z"))).toBe(600);
    expect(overstayFee(300, 200, end, at("2026-12-01T06:10:00Z"))).toBe(1200);
    expect(overstayFee(250, 150, end, at("2026-12-01T05:30:00Z"))).toBe(375);
    expect(overstayFee(333, 150, end, at("2026-12-01T05:30:00Z"))).toBe(500); // 499.5 rounds up
  });
});

describe("checkWindow", () => {
  const now = at("2026-12-01T00:00:00Z");
  const s = DEFAULT_SETTINGS;

  it("accepts a valid future window", () => {
    expect(checkWindow(at("2026-12-01T02:15:00Z"), 75, now, s)).toEqual({ ok: true });
  });

  it("requires step-aligned start and duration", () => {
    expect(checkWindow(at("2026-12-01T02:10:00Z"), 60, now, s)).toMatchObject({ ok: false, field: "time" });
    expect(checkWindow(at("2026-12-01T02:00:00Z"), 80, now, s)).toMatchObject({ ok: false, field: "duration" });
    expect(checkWindow(at("2026-12-01T02:00:00Z"), 0, now, s)).toMatchObject({ ok: false, field: "duration" });
  });

  it("limits the length and how far ahead", () => {
    expect(checkWindow(at("2026-12-01T02:00:00Z"), 12 * 60, now, s).ok).toBe(true);
    expect(checkWindow(at("2026-12-01T02:00:00Z"), 12 * 60 + 15, now, s)).toMatchObject({ ok: false, field: "duration" });
    expect(checkWindow(at("2026-12-15T00:00:00Z"), 60, now, s).ok).toBe(true);
    expect(checkWindow(at("2026-12-15T00:15:00Z"), 60, now, s)).toMatchObject({ ok: false, field: "date" });
  });

  it("rejects the past and now", () => {
    expect(checkWindow(now, 60, now, s)).toMatchObject({ ok: false, field: "time" });
    expect(checkWindow(at("2026-11-30T23:45:00Z"), 60, now, s)).toMatchObject({ ok: false, field: "time" });
  });
});

describe("blockedInterval", () => {
  const res = { startAt: at("2026-12-01T02:00:00Z"), endAt: at("2026-12-01T03:00:00Z") };
  const now = at("2026-12-01T00:00:00Z");

  it("adds the gap on both sides", () => {
    const b = blockedInterval({ ...res, status: "booked" }, 15, now);
    expect(b).toEqual({ start: res.startAt.getTime() - min(15), end: res.endAt.getTime() + min(15) });
  });

  it("treats bookings exactly the gap apart as not overlapping", () => {
    const b = blockedInterval({ ...res, status: "booked" }, 15, now);
    const next = { start: res.endAt.getTime() + min(15), end: res.endAt.getTime() + min(75) };
    expect(overlaps(b, next)).toBe(false);
    expect(overlaps(b, { ...next, start: next.start - min(1) })).toBe(true);
  });

  it("keeps an overstaying checked-in car blocking until now plus the gap", () => {
    const late = at("2026-12-01T04:00:00Z");
    expect(blockedInterval({ ...res, status: "checked_in" }, 15, late).end).toBe(late.getTime() + min(15));
    expect(blockedInterval({ ...res, status: "booked" }, 15, late).end).toBe(res.endAt.getTime() + min(15));
  });
});

describe("status transitions", () => {
  it("allows exactly the documented changes", () => {
    const allowed = new Set(Object.entries(TRANSITIONS).flatMap(([from, tos]) => tos.map((to) => `${from}>${to}`)));
    expect([...allowed].sort()).toEqual(
      ["booked>cancelled", "booked>checked_in", "booked>no_show", "checked_in>cancelled", "checked_in>completed"].sort(),
    );
    for (const from of RESERVATION_STATUSES) {
      for (const to of RESERVATION_STATUSES) {
        expect(canTransition(from, to)).toBe(allowed.has(`${from}>${to}`));
        if (!allowed.has(`${from}>${to}`)) expect(() => assertTransition(from, to)).toThrow(InvalidTransitionError);
      }
    }
  });
});

describe("cancel and check-in windows", () => {
  const start = at("2026-12-01T02:00:00Z");

  it("allows cancelling until the cut-off, inclusive", () => {
    expect(canCancel(start, at("2026-12-01T01:00:00Z"), 60)).toBe(true);
    expect(canCancel(start, at("2026-12-01T01:00:01Z"), 60)).toBe(false);
  });

  it("opens check-in from early minutes before to grace minutes after the start", () => {
    expect(checkInWindow(start, at("2026-12-01T01:44:59Z"), 15, 15)).toBe("early");
    expect(checkInWindow(start, at("2026-12-01T01:45:00Z"), 15, 15)).toBe("open");
    expect(checkInWindow(start, at("2026-12-01T02:15:00Z"), 15, 15)).toBe("open");
    expect(checkInWindow(start, at("2026-12-01T02:15:01Z"), 15, 15)).toBe("late");
  });
});

describe("Malaysia time", () => {
  it("parses KL wall time into UTC", () => {
    expect(parseKLDateTime("2026-12-01", "10:00")?.toISOString()).toBe("2026-12-01T02:00:00.000Z");
    expect(parseKLDateTime("2026-12-01", "07:30")?.toISOString()).toBe("2026-11-30T23:30:00.000Z");
  });

  it("rejects invalid dates and times", () => {
    expect(parseKLDateTime("2026-02-30", "10:00")).toBeNull();
    expect(parseKLDateTime("2026-12-01", "24:00")).toBeNull();
    expect(parseKLDateTime("2026-12-1", "10:00")).toBeNull();
    expect(parseKLDateTime("2026-12-01", "9:00")).toBeNull();
  });

  it("formats back to KL date and time", () => {
    const d = at("2026-11-30T23:30:00Z");
    expect(klDateString(d)).toBe("2026-12-01");
    expect(klTimeString(d)).toBe("07:30");
    expect(formatDuration(80)).toBe("1 h 20 min");
    expect(formatDuration(60)).toBe("1 h");
    expect(formatDuration(15)).toBe("15 min");
  });
});

describe("settings", () => {
  it("merges valid stored values and ignores unknown or out-of-range ones", () => {
    const merged = mergeSettings([
      { key: "gapMinutes", value: 30 },
      { key: "overstayRatePercent", value: 5 },
      { key: "nonsense", value: 1 },
    ]);
    expect(merged.gapMinutes).toBe(30);
    expect(merged.overstayRatePercent).toBe(DEFAULT_SETTINGS.overstayRatePercent);
  });

  it("checks settings that depend on each other", () => {
    expect(checkSettingsConsistency(DEFAULT_SETTINGS)).toBeNull();
    expect(checkSettingsConsistency({ ...DEFAULT_SETTINGS, topUpMinSen: 60_000 })).toMatch(/top-up/);
    expect(checkSettingsConsistency({ ...DEFAULT_SETTINGS, bookingStepMinutes: 25 })).toMatch(/step/);
  });
});
