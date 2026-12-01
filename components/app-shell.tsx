import { Suspense, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/(auth)/actions";
import type { SessionUser } from "@/lib/auth/session";
import { unreadCount } from "@/services/notifications";
import { BellLink, MobileNav, NavLink } from "./nav-client";
import { NAV, ROLE_LABEL } from "./nav-config";
import { SimClockBar } from "./sim-clock-bar";
import { Logo } from "./logo";
import { PageHeader } from "./ui";

/** Notifications link with the unread count, loaded separately so the shell never waits on it. */
async function NotificationsNavLink({ user }: { user: SessionUser }) {
  return <NavLink href="/notifications" label="Notifications" icon="bell" badge={await unreadCount(user)} />;
}

async function NotificationsBell({ user }: { user: SessionUser }) {
  return <BellLink count={await unreadCount(user)} />;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase() || "?";
}

function UserCard({ user }: { user: SessionUser }) {
  return (
    <div className="flex items-center gap-3 rounded-xl p-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text">
        {initials(user.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{user.name}</p>
        <p className="text-xs text-subtle">{ROLE_LABEL[user.role]}</p>
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          aria-label="Log out"
          title="Log out"
          className="grid size-9 place-items-center rounded-lg text-subtle transition hover:bg-danger-soft hover:text-danger"
        >
          <LogOut className="size-[18px]" aria-hidden />
        </button>
      </form>
    </div>
  );
}

/** Page chrome for signed-in users. Receives an already-verified user; it does no auth itself. */
export function AppShell({
  user,
  title,
  subtitle,
  actions,
  wide = false,
  children,
}: {
  user: SessionUser;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  const width = wide ? "max-w-7xl" : "max-w-4xl";
  const notificationsLink = (
    <Suspense fallback={<NavLink href="/notifications" label="Notifications" icon="bell" />}>
      <NotificationsNavLink user={user} />
    </Suspense>
  );
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={null}>
        <SimClockBar />
      </Suspense>
      <div className="flex flex-1">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
          <div className="px-5 pt-5 pb-6">
            <Logo />
          </div>
          <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3">
            <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-subtle uppercase">{ROLE_LABEL[user.role]}</p>
            {NAV[user.role].map((item) => (
              <NavLink key={item.href} href={item.href} label={item.label} icon={item.icon} />
            ))}
            <div className="my-2 border-t border-line" />
            {notificationsLink}
          </nav>
          <div className="border-t border-line p-3">
            <UserCard user={user} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-line bg-surface/85 px-3 py-2 backdrop-blur-lg lg:hidden">
            <div className="flex items-center gap-1">
              <MobileNav role={user.role} logo={<Logo />} drawerFooter={<UserCard user={user} />} notifications={notificationsLink} />
              <Logo />
            </div>
            <Suspense fallback={<BellLink count={0} />}>
              <NotificationsBell user={user} />
            </Suspense>
          </header>
          <main className={`mx-auto flex w-full ${width} flex-col gap-6 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pt-10 lg:pb-12`}>
            <PageHeader title={title} subtitle={subtitle} actions={actions} />
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
