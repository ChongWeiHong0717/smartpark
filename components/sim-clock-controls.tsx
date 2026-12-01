"use client";

import { useActionState, useEffect, useState } from "react";
import { clockAction } from "@/app/clock-actions";
import { formatKL } from "@/lib/time";

const SHIFTS = [
  { minutes: -15, label: "−15 min" },
  { minutes: 15, label: "+15 min" },
  { minutes: 60, label: "+1 h" },
  { minutes: 24 * 60, label: "+1 day" },
];

/** "+2 h 15 min" style description of the offset from real time. */
function describeOffset(seconds: number): string {
  if (Math.abs(seconds) < 60) return "real time";
  const sign = seconds < 0 ? "−" : "+";
  let minutes = Math.round(Math.abs(seconds) / 60);
  const days = Math.floor(minutes / 1440);
  minutes -= days * 1440;
  const hours = Math.floor(minutes / 60);
  minutes -= hours * 60;
  const parts = [days ? `${days} d` : "", hours ? `${hours} h` : "", minutes ? `${minutes} min` : ""].filter(Boolean);
  return `real ${sign}${parts.join(" ")}`;
}

/** The simulated time, ticking from the server's value. Remounted (via `key`) when the clock changes. */
function TickingTime({ nowMs }: { nowMs: number }) {
  const [shown, setShown] = useState(nowMs);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setShown(nowMs + (Date.now() - started)), 15_000);
    return () => clearInterval(id);
  }, [nowMs]);
  return <>{formatKL(new Date(shown))}</>;
}

export function SimClockControls({
  nowMs,
  offsetSeconds,
  defaultDate,
  defaultTime,
}: {
  nowMs: number;
  offsetSeconds: number;
  defaultDate: string;
  defaultTime: string;
}) {
  const [message, action, pending] = useActionState(clockAction, undefined);
  const button =
    "rounded-lg border border-warning/30 bg-surface px-2 py-1 text-xs font-medium text-warning transition hover:bg-warning-soft disabled:opacity-50";

  return (
    <div className="border-b border-warning/30 bg-warning-soft text-fg" role="region" aria-label="Simulated clock">
      <div className="mx-auto flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-1.5 text-sm">
        <p>
          <span className="font-semibold text-warning">Simulated time:</span> <TickingTime key={nowMs} nowMs={nowMs} />{" "}
          <span className="text-muted">({describeOffset(offsetSeconds)})</span>
        </p>
        <form action={action} className="flex flex-wrap gap-1">
          <input type="hidden" name="intent" value="shift" />
          {SHIFTS.map((s) => (
            <button key={s.minutes} type="submit" name="minutes" value={s.minutes} disabled={pending} className={button}>
              {s.label}
            </button>
          ))}
        </form>
        <form action={action} className="flex flex-wrap items-center gap-1">
          <input type="hidden" name="intent" value="set" />
          <label className="sr-only" htmlFor="sim-date">
            Date
          </label>
          <input
            id="sim-date"
            name="date"
            type="date"
            defaultValue={defaultDate}
            key={`d${defaultDate}`}
            className="rounded-lg border border-warning/30 bg-surface px-1.5 py-0.5 text-xs text-fg"
          />
          <label className="sr-only" htmlFor="sim-time">
            Time
          </label>
          <input
            id="sim-time"
            name="time"
            type="time"
            step={60}
            defaultValue={defaultTime}
            key={`t${defaultTime}`}
            className="rounded-lg border border-warning/30 bg-surface px-1.5 py-0.5 text-xs text-fg"
          />
          <button type="submit" disabled={pending} className={button}>
            Set
          </button>
        </form>
        <form action={action}>
          <input type="hidden" name="intent" value="reset" />
          <button type="submit" disabled={pending || offsetSeconds === 0} className={button}>
            Reset
          </button>
        </form>
        {message?.message ? (
          <p role="status" className={`text-xs ${message.ok ? "text-warning" : "text-danger"}`}>
            {message.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
