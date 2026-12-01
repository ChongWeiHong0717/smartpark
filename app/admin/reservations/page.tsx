import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ListChecks, Search } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/booking";
import { buttonClass, Card, EmptyState, PageSkeleton, Table, THead, TBody, Th, Td, inputClass, selectClass, Plate } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { RESERVATION_STATUSES, STATUS_LABEL } from "@/lib/booking/status";
import { formatRM } from "@/lib/money";
import { formatKL, formatKLTime } from "@/lib/time";
import { listReservations, parseReservationSearch } from "@/services/reservations";

export const metadata: Metadata = { title: "Reservations · SmartPark" };

export default function AdminReservationsPage({ searchParams }: PageProps<"/admin/reservations">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminReservations searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminReservations({ searchParams }: { searchParams: PageProps<"/admin/reservations">["searchParams"] }) {
  const user = await requirePageRole("admin");
  const params = await searchParams;
  const search = { status: params.status, plate: params.plate, date: params.date };
  const filters = parseReservationSearch(search);
  const rows = await listReservations(user, search);
  const searching = Boolean(filters.status || filters.plate || filters.date);

  return (
    <AppShell user={user} title="Reservations" subtitle="Search every booking by plate, date or status." wide>
      <Card>
        <form method="get" action="/admin/reservations" role="search" className="grid gap-3 sm:grid-cols-[1.5fr_1fr_1fr_auto] sm:items-end">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="plate" className="text-sm font-medium text-fg">
              Plate
            </label>
            <input
              id="plate"
              name="plate"
              defaultValue={filters.plate}
              placeholder="e.g. WXY 1234 or part of it"
              autoCapitalize="characters"
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="date" className="text-sm font-medium text-fg">
              Start date
            </label>
            <input id="date" name="date" type="date" defaultValue={filters.date} className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="status" className="text-sm font-medium text-fg">
              Status
            </label>
            <select id="status" name="status" defaultValue={filters.status} className={selectClass}>
              <option value="">All</option>
              {RESERVATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className={buttonClass()}>
              <Search className="size-4" aria-hidden /> Search
            </button>
            {searching ? (
              <Link href="/admin/reservations" className={buttonClass("ghost")}>
                Clear
              </Link>
            ) : null}
          </div>
        </form>
        {filters.dateError ? <p className="mt-2 text-sm text-danger">That date is not valid, so it was ignored.</p> : null}
      </Card>
      <Card>
        {searching ? (
          <p className="mb-3 text-sm text-muted">
            {rows.length === 200 ? "Showing the newest 200 matches" : `${rows.length} match${rows.length === 1 ? "" : "es"}`}
            {filters.plate ? ` for plates containing ${filters.plate}` : ""}
            {filters.date ? ` starting on ${filters.date}` : ""}
            {filters.status ? ` that are ${STATUS_LABEL[filters.status as keyof typeof STATUS_LABEL].toLowerCase()}` : ""}.
          </p>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState icon={ListChecks} title={searching ? "No reservations match" : "No reservations yet"} />
        ) : (
          <Table>
              <THead>
                <tr>
                  <Th>#</Th>
                  <Th>When</Th>
                  <Th>Carpark / slot</Th>
                  <Th>Customer</Th>
                  <Th>Plate</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Fee</Th>
                  <Th className="text-right">Overstay</Th>
                  <Th className="text-right">Unpaid</Th>
                </tr>
              </THead>
              <TBody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <Td className="text-subtle">{r.id}</Td>
                    <Td className="whitespace-nowrap">
                      {formatKL(r.startAt)} – {formatKLTime(r.endAt)}
                    </Td>
                    <Td>
                      {r.carparkName} · {r.slotLabel}
                    </Td>
                    <Td>{r.customer.name}</Td>
                    <Td><Plate>{r.plateNumber}</Plate></Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td className="text-right tabular-nums">{formatRM(r.feeSen)}</Td>
                    <Td className="text-right tabular-nums">{r.overstayFeeSen ? formatRM(r.overstayFeeSen) : "–"}</Td>
                    <Td className="text-right tabular-nums">
                      {r.outstandingSen && !r.outstandingSettledAt ? (
                        <span className="text-danger">{formatRM(r.outstandingSen)}</span>
                      ) : (
                        "–"
                      )}
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
        )}
      </Card>
    </AppShell>
  );
}
