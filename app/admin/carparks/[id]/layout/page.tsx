import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { LayoutEditor } from "@/components/map/editor/layout-editor";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { getCarparkLayout } from "@/services/layouts";
import { CarparkDetailsForm } from "../../carpark-forms";

export const metadata: Metadata = { title: "Layout editor · SmartPark" };

export default function LayoutEditorPage({ params }: PageProps<"/admin/carparks/[id]/layout">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LayoutEditorContent params={params} />
    </Suspense>
  );
}

async function LayoutEditorContent({ params }: { params: PageProps<"/admin/carparks/[id]/layout">["params"] }) {
  const admin = await requirePageRole("admin");
  const { id } = await params;
  const data = await getCarparkLayout(admin, id);
  if (!data) notFound();

  return (
    <AppShell user={admin} title={`Layout: ${data.carpark.name}`} wide>
      <p className="-mt-4 text-sm">
        <Link href="/admin/carparks" className="text-blue-700 hover:underline">
          ← All carparks
        </Link>
      </p>
      <Card>
        <CarparkDetailsForm carparkId={data.carpark.id} name={data.carpark.name} hourlyRateSen={data.carpark.hourlyRateSen} />
      </Card>
      <LayoutEditor initial={data} />
    </AppShell>
  );
}
