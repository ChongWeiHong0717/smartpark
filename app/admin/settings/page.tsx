import { Suspense } from "react";
import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { getSettings } from "@/services/settings";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings · SmartPark" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  const user = await requirePageRole("admin");
  const settings = await getSettings();
  return (
    <AppShell user={user} title="Booking and fee settings" subtitle="Timings, fees, fines, top-up limits and expiry.">
      <Card title="Settings" icon={Settings}>
        <SettingsForm settings={settings} />
      </Card>
    </AppShell>
  );
}
