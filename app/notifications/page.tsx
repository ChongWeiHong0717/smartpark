import { Suspense } from "react";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { AppShell } from "@/components/app-shell";
import { NotificationList } from "@/components/notifications";
import { Card, PageSkeleton } from "@/components/ui";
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
    <AppShell user={user} title="Notifications">
      <Card>
        {notifications.length === 0 ? (
          <p className="text-slate-600">No notifications yet.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <NotificationList notifications={notifications} />
            {unread ? (
              <ActionButton action={markAllReadAction} fields={{}} label="Mark all as read" pendingLabel="Marking…" tone="secondary" />
            ) : null}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
