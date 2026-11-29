"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { formatRM } from "@/lib/money";
import { formatDuration } from "@/lib/time";
import { bookAction, quoteAction, type QuoteView } from "./actions";

type Option = { id: number; label: string };

const selectClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20";

function Select({
  label,
  name,
  value,
  onChange,
  options,
  error,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <select id={name} name={name} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

export function BookingForm({
  carparks,
  vehicles,
  today,
  maxDate,
  defaultCarparkId,
  stepMinutes,
  maxBookingHours,
}: {
  carparks: (Option & { rateLabel: string })[];
  vehicles: Option[];
  today: string;
  maxDate: string;
  defaultCarparkId: number;
  stepMinutes: number;
  maxBookingHours: number;
}) {
  const [state, action, pending] = useActionState(bookAction, undefined);
  const [carparkId, setCarparkId] = useState(String(defaultCarparkId));
  const [vehicleId, setVehicleId] = useState(String(vehicles[0]?.id ?? ""));
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState(String(60));
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [quoting, startQuote] = useTransition();

  const times = useMemo(() => {
    const list: string[] = [];
    for (let m = 0; m < 24 * 60; m += stepMinutes) {
      list.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    }
    return list;
  }, [stepMinutes]);

  const durations = useMemo(() => {
    const list: number[] = [];
    for (let m = stepMinutes; m <= maxBookingHours * 60; m += stepMinutes) list.push(m);
    return list;
  }, [stepMinutes, maxBookingHours]);

  useEffect(() => {
    if (!time || !vehicleId) return;
    const input = { carparkId, vehicleId, date, time, durationMinutes: duration };
    startQuote(async () => setQuote(await quoteAction(input)));
  }, [carparkId, vehicleId, date, time, duration]);

  const errors = state?.errors ?? {};
  const shownQuote = time ? quote : null;
  const blocked = !shownQuote || !shownQuote.ok || !shownQuote.enoughCredit || !shownQuote.slotAvailable;

  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.message ? <Alert>{state.message}</Alert> : null}
      <Select
        label="Carpark"
        name="carparkId"
        value={carparkId}
        onChange={setCarparkId}
        options={carparks.map((c) => ({ value: String(c.id), label: `${c.label} · ${c.rateLabel}` }))}
        error={errors.carparkId?.[0]}
      />
      <Select
        label="Vehicle"
        name="vehicleId"
        value={vehicleId}
        onChange={setVehicleId}
        options={vehicles.map((v) => ({ value: String(v.id), label: v.label }))}
        error={errors.vehicleId?.[0]}
      />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="date" className="text-sm font-medium text-slate-700">
            Date
          </label>
          <input
            id="date"
            name="date"
            type="date"
            min={today}
            max={maxDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className={selectClass}
          />
          {errors.date?.[0] ? <p className="text-sm text-red-600">{errors.date[0]}</p> : null}
        </div>
        <Select
          label="Start time"
          name="time"
          value={time}
          onChange={setTime}
          options={[{ value: "", label: "Choose…" }, ...times.map((t) => ({ value: t, label: t }))]}
          error={errors.time?.[0]}
        />
      </div>
      <Select
        label="How long"
        name="durationMinutes"
        value={duration}
        onChange={setDuration}
        options={durations.map((m) => ({ value: String(m), label: formatDuration(m) }))}
        error={errors.durationMinutes?.[0]}
      />
      <p className="text-xs text-slate-500">Times are Malaysia time. Every started hour is charged.</p>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm" aria-live="polite">
        {!time ? (
          <p className="text-slate-600">Choose a start time to see the price.</p>
        ) : quoting && !shownQuote ? (
          <p className="text-slate-600">Checking…</p>
        ) : shownQuote && !shownQuote.ok ? (
          <p className="text-red-700">{shownQuote.error}</p>
        ) : shownQuote ? (
          <div className="flex flex-col gap-1">
            <p className="flex justify-between">
              <span>Fee</span> <span className="font-semibold tabular-nums">{formatRM(shownQuote.feeSen)}</span>
            </p>
            <p className="flex justify-between text-slate-600">
              <span>Your credit</span> <span className="tabular-nums">{formatRM(shownQuote.balanceSen)}</span>
            </p>
            {shownQuote.enoughCredit ? (
              <p className="flex justify-between text-slate-600">
                <span>After booking</span>
                <span className="tabular-nums">{formatRM(shownQuote.balanceSen - shownQuote.feeSen)}</span>
              </p>
            ) : (
              <p className="text-red-700">
                Not enough credit.{" "}
                <Link href="/customer/credits" className="font-medium underline">
                  Top up
                </Link>
              </p>
            )}
            {!shownQuote.slotAvailable ? <p className="text-red-700">No slot is free at that time.</p> : null}
          </div>
        ) : null}
      </div>

      <Button type="submit" disabled={pending || quoting || blocked}>
        {pending ? "Booking…" : shownQuote?.ok ? `Book and pay ${formatRM(shownQuote.feeSen)} from credits` : "Book"}
      </Button>
    </form>
  );
}
