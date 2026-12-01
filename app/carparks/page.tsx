import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { listCarparks } from "@/services/carparks";

export const metadata: Metadata = { title: "Carparks · SmartPark" };

export default function CarparksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Carparks />
    </Suspense>
  );
}

async function Carparks() {
  const user = await requirePageRole("customer", "security", "admin");
  const carparks = await listCarparks(user);

  return (
    <AppShell user={user} title="Carparks">
      {carparks.length === 0 ? (
        <Card>
          <p className="text-slate-600">No carparks have been set up yet.</p>
        </Card>
      ) : (
        <>
          <p className="-mt-2 text-sm text-slate-600">Choose a carpark to see its live layout.</p>
          <ul className="flex flex-col gap-3">
            {carparks.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/carparks/${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-400"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{c.name}</p>
                    <p className="text-sm text-slate-600">{formatRM(c.hourlyRateSen)} per hour</p>
                  </div>
                  <p className="text-right text-sm text-slate-600">
                    <span className="block text-lg font-semibold text-green-700">{c.freeNowCount}</span>
                    free now, of {c.assignableCount} bookable
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </AppShell>
  );
}
