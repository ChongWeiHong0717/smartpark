import { Suspense } from "react";
import type { Metadata } from "next";
import { Building2, CirclePlus, PencilRuler } from "lucide-react";
import { LinkButton } from "@/components/booking";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton, EmptyState } from "@/components/ui";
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
    <AppShell user={admin} title="Carparks" subtitle="Add carparks and design their layouts.">
      <Card title="Add a carpark" icon={CirclePlus}>
        <CreateCarparkForm />
      </Card>
      <Card title="Your carparks" icon={Building2}>
        {carparks.length === 0 ? (
          <EmptyState title="No carparks yet">Add one above, then design its layout.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {carparks.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-fg">{c.name}</p>
                  <p className="text-sm text-muted">
                    {formatRM(c.hourlyRateSen)} per hour · {c.slotCount} slots ({c.assignableCount} bookable
                    {c.bufferCount ? `, ${c.bufferCount} buffer` : ""}
                    {c.unavailableCount ? `, ${c.unavailableCount} unavailable` : ""})
                  </p>
                  {c.slotCount > 0 && c.unreachableCount > 0 ? (
                    <p className="text-sm text-warning">{c.unreachableCount} slots cannot be reached from the entry gate.</p>
                  ) : null}
                </div>
                <div className="flex items-start gap-2">
                  <LinkButton href={`/admin/carparks/${c.id}/layout`} size="sm" icon={PencilRuler}>
                    Edit layout
                  </LinkButton>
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
