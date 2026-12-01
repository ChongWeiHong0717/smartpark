import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { LinkButton, StatusBadge } from "@/components/booking";
import { CalendarPlus, History, Ticket } from "lucide-react";
import { Card, EmptyState, PageSkeleton } from "@/components/ui";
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
      <Link href={`/customer/reservations/${r.id}`} className="-mx-3 flex items-center justify-between gap-3 rounded-xl px-3 py-3 transition hover:bg-surface-2">
        <div>
          <p className="font-medium text-fg">
            {r.carparkName} · Slot {r.slotLabel}
          </p>
          <p className="text-sm text-muted">
            {formatKL(r.startAt)} – {formatKLTime(r.endAt)} · {r.plateNumber}
          </p>
          {owing ? <p className="text-sm font-medium text-danger">{formatRM(r.outstandingSen)} to pay</p> : null}
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge status={r.status} />
          <span className="text-sm font-medium tabular-nums text-fg">{formatRM(r.feeSen + r.overstayFeeSen)}</span>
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
    <AppShell
      user={user}
      title="My bookings"
      subtitle="Your upcoming and past reservations."
      actions={
        <LinkButton href="/customer/book" icon={CalendarPlus}>
          Book a slot
        </LinkButton>
      }
    >
      <Card title="Current" icon={Ticket}>
        {current.length === 0 ? (
          <EmptyState icon={Ticket} title="No upcoming bookings" action={<LinkButton href="/customer/book" size="sm">Book a slot</LinkButton>}>
            Reserve a slot and it will show up here.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {current.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        )}
      </Card>
      {past.length > 0 ? (
        <Card title="Past" icon={History}>
          <ul className="divide-y divide-line">
            {past.map((r) => (
              <Row key={r.id} r={r} />
            ))}
          </ul>
        </Card>
      ) : null}
    </AppShell>
  );
}
