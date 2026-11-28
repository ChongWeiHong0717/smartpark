import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/app/(auth)/actions";
import type { SessionUser } from "@/lib/auth/session";
import type { Role } from "@/lib/roles";

const NAV: Record<Role, { href: string; label: string }[]> = {
  customer: [
    { href: "/customer", label: "Home" },
    { href: "/customer/vehicles", label: "Vehicles" },
  ],
  security: [{ href: "/security", label: "Home" }],
  admin: [
    { href: "/admin", label: "Home" },
    { href: "/admin/users", label: "Users" },
  ],
};

const ROLE_LABEL: Record<Role, string> = { customer: "Customer", security: "Security", admin: "Administrator" };

/** Page chrome for signed-in users. Receives an already-verified user; it does no auth itself. */
export function AppShell({ user, title, children }: { user: SessionUser; title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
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
        <nav className="mx-auto flex w-full max-w-3xl gap-4 px-4 pb-2 text-sm">
          {NAV[user.role].map((item) => (
            <Link key={item.href} href={item.href} className="py-1 text-slate-600 hover:text-blue-700">
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4">
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {children}
      </main>
    </div>
  );
}
