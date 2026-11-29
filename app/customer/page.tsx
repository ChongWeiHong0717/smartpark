import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { BalanceTile, LinkButton, StatusBadge } from "@/components/booking";
import { Alert, Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatKL, formatKLTime } from "@/lib/time";
import { getMyBalance } from "@/services/credits";
import { listMyReservations } from "@/services/reservations";
import { listVehicles } from "@/services/vehicles";

export default function CustomerHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomerHome />
    </Suspense>
  );
}

async function CustomerHome() {
  const user = await requirePageRole("customer");
  const [vehicles, balance, reservations] = await Promise.all([listVehicles(user), getMyBalance(user), listMyReservations(user)]);
  const upcoming = reservations
    .filter((r) => r.status === "booked" || r.status === "checked_in")
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  const owing = reservations.some((r) => r.outstandingSen > 0 && !r.outstandingSettledAt);

  return (
    <AppShell user={user} title={`Welcome, ${user.name}`}>
      {owing ? (
        <Alert>
          You have an unpaid overstay charge.{" "}
          <Link href="/customer/reservations" className="font-medium underline">
            Pay it now
          </Link>
          .
        </Alert>
      ) : null}
      <BalanceTile balanceSen={balance} />
      <div className="grid grid-cols-2 gap-3">
        <LinkButton href="/customer/book">Book a slot</LinkButton>
        <LinkButton href="/customer/credits" tone="secondary">
          Top up
        </LinkButton>
      </div>
      <Card title="Upcoming">
        {upcoming.length === 0 ? (
          <p className="text-slate-600">No upcoming bookings.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {upcoming.slice(0, 3).map((r) => (
              <li key={r.id}>
                <Link href={`/customer/reservations/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                  <div>
                    <p className="font-medium text-slate-900">
                      {r.carparkName} · Slot {r.slotLabel}
                    </p>
                    <p className="text-sm text-slate-600">
                      {formatKL(r.startAt)} – {formatKLTime(r.endAt)}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/customer/reservations" className="mt-3 inline-block font-medium text-blue-700 hover:underline">
          All bookings
        </Link>
      </Card>
      <Card title="Your vehicles">
        <p className="text-slate-600">
          {vehicles.length === 0
            ? "Add a vehicle plate before you make a booking."
            : `You have ${vehicles.length} vehicle${vehicles.length === 1 ? "" : "s"} registered.`}
        </p>
        <Link href="/customer/vehicles" className="mt-3 inline-block font-medium text-blue-700 hover:underline">
          Manage vehicles
        </Link>
      </Card>
    </AppShell>
  );
}
