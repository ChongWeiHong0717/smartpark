import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { LinkButton, StatusBadge } from "@/components/booking";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { formatKL, formatKLTime } from "@/lib/time";
import { listMyReservations, type ReservationSummary } from "@/services/reservations";

export const metadata: Metadata = { title: "My bookings · SmartPark" };

export default function ReservationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reservations />
    </Suspense>
  );
}

function Row({ r }: { r: ReservationSummary }) {
  const owing = r.outstandingSen > 0 && !r.outstandingSettledAt;
  return (
    <li>
      <Link href={`/customer/reservations/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
        <div>
          <p className="font-medium text-slate-900">
            {r.carparkName} · Slot {r.slotLabel}
          </p>
          <p className="text-sm text-slate-600">
            {formatKL(r.startAt)} – {formatKLTime(r.endAt)} · {r.plateNumber}
          </p>
          {owing ? <p className="text-sm font-medium text-red-700">{formatRM(r.outstandingSen)} to pay</p> : null}
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge status={r.status} />
          <span className="text-sm tabular-nums text-slate-700">{formatRM(r.feeSen + r.overstayFeeSen)}</span>
        </div>
      </Link>
    </li>
  );
}

async function Reservations() {
  const user = await requirePageRole("customer");
  const all = await listMyReservations(user);
  const current = all.filter((r) => r.status === "booked" || r.status === "checked_in" || (r.outstandingSen > 0 && !r.outstandingSettledAt));
  const past = all.filter((r) => !current.includes(r));

  return (
    <AppShell user={user} title="My bookings">
      <LinkButton href="/customer/book">Book a slot</LinkButton>
      <Card title="Current">
        {current.length === 0 ? (
          <p className="text-slate-600">No upcoming bookings.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {current.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        )}
      </Card>
      {past.length > 0 ? (
        <Card title="Past">
          <ul className="divide-y divide-slate-100">
            {past.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        </Card>
      ) : null}
    </AppShell>
  );
}
