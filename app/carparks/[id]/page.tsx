import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { RoutePreview } from "@/components/map/route-preview";
import { Ban, CalendarClock, CalendarPlus, Car, CircleCheck, RefreshCw } from "lucide-react";
import { LinkButton } from "@/components/booking";
import { BackLink, Badge, Card, EmptyState, PageSkeleton, Plate, Stat } from "@/components/ui";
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
    { label: "Free now", value: live.counts.freeNow, tone: "success", icon: CircleCheck },
    { label: "Reserved", value: live.counts.reserved, tone: "warning", icon: CalendarClock },
    { label: "Occupied", value: live.counts.occupied, tone: "danger", icon: Car },
    { label: "Unavailable", value: live.counts.unavailable, tone: "neutral", icon: Ban },
  ] as const;

  return (
    <AppShell
      user={user}
      title={data.carpark.name}
      subtitle={
        <>
          {formatRM(data.carpark.hourlyRateSen)} per hour · <BackLink href="/carparks">All carparks</BackLink>
        </>
      }
      actions={
        user.role === "customer" && slots.length > 0 ? (
          <LinkButton href={`/customer/book?carpark=${data.carpark.id}`} icon={CalendarPlus}>
            Book a slot here
          </LinkButton>
        ) : null
      }
      wide
    >
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <Stat key={s.label} label={s.label} value={s.value} tone={s.tone} icon={s.icon} />
          ))}
        </div>
        <p className="flex items-center gap-2 text-xs text-subtle">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          Live as of {formatKLTime(live.asOf)} · {slots.length} slots, {live.counts.buffer} kept as buffer ·{" "}
          <Link href={`/carparks/${data.carpark.id}`} className="inline-flex items-center gap-1 font-medium text-accent-text hover:underline">
            <RefreshCw className="size-3" aria-hidden /> Refresh
          </Link>
        </p>
      </div>
      <Card>
        {slots.length === 0 ? (
          <EmptyState title="This carpark’s layout has not been set up yet" />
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
        <Card title="Taken slots" icon={Car}>
          {live.taken.length === 0 ? (
            <EmptyState title="Every slot is free right now" />
          ) : (
            <ul className="divide-y divide-line text-sm">
              {live.taken.map((s) => (
                <li key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="font-mono font-semibold text-fg">
                    {s.label}
                    {s.isBuffer ? <span className="font-normal text-subtle"> (buffer)</span> : null}
                  </span>
                  <span className="text-muted">
                    <Badge tone={s.status === "occupied" ? "danger" : "warning"} dot>
                      {SLOT_STATUS_LABEL[s.status]}
                    </Badge>
                    {s.detail?.kind === "booking" ? (
                      <>
                        {" "}
                        · <Plate>{s.detail.plateNumber}</Plate> · booking #{s.detail.reservationId},{" "}
                        {formatKL(s.detail.startAt)} – {formatKLTime(s.detail.endAt)}
                        {s.detail.overstaying ? " · overstaying" : ""}
                      </>
                    ) : s.detail?.kind === "report" ? (
                      <>
                        {" "}
                        · unknown car,{" "}
                        <Link href={`/security/reports/${s.detail.reportId}`} className="text-accent-text hover:underline">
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
