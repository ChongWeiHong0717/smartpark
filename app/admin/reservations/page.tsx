import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/booking";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { RESERVATION_STATUSES, STATUS_LABEL } from "@/lib/booking/status";
import { formatRM } from "@/lib/money";
import { formatKL, formatKLTime } from "@/lib/time";
import { listReservations, parseReservationSearch } from "@/services/reservations";

export const metadata: Metadata = { title: "Reservations · SmartPark" };

export default function AdminReservationsPage({ searchParams }: PageProps<"/admin/reservations">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminReservations searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminReservations({ searchParams }: { searchParams: PageProps<"/admin/reservations">["searchParams"] }) {
  const user = await requirePageRole("admin");
  const params = await searchParams;
  const search = { status: params.status, plate: params.plate, date: params.date };
  const filters = parseReservationSearch(search);
  const rows = await listReservations(user, search);
  const searching = Boolean(filters.status || filters.plate || filters.date);
  const inputClass =
    "rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20";

  return (
    <AppShell user={user} title="Reservations" wide>
      <Card>
        <form method="get" action="/admin/reservations" role="search" className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="plate" className="text-sm font-medium text-slate-700">
              Plate
            </label>
            <input
              id="plate"
              name="plate"
              defaultValue={filters.plate}
              placeholder="e.g. WXY 1234 or part of it"
              autoCapitalize="characters"
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="date" className="text-sm font-medium text-slate-700">
              Start date
            </label>
            <input id="date" name="date" type="date" defaultValue={filters.date} className={inputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="status" className="text-sm font-medium text-slate-700">
              Status
            </label>
            <select id="status" name="status" defaultValue={filters.status} className={inputClass}>
              <option value="">All</option>
              {RESERVATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700">
            Search
          </button>
          {searching ? (
            <Link href="/admin/reservations" className="py-2.5 text-sm font-medium text-blue-700 hover:underline">
              Clear
            </Link>
          ) : null}
        </form>
        {filters.dateError ? <p className="mt-2 text-sm text-red-600">That date is not valid, so it was ignored.</p> : null}
      </Card>
      <Card>
        {searching ? (
          <p className="mb-3 text-sm text-slate-600">
            {rows.length === 200 ? "Showing the newest 200 matches" : `${rows.length} match${rows.length === 1 ? "" : "es"}`}
            {filters.plate ? ` for plates containing ${filters.plate}` : ""}
            {filters.date ? ` starting on ${filters.date}` : ""}
            {filters.status ? ` that are ${STATUS_LABEL[filters.status as keyof typeof STATUS_LABEL].toLowerCase()}` : ""}.
          </p>
        ) : null}
        {rows.length === 0 ? (
          <p className="text-slate-600">{searching ? "No reservations match." : "No reservations."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">Carpark / slot</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Plate</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3 text-right">Fee</th>
                  <th className="py-2 pr-3 text-right">Overstay</th>
                  <th className="py-2 text-right">Unpaid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 text-slate-500">{r.id}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      {formatKL(r.startAt)} – {formatKLTime(r.endAt)}
                    </td>
                    <td className="py-2 pr-3">
                      {r.carparkName} · {r.slotLabel}
                    </td>
                    <td className="py-2 pr-3">{r.customer.name}</td>
                    <td className="py-2 pr-3 font-mono">{r.plateNumber}</td>
                    <td className="py-2 pr-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatRM(r.feeSen)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.overstayFeeSen ? formatRM(r.overstayFeeSen) : "–"}</td>
                    <td className="py-2 text-right tabular-nums">
                      {r.outstandingSen && !r.outstandingSettledAt ? (
                        <span className="text-red-700">{formatRM(r.outstandingSen)}</span>
                      ) : (
                        "–"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppShell>
  );
}
