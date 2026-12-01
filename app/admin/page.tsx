import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Ban,
  Building2,
  Clock,
  HandCoins,
  ListChecks,
  Receipt,
  Settings,
  ShieldAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { Alert, Card, PageSkeleton, Stat } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { listCarparks } from "@/services/carparks";
import { countPendingCompensation } from "@/services/compensation";
import { listBlockedCustomers } from "@/services/penalties";
import { listOpenReports } from "@/services/violations";
import { runTimedRulesAction } from "./actions";

export default function AdminHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminHome />
    </Suspense>
  );
}

const AREAS: { href: string; title: string; text: string; icon: LucideIcon }[] = [
  { href: "/admin/users", title: "Users", text: "Create security accounts and enable or disable users.", icon: Users },
  { href: "/admin/carparks", title: "Carparks", text: "Add carparks and design each layout, from the entry gate to the slots.", icon: Building2 },
  { href: "/admin/reservations", title: "Reservations", text: "Search every booking by plate, date or status.", icon: ListChecks },
  { href: "/admin/transactions", title: "Transactions", text: "Every credit top-up, charge, refund and compensation.", icon: Receipt },
  { href: "/security/reports", title: "Violation reports", text: "Review reports of cars parked in someone else's slot.", icon: ShieldAlert },
  { href: "/admin/compensation", title: "Compensation", text: "Approve or decline credit for approved reports.", icon: HandCoins },
  { href: "/admin/blocked", title: "Blocked customers", text: "Customers blocked by unpaid fines or overstay charges.", icon: Ban },
  { href: "/admin/settings", title: "Settings", text: "Booking rules, fees, fines, top-up limits and expiry.", icon: Settings },
];

async function AdminHome() {
  const user = await requirePageRole("admin");
  const [pendingCompensation, openReports, blocked, carparks] = await Promise.all([
    countPendingCompensation(user),
    listOpenReports(user),
    listBlockedCustomers(user),
    listCarparks(user),
  ]);
  const freeNow = carparks.reduce((sum, c) => sum + c.freeNowCount, 0);

  return (
    <AppShell user={user} title="Administration" subtitle="An overview of SmartPark and shortcuts to every admin area." wide>
      {pendingCompensation > 0 ? (
        <Alert tone="warning">
          {pendingCompensation} compensation payout{pendingCompensation === 1 ? " is" : "s are"} waiting for your approval.{" "}
          <Link href="/admin/compensation">Review</Link>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Free slots now"
          value={freeNow}
          icon={Building2}
          tone="success"
          hint={`across ${carparks.length} carpark${carparks.length === 1 ? "" : "s"}`}
        />
        <Stat
          label="Open reports"
          value={openReports.length}
          icon={ShieldAlert}
          tone={openReports.length > 0 ? "warning" : "neutral"}
          hint="waiting for security"
        />
        <Stat
          label="Pending compensation"
          value={pendingCompensation}
          icon={HandCoins}
          tone={pendingCompensation > 0 ? "warning" : "neutral"}
          hint="need your approval"
        />
        <Stat
          label="Blocked customers"
          value={blocked.length}
          icon={Ban}
          tone={blocked.length > 0 ? "danger" : "neutral"}
          hint="unpaid fines or charges"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {AREAS.map(({ href, title, text, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-pop"
          >
            <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-text">
              <Icon className="size-5" aria-hidden />
            </span>
            <h2 className="mt-4 flex items-center gap-1 font-semibold text-fg">
              {title}
              <ArrowRight
                className="size-4 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100"
                aria-hidden
              />
            </h2>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </Link>
        ))}
      </div>

      <Card title="Timed rules" icon={Clock}>
        <p className="mb-4 text-sm text-muted">
          Marks no-shows after the grace period, flags cars still parked after their end time (recording the overstay fine) and
          expires unspent compensation credit. <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">npm run jobs</code>{" "}
          runs this every minute; the button runs it once now.
        </p>
        <div className="sm:w-64">
          <ActionButton action={runTimedRulesAction} fields={{}} label="Run timed rules now" pendingLabel="Running…" tone="secondary" />
        </div>
      </Card>
    </AppShell>
  );
}
