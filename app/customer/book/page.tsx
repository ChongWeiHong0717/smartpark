import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { CalendarPlus, Car, MapPinned } from "lucide-react";
import { LinkButton } from "@/components/booking";
import { Alert, Card, EmptyState, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { formatRM } from "@/lib/money";
import { klDateString } from "@/lib/time";
import { listCarparks } from "@/services/carparks";
import { hasOutstanding } from "@/services/reservations";
import { appNow } from "@/services/clock";
import { getSettings } from "@/services/settings";
import { listVehicles } from "@/services/vehicles";
import { PenaltyNotice } from "@/components/violations";
import { listMyPenalties } from "@/services/penalties";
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
  const [carparks, vehicles, settings, owing, penalties, params] = await Promise.all([
    listCarparks(user),
    listVehicles(user),
    getSettings(),
    hasOutstanding(user),
    listMyPenalties(user),
    searchParams,
  ]);
  const fined = penalties.some((p) => !p.settledAt);
  const bookable = carparks.filter((c) => c.assignableCount > 0);
  const requested = Number(params.carpark);
  const defaultCarparkId = bookable.find((c) => c.id === requested)?.id ?? bookable[0]?.id ?? 0;
  const now = await appNow();

  let body;
  if (fined) {
    body = (
      <Alert>
        You have an unpaid fine. <Link href="/customer/penalties">Pay it</Link> before making a new booking.
      </Alert>
    );
  } else if (owing) {
    body = (
      <Alert>
        You have an unpaid overstay charge. <Link href="/customer/reservations">Pay it</Link> before making a new booking.
      </Alert>
    );
  } else if (vehicles.length === 0) {
    body = (
      <EmptyState icon={Car} title="Add a vehicle first" action={<LinkButton href="/customer/vehicles" size="sm">Add a vehicle</LinkButton>}>
        Bookings are made for one of your registered plates.
      </EmptyState>
    );
  } else if (bookable.length === 0) {
    body = <EmptyState icon={MapPinned} title="No carpark is open for booking yet" />;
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
    <AppShell user={user} title="Book a slot" subtitle="Pick a time; we assign the free slot closest to the entrance.">
      <Card title="Your booking" icon={CalendarPlus}>
        {body}
      </Card>
      <PenaltyNotice
        wrongSlotPenaltySen={settings.wrongSlotPenaltySen}
        overstayPenaltySen={settings.overstayPenaltySen}
        overstayRatePercent={settings.overstayRatePercent}
      />
    </AppShell>
  );
}
