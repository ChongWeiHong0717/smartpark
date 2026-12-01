import { Suspense } from "react";
import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { countPendingCompensation } from "@/services/compensation";
import { runTimedRulesAction } from "./actions";

export default function AdminHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminHome />
    </Suspense>
  );
}

async function AdminHome() {
  const user = await requirePageRole("admin");
  const pendingCompensation = await countPendingCompensation(user);
  return (
    <AppShell user={user} title="Administration">
      <Card title="Users">
        <p className="text-slate-600">Create security accounts and enable or disable users.</p>
        <Link href="/admin/users" className="mt-3 inline-block font-medium text-blue-700 hover:underline">
          Manage users
        </Link>
      </Card>
      <Card title="Carparks">
        <p className="text-slate-600">Add carparks and design each one&apos;s layout, from the entry gate to the parking slots.</p>
        <Link href="/admin/carparks" className="mt-3 inline-block font-medium text-blue-700 hover:underline">
          Manage carparks
        </Link>
      </Card>
      <Card title="Bookings and credits">
        <p className="text-slate-600">See every reservation and every credit transaction, and set booking rules, fees and top-up limits.</p>
        <div className="mt-3 flex flex-wrap gap-4">
          <Link href="/admin/reservations" className="font-medium text-blue-700 hover:underline">
            Reservations
          </Link>
          <Link href="/admin/transactions" className="font-medium text-blue-700 hover:underline">
            Transactions
          </Link>
          <Link href="/admin/settings" className="font-medium text-blue-700 hover:underline">
            Settings
          </Link>
        </div>
      </Card>
      <Card title="Reports and fines">
        <p className="text-slate-600">Review violation reports, and see customers blocked by unpaid fines or overstay charges.</p>
        {pendingCompensation > 0 ? (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {pendingCompensation} compensation payout{pendingCompensation === 1 ? " is" : "s are"} waiting for your approval.{" "}
            <Link href="/admin/compensation" className="font-medium underline">
              Review
            </Link>
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-4">
          <Link href="/admin/compensation" className="font-medium text-blue-700 hover:underline">
            Compensation
          </Link>
          <Link href="/security/reports" className="font-medium text-blue-700 hover:underline">
            Violation reports
          </Link>
          <Link href="/admin/blocked" className="font-medium text-blue-700 hover:underline">
            Blocked customers
          </Link>
        </div>
      </Card>
      <Card title="Timed rules">
        <p className="mb-3 text-slate-600">
          Marks no-shows after the grace period, flags cars still parked after their end time (recording the overstay fine) and
          expires unspent compensation credit. <code>npm run jobs</code> runs
          this every minute; the button runs it once now.
        </p>
        <ActionButton action={runTimedRulesAction} fields={{}} label="Run timed rules now" pendingLabel="Running…" tone="secondary" />
      </Card>
    </AppShell>
  );
}
