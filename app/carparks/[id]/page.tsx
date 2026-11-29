import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { RoutePreview } from "@/components/map/route-preview";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { getCarparkLayout } from "@/services/layouts";

export const metadata: Metadata = { title: "Carpark · SmartPark" };

export default function CarparkPage({ params }: PageProps<"/carparks/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CarparkContent params={params} />
    </Suspense>
  );
}

async function CarparkContent({ params }: { params: PageProps<"/carparks/[id]">["params"] }) {
  const user = await requirePageRole("customer", "security", "admin");
  const { id } = await params;
  const data = await getCarparkLayout(user, id);
  if (!data) notFound();

  const { slots } = data.layout;
  const stats = [
    ["Slots", slots.length],
    ["Bookable", slots.filter((s) => !s.isBuffer && !s.isUnavailable && data.routeDistances[s.key] !== null).length],
    ["Buffer", slots.filter((s) => s.isBuffer).length],
    ["Unavailable", slots.filter((s) => s.isUnavailable).length],
  ] as const;

  return (
    <AppShell user={user} title={data.carpark.name}>
      <p className="-mt-4 text-sm text-slate-600">
        {formatRM(data.carpark.hourlyRateSen)} per hour ·{" "}
        <Link href="/carparks" className="text-blue-700 hover:underline">
          All carparks
        </Link>
      </p>
      {user.role === "customer" && data.layout.slots.length > 0 ? (
        <Link
          href={`/customer/book?carpark=${data.carpark.id}`}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-center font-medium text-white hover:bg-blue-700"
        >
          Book a slot here
        </Link>
      ) : null}
      <dl className="grid grid-cols-4 gap-2 text-center">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-2">
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="text-lg font-semibold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      <Card>
        {slots.length === 0 ? (
          <p className="text-slate-600">This carpark&apos;s layout has not been set up yet.</p>
        ) : (
          <RoutePreview layout={data.layout} routes={data.routes} title={`Layout of ${data.carpark.name}`} />
        )}
      </Card>
    </AppShell>
  );
}
