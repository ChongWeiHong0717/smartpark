import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { PenaltyNotice } from "@/components/violations";
import { requirePageRole } from "@/lib/auth/dal";
import { listMyPenalties } from "@/services/penalties";
import { getSettings } from "@/services/settings";
import { PenaltyList } from "../penalty-list";

export const metadata: Metadata = { title: "Fines · SmartPark" };

export default function PenaltiesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Penalties />
    </Suspense>
  );
}

async function Penalties() {
  const user = await requirePageRole("customer");
  const [penalties, settings] = await Promise.all([listMyPenalties(user), getSettings()]);
  return (
    <AppShell user={user} title="Fines">
      <PenaltyNotice
        wrongSlotPenaltySen={settings.wrongSlotPenaltySen}
        overstayPenaltySen={settings.overstayPenaltySen}
        overstayRatePercent={settings.overstayRatePercent}
      />
      <Card>
        {penalties.length === 0 ? <p className="text-slate-600">You have no fines.</p> : <PenaltyList penalties={penalties} />}
      </Card>
    </AppShell>
  );
}
