import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";

export default function AdminHomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminHome />
    </Suspense>
  );
}

async function AdminHome() {
  const user = await requirePageRole("admin");
  return (
    <AppShell user={user} title="Administration">
      <Card title="Users">
        <p className="text-slate-600">Create security accounts and enable or disable users.</p>
        <Link href="/admin/users" className="mt-3 inline-block font-medium text-blue-700 hover:underline">
          Manage users
        </Link>
      </Card>
      <Card title="Carparks">
        <p className="text-slate-600">Add carparks and design each one&apos;s layout, from the entry gate to the parking slots.</p>
        <Link href="/admin/carparks" className="mt-3 inline-block font-medium text-blue-700 hover:underline">
          Manage carparks
        </Link>
      </Card>
    </AppShell>
  );
}
