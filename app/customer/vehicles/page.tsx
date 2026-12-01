import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Car, CirclePlus } from "lucide-react";
import { Card, EmptyState, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatKL } from "@/lib/time";
import { listVehicles } from "@/services/vehicles";
import { AddVehicleForm, RemoveVehicleButton } from "./vehicle-forms";

export const metadata: Metadata = { title: "Vehicles · SmartPark" };

export default function VehiclesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Vehicles />
    </Suspense>
  );
}

async function Vehicles() {
  const user = await requirePageRole("customer");
  const vehicles = await listVehicles(user);

  return (
    <AppShell user={user} title="Your vehicles" subtitle="Bookings are made for one of these plates.">
      <Card title="Add a vehicle" icon={CirclePlus}>
        <AddVehicleForm />
      </Card>
      <Card title="Registered plates" icon={Car}>
        {vehicles.length === 0 ? (
          <EmptyState icon={Car} title="No vehicles yet">Add your plate number above to start booking.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {vehicles.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="inline-block rounded-lg border-2 border-fg/80 bg-surface px-2.5 py-0.5 font-mono text-base font-bold tracking-widest text-fg">{v.plateNumber}</p>
                  <p className="mt-1 text-xs text-subtle">Added {formatKL(v.createdAt)}</p>
                </div>
                <RemoveVehicleButton vehicleId={v.id} plateNumber={v.plateNumber} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}
