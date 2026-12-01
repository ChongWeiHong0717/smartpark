import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { BalanceTile, LinkButton, StatusBadge } from "@/components/booking";
import { ArrowRight, Bell, CalendarClock, CalendarPlus, Car, Gavel, MapPinned, Ticket, Wallet, Zap } from "lucide-react";
import { Alert, Card, EmptyState, PageSkeleton, Stat, TextLink } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatKL, formatKLTime } from "@/lib/time";
import { getMyBalance } from "@/services/credits";
import { listMyReservations } from "@/services/reservations";
import { NotificationList } from "@/components/notifications";
import { listMyNotifications } from "@/services/notifications";
import { listMyPenalties } from "@/services/penalties";
import { listVehicles } from "@/services/vehicles";
import { PenaltyList } from "./penalty-list";

export default function CustomerHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CustomerHome />
    </Suspense>
  );
}

async function CustomerHome() {
  const user = await requirePageRole("customer");
  const [vehicles, balance, reservations, penalties] = await Promise.all([
    listVehicles(user),
    getMyBalance(user),
    listMyReservations(user),
    listMyPenalties(user),
  ]);
  const unpaidFines = penalties.filter((p) => !p.settledAt);
  const unread = (await listMyNotifications(user, 5)).filter((n) => !n.readAt);
  const upcoming = reservations
    .filter((r) => r.status === "booked" || r.status === "checked_in")
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  const owing = reservations.some((r) => r.outstandingSen > 0 && !r.outstandingSettledAt);

  const next = upcoming[0];

  return (
    <AppShell
      user={user}
      title={`Welcome, ${user.name.split(" ")[0]}`}
      subtitle="Here is what is happening with your parking."
      actions={
        <LinkButton href="/customer/book" icon={CalendarPlus}>
          Book a slot
        </LinkButton>
      }
    >
      {owing ? (
        <Alert>
          You have an unpaid overstay charge. <Link href="/customer/reservations">Pay it now</Link>.
        </Alert>
      ) : null}
      {unpaidFines.length > 0 ? (
        <Card title="Unpaid fine" icon={Gavel} description="Your account is blocked: you cannot check out or book until this is paid.">
          <PenaltyList penalties={unpaidFines} />
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <BalanceTile balanceSen={balance} />
        <div className="grid grid-cols-2 gap-4">
          <Stat label="Upcoming" value={upcoming.length} icon={Ticket} hint={upcoming.length === 1 ? "booking" : "bookings"} />
          <Stat
            label="Vehicles"
            value={vehicles.length}
            icon={Car}
            tone="info"
            hint={vehicles.length === 0 ? "add one to book" : "registered"}
          />
        </div>
      </div>

      {next ? (
        <Link
          href={`/customer/reservations/${next.id}`}
          className="group flex items-center gap-4 rounded-2xl border border-accent/25 bg-accent-soft/50 p-5 transition hover:border-accent/50"
        >
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-accent font-mono text-lg font-bold text-accent-fg shadow-sm">
            {next.slotLabel}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wider text-accent-text uppercase">Next booking</p>
            <p className="mt-0.5 truncate font-semibold text-fg">{next.carparkName}</p>
            <p className="text-sm text-muted">
              {formatKL(next.startAt)} – {formatKLTime(next.endAt)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <StatusBadge status={next.status} />
            <ArrowRight className="size-5 text-accent-text transition group-hover:translate-x-0.5" aria-hidden />
          </div>
        </Link>
      ) : null}

      {unread.length > 0 ? (
        <Card title="New for you" icon={Bell} action={<TextLink href="/notifications" className="text-sm">View all</TextLink>}>
          <NotificationList notifications={unread} />
        </Card>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Upcoming" icon={CalendarClock} action={<TextLink href="/customer/reservations" className="text-sm">All bookings</TextLink>}>
          {upcoming.length === 0 ? (
            <EmptyState icon={Ticket} title="No upcoming bookings" action={<LinkButton href="/customer/book" size="sm">Book a slot</LinkButton>} />
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.slice(0, 4).map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/customer/reservations/${r.id}`}
                    className="-mx-3 flex items-center justify-between gap-3 rounded-xl px-3 py-3 transition hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-fg">
                        {r.carparkName} · Slot {r.slotLabel}
                      </p>
                      <p className="text-sm text-muted">
                        {formatKL(r.startAt)} – {formatKLTime(r.endAt)}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Quick actions" icon={Zap}>
          <div className="grid gap-2">
            {[
              { href: "/customer/credits", label: "Top up credits", icon: Wallet },
              { href: "/customer/vehicles", label: vehicles.length === 0 ? "Add your first vehicle" : "Manage vehicles", icon: Car },
              { href: "/carparks", label: "See live carpark availability", icon: MapPinned },
              { href: "/customer/penalties", label: "Fines and parking rules", icon: Gavel },
            ].map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="group flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-sm font-medium text-fg transition hover:border-accent/40 hover:bg-surface-2"
              >
                <Icon className="size-4 text-subtle group-hover:text-accent-text" aria-hidden />
                <span className="flex-1">{label}</span>
                <ArrowRight className="size-4 text-subtle transition group-hover:translate-x-0.5 group-hover:text-accent-text" aria-hidden />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
