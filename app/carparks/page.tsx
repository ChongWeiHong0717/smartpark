import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, MapPinned } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton, EmptyState } from "@/components/ui";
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
    <AppShell user={user} title="Carparks" subtitle="Choose a carpark to see its live layout.">
      {carparks.length === 0 ? (
        <Card>
          <EmptyState title="No carparks have been set up yet" />
        </Card>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2">
            {carparks.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/carparks/${c.id}`}
                  className="group flex h-full flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-pop"
                >
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-text">
                      <MapPinned className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-fg">{c.name}</p>
                      <p className="text-sm text-muted">{formatRM(c.hourlyRateSen)} per hour</p>
                    </div>
                    <ArrowRight className="size-5 text-subtle transition group-hover:translate-x-0.5 group-hover:text-accent-text" aria-hidden />
                  </div>
                  <div>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-muted">
                        <span className="text-xl font-semibold text-success tabular-nums">{c.freeNowCount}</span> free now
                      </span>
                      <span className="text-subtle">of {c.assignableCount} bookable</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-success"
                        style={{ width: `${c.assignableCount ? Math.round((c.freeNowCount / c.assignableCount) * 100) : 0}%` }}
                      />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </AppShell>
  );
}
