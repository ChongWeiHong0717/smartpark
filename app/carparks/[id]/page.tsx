import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { RoutePreview } from "@/components/map/route-preview";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { SLOT_STATUS_LABEL } from "@/lib/booking/occupancy";
import { formatRM } from "@/lib/money";
import { formatKL, formatKLTime } from "@/lib/time";
import { getCarparkLayout } from "@/services/layouts";
import { getLiveOccupancy } from "@/services/occupancy";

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
  const [data, live] = await Promise.all([getCarparkLayout(user, id), getLiveOccupancy(user, id)]);
  if (!data || !live) notFound();

  const { slots } = data.layout;
  const stats = [
    ["Free now", live.counts.freeNow, "text-green-700"],
    ["Reserved", live.counts.reserved, "text-orange-700"],
    ["Occupied", live.counts.occupied, "text-red-700"],
    ["Unavailable", live.counts.unavailable, "text-slate-700"],
  ] as const;

  return (
    <AppShell user={user} title={data.carpark.name}>
      <p className="-mt-4 text-sm text-slate-600">
        {formatRM(data.carpark.hourlyRateSen)} per hour ·{" "}
        <Link href="/carparks" className="text-blue-700 hover:underline">
          All carparks
        </Link>
      </p>
      {user.role === "customer" && slots.length > 0 ? (
        <Link
          href={`/customer/book?carpark=${data.carpark.id}`}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-center font-medium text-white hover:bg-blue-700"
        >
          Book a slot here
        </Link>
      ) : null}
      <div className="flex flex-col gap-1">
        <dl className="grid grid-cols-4 gap-2 text-center">
          {stats.map(([label, value, color]) => (
            <div key={label} className="rounded-lg border border-slate-200 bg-white p-2">
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className={`text-lg font-semibold ${color}`}>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-slate-500">
          As of {formatKLTime(live.asOf)} · {slots.length} slots, {live.counts.buffer} kept as buffer ·{" "}
          <Link href={`/carparks/${data.carpark.id}`} className="text-blue-700 hover:underline">
            Refresh
          </Link>
        </p>
      </div>
      <Card>
        {slots.length === 0 ? (
          <p className="text-slate-600">This carpark&apos;s layout has not been set up yet.</p>
        ) : (
          <RoutePreview
            layout={data.layout}
            routes={data.routes}
            title={`Live layout of ${data.carpark.name}`}
            slotStatus={live.statusByKey}
          />
        )}
      </Card>
      {user.role !== "customer" ? (
        <Card title="Taken slots">
          {live.taken.length === 0 ? (
            <p className="text-slate-600">Every slot is free right now.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {live.taken.map((s) => (
                <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium text-slate-900">
                    {s.label}
                    {s.isBuffer ? <span className="font-normal text-slate-500"> (buffer)</span> : null}
                  </span>
                  <span className={s.status === "occupied" ? "text-red-700" : "text-orange-700"}>
                    {SLOT_STATUS_LABEL[s.status]}
                    {s.detail?.kind === "booking" ? (
                      <>
                        {" "}
                        · <span className="font-mono">{s.detail.plateNumber}</span> · booking #{s.detail.reservationId},{" "}
                        {formatKL(s.detail.startAt)} – {formatKLTime(s.detail.endAt)}
                        {s.detail.overstaying ? " · overstaying" : ""}
                      </>
                    ) : s.detail?.kind === "report" ? (
                      <>
                        {" "}
                        · unknown car,{" "}
                        <Link href={`/security/reports/${s.detail.reportId}`} className="text-blue-700 hover:underline">
                          report #{s.detail.reportId}
                        </Link>{" "}
                        (held until {formatKLTime(s.detail.until)})
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </AppShell>
  );
}
