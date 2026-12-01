import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import type { SessionUser } from "@/lib/auth/session";
import type { Role } from "@/lib/roles";
import { unreadCount } from "@/services/notifications";
import { SimClockBar } from "./sim-clock-bar";

const NAV: Record<Role, { href: string; label: string }[]> = {
  customer: [
    { href: "/customer", label: "Home" },
    { href: "/customer/book", label: "Book" },
    { href: "/customer/reservations", label: "Bookings" },
    { href: "/customer/credits", label: "Credits" },
    { href: "/customer/vehicles", label: "Vehicles" },
    { href: "/customer/penalties", label: "Fines" },
    { href: "/carparks", label: "Carparks" },
  ],
  security: [
    { href: "/security", label: "Home" },
    { href: "/security/reports", label: "Reports" },
    { href: "/carparks", label: "Carparks" },
  ],
  admin: [
    { href: "/admin", label: "Home" },
    { href: "/admin/users", label: "Users" },
    { href: "/admin/carparks", label: "Carparks" },
    { href: "/admin/reservations", label: "Reservations" },
    { href: "/admin/transactions", label: "Transactions" },
    { href: "/security/reports", label: "Reports" },
    { href: "/admin/compensation", label: "Compensation" },
    { href: "/admin/blocked", label: "Blocked" },
    { href: "/admin/settings", label: "Settings" },
  ],
};

function NotificationsLinkView({ count }: { count: number }) {
  return (
    <Link href="/notifications" className="flex items-center gap-1 py-1 text-slate-600 hover:text-blue-700">
      Notifications
      {count > 0 ? (
        <span className="rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white" aria-label={`${count} unread`}>
          {count}
        </span>
      ) : null}
    </Link>
  );
}

/** Notifications link with the unread count, loaded separately so the shell never waits on it. */
async function NotificationsLink({ user }: { user: SessionUser }) {
  return <NotificationsLinkView count={await unreadCount(user)} />;
}

const ROLE_LABEL: Record<Role, string> = { customer: "Customer", security: "Security", admin: "Administrator" };

/** Page chrome for signed-in users. Receives an already-verified user; it does no auth itself. */
export function AppShell({
  user,
  title,
  wide = false,
  children,
}: {
  user: SessionUser;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const width = wide ? "max-w-7xl" : "max-w-3xl";
  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50">
      <Suspense fallback={null}>
        <SimClockBar />
      </Suspense>
      <header className="border-b border-slate-200 bg-white">
        <div className={`mx-auto flex w-full ${width} flex-wrap items-center justify-between gap-3 px-4 py-3`}>
          <Link href="/" className="text-lg font-bold text-blue-700">
            SmartPark
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-600">
              {user.name} <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{ROLE_LABEL[user.role]}</span>
            </span>
            <form action={logoutAction}>
              <button type="submit" className="rounded-lg border border-slate-300 px-3 py-1.5 hover:bg-slate-100">
                Log out
              </button>
            </form>
          </div>
        </div>
        <nav className={`mx-auto flex w-full ${width} gap-4 overflow-x-auto px-4 pb-2 text-sm whitespace-nowrap`}>
          {NAV[user.role].map((item) => (
            <Link key={item.href} href={item.href} className="py-1 text-slate-600 hover:text-blue-700">
              {item.label}
            </Link>
          ))}
          <Suspense fallback={<NotificationsLinkView count={0} />}>
            <NotificationsLink user={user} />
          </Suspense>
        </nav>
      </header>
      <main className={`mx-auto flex w-full ${width} flex-col gap-6 p-4`}>
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {children}
      </main>
    </div>
  );
}
