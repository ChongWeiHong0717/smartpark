import { Suspense } from "react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { BellOff } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { NotificationList } from "@/components/notifications";
import { Card, PageSkeleton, EmptyState } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { listMyNotifications } from "@/services/notifications";
import { markAllReadAction } from "./actions";

export const metadata: Metadata = { title: "Notifications · SmartPark" };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Notifications />
    </Suspense>
  );
}

async function Notifications() {
  const user = await requirePageRole("customer", "security", "admin");
  const notifications = await listMyNotifications(user);
  const unread = notifications.some((n) => !n.readAt);
  return (
    <AppShell
      user={user}
      title="Notifications"
      subtitle="Decisions on your reports, fines and compensation."
      actions={
        unread ? (
          <ActionButton action={markAllReadAction} fields={{}} label="Mark all as read" pendingLabel="Marking…" tone="secondary" />
        ) : null
      }
    >
      <Card>
        {notifications.length === 0 ? (
          <EmptyState icon={BellOff} title="No notifications yet">We will let you know when something needs your attention.</EmptyState>
        ) : (
          <NotificationList notifications={notifications} />
        )}
      </Card>
    </AppShell>
  );
}
