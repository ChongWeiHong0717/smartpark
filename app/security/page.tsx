import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";

export default function SecurityHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SecurityHome />
    </Suspense>
  );
}

async function SecurityHome() {
  const user = await requirePageRole("security");
  return (
    <AppShell user={user} title="Security dashboard">
      <Card title="Violation reports">
        <p className="text-slate-600">Reports to review will appear here.</p>
      </Card>
    </AppShell>
  );
}
