import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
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
    <AppShell user={user} title="Your vehicles">
      <Card title="Add a vehicle">
        <AddVehicleForm />
      </Card>
      <Card title="Registered plates">
        {vehicles.length === 0 ? (
          <p className="text-slate-600">No vehicles yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {vehicles.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-mono text-lg font-semibold tracking-wider text-slate-900">{v.plateNumber}</p>
                  <p className="text-xs text-slate-500">Added {formatKL(v.createdAt)}</p>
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
