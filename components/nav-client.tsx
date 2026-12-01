"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Ban,
  Bell,
  Building2,
  CalendarPlus,
  Car,
  Gavel,
  HandCoins,
  House,
  ListChecks,
  MapPinned,
  Menu,
  Receipt,
  Settings,
  ShieldAlert,
  Ticket,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/roles";
import { isActive, NAV, type NavIcon } from "./nav-config";

const ICONS: Record<NavIcon, LucideIcon> = {
  home: House,
  book: CalendarPlus,
  bookings: Ticket,
  credits: Wallet,
  vehicles: Car,
  fines: Gavel,
  carparks: MapPinned,
  reports: ShieldAlert,
  users: Users,
  buildings: Building2,
  reservations: ListChecks,
  transactions: Receipt,
  compensation: HandCoins,
  blocked: Ban,
  settings: Settings,
  bell: Bell,
};

function CountBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] leading-5 font-semibold text-white tabular-nums ${className}`}
      aria-label={`${count} unread`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Sidebar / drawer link, highlighted when it is the current page. */
export function NavLink({ href, label, icon, badge = 0 }: { href: string; label: string; icon: NavIcon; badge?: number }) {
  const active = isActive(usePathname(), href);
  const Icon = ICONS[icon];
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
        active ? "bg-accent-soft text-accent-text" : "text-muted hover:bg-surface-2 hover:text-fg"
      }`}
    >
      <Icon className={`size-[18px] shrink-0 ${active ? "" : "text-subtle group-hover:text-fg"}`} aria-hidden />
      <span className="flex-1 truncate">{label}</span>
      <CountBadge count={badge} />
    </Link>
  );
}

/** Bell icon with the unread count, for the phone top bar. */
export function BellLink({ count }: { count: number }) {
  const active = isActive(usePathname(), "/notifications");
  return (
    <Link
      href="/notifications"
      aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
      className={`relative grid size-10 place-items-center rounded-xl transition ${
        active ? "bg-accent-soft text-accent-text" : "text-muted hover:bg-surface-2 hover:text-fg"
      }`}
    >
      <Bell className="size-5" aria-hidden />
      <CountBadge count={count} className="absolute -top-0.5 -right-0.5 ring-2 ring-surface" />
    </Link>
  );
}

/**
 * Phone navigation: a menu button for the top bar, a bottom tab bar with the role's main pages,
 * and a slide-over drawer with everything (opened from either).
 */
export function MobileNav({ role, logo, drawerFooter, notifications }: { role: Role; logo: ReactNode; drawerFooter: ReactNode; notifications: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const tabs = NAV[role].filter((i) => i.tab);

  // Close the drawer when the page changes.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        className="grid size-10 place-items-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-fg"
      >
        <Menu className="size-5" aria-hidden />
      </button>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden"
      >
        <ul className="mx-auto flex max-w-md">
          {tabs.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = ICONS[item.icon];
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition ${
                    active ? "text-accent-text" : "text-subtle hover:text-fg"
                  }`}
                >
                  <span className={`grid h-7 w-12 place-items-center rounded-full transition ${active ? "bg-accent-soft" : ""}`}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex w-full flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-subtle hover:text-fg"
            >
              <span className="grid h-7 w-12 place-items-center">
                <Menu className="size-5" aria-hidden />
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>

      <div className={`fixed inset-0 z-50 lg:hidden ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
        <div
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity ${open ? "opacity-100" : "opacity-0"}`}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={`absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-line bg-surface shadow-pop transition-transform duration-200 ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between px-4 py-4">
            {logo}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="grid size-9 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3">
            {NAV[role].map((item) => (
              <NavLink key={item.href} href={item.href} label={item.label} icon={item.icon} />
            ))}
            {notifications}
          </div>
          <div className="border-t border-line p-3">{drawerFooter}</div>
        </div>
      </div>
    </>
  );
}
