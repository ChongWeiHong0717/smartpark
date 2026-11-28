import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { listCarparks } from "@/services/carparks";
import { CreateCarparkForm, DeleteCarparkButton } from "./carpark-forms";

export const metadata: Metadata = { title: "Carparks · SmartPark" };

export default function AdminCarparksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminCarparks />
    </Suspense>
  );
}

async function AdminCarparks() {
  const admin = await requirePageRole("admin");
  const carparks = await listCarparks(admin);

  return (
    <AppShell user={admin} title="Carparks">
      <Card title="Add a carpark">
        <CreateCarparkForm />
      </Card>
      <Card title="Your carparks">
        {carparks.length === 0 ? (
          <p className="text-slate-600">No carparks yet. Add one above, then design its layout.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {carparks.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{c.name}</p>
                  <p className="text-sm text-slate-600">
                    {formatRM(c.hourlyRateSen)} per hour · {c.slotCount} slots ({c.assignableCount} bookable
                    {c.bufferCount ? `, ${c.bufferCount} buffer` : ""}
                    {c.unavailableCount ? `, ${c.unavailableCount} unavailable` : ""})
                  </p>
                  {c.slotCount > 0 && c.unreachableCount > 0 ? (
                    <p className="text-sm text-amber-700">{c.unreachableCount} slots cannot be reached from the entry gate.</p>
                  ) : null}
                </div>
                <div className="flex items-start gap-2">
                  <Link
                    href={`/admin/carparks/${c.id}/layout`}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    Edit layout
                  </Link>
                  <DeleteCarparkButton carparkId={c.id} name={c.name} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppShell>
  );
}
