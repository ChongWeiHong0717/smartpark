import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Alert, Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { klDateString } from "@/lib/time";
import { listCarparks } from "@/services/carparks";
import { hasOutstanding } from "@/services/reservations";
import { appNow } from "@/services/clock";
import { getSettings } from "@/services/settings";
import { listVehicles } from "@/services/vehicles";
import { BookingForm } from "./booking-form";

export const metadata: Metadata = { title: "Book a slot · SmartPark" };

export default function BookPage({ searchParams }: PageProps<"/customer/book">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Book searchParams={searchParams} />
    </Suspense>
  );
}

async function Book({ searchParams }: { searchParams: PageProps<"/customer/book">["searchParams"] }) {
  const user = await requirePageRole("customer");
  const [carparks, vehicles, settings, owing, params] = await Promise.all([
    listCarparks(user),
    listVehicles(user),
    getSettings(),
    hasOutstanding(user),
    searchParams,
  ]);
  const bookable = carparks.filter((c) => c.assignableCount > 0);
  const requested = Number(params.carpark);
  const defaultCarparkId = bookable.find((c) => c.id === requested)?.id ?? bookable[0]?.id ?? 0;
  const now = await appNow();

  let body;
  if (owing) {
    body = (
      <Alert>
        You have an unpaid overstay charge.{" "}
        <Link href="/customer/reservations" className="font-medium underline">
          Pay it
        </Link>{" "}
        before making a new booking.
      </Alert>
    );
  } else if (vehicles.length === 0) {
    body = (
      <p className="text-slate-600">
        Add a vehicle first.{" "}
        <Link href="/customer/vehicles" className="font-medium text-blue-700 hover:underline">
          Manage vehicles
        </Link>
      </p>
    );
  } else if (bookable.length === 0) {
    body = <p className="text-slate-600">No carpark is open for booking yet.</p>;
  } else {
    body = (
      <BookingForm
        carparks={bookable.map((c) => ({ id: c.id, label: c.name, rateLabel: `${formatRM(c.hourlyRateSen)}/h` }))}
        vehicles={vehicles.map((v) => ({ id: v.id, label: v.plateNumber }))}
        today={klDateString(now)}
        maxDate={klDateString(new Date(now.getTime() + settings.maxAdvanceDays * 24 * 60 * 60 * 1000))}
        defaultCarparkId={defaultCarparkId}
        stepMinutes={settings.bookingStepMinutes}
        maxBookingHours={settings.maxBookingHours}
      />
    );
  }

  return (
    <AppShell user={user} title="Book a slot">
      <Card>{body}</Card>
    </AppShell>
  );
}
