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
import { listReservations } from "@/services/reservations";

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
  const { status } = await searchParams;
  const current = typeof status === "string" && (RESERVATION_STATUSES as readonly string[]).includes(status) ? status : "";
  const rows = await listReservations(user, current);
  const filters = [["", "All"], ...RESERVATION_STATUSES.map((s) => [s, STATUS_LABEL[s]])] as const;

  return (
    <AppShell user={user} title="Reservations" wide>
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Filter by status">
        {filters.map(([value, label]) => (
          <Link
            key={value}
            href={value ? `/admin/reservations?status=${value}` : "/admin/reservations"}
            aria-current={current === value ? "page" : undefined}
            className="rounded-full border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-100 aria-[current=page]:border-blue-600 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-800"
          >
            {label}
          </Link>
        ))}
      </nav>
      <Card>
        {rows.length === 0 ? (
          <p className="text-slate-600">No reservations.</p>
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
