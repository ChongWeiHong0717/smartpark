import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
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
  const vehicles = await listVehicles(user);

  return (
    <AppShell user={user} title={`Welcome, ${user.name}`}>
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
      <Card title="Carparks">
        <p className="text-slate-600">See the carparks and their layouts. Booking is coming soon.</p>
        <Link href="/carparks" className="mt-3 inline-block font-medium text-blue-700 hover:underline">
          View carparks
        </Link>
      </Card>
    </AppShell>
  );
}
