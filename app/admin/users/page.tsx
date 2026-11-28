import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton } from "@/components/ui";
import { requirePageRole } from "@/lib/auth/dal";
import { ROLES } from "@/lib/roles";
import { formatKL } from "@/lib/time";
import { listUsers } from "@/services/users";
import { CreateSecurityUserForm, ToggleActiveButton } from "./user-forms";

export const metadata: Metadata = { title: "Users · SmartPark" };

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}

async function Users({ searchParams }: { searchParams: PageProps<"/admin/users">["searchParams"] }) {
  const admin = await requirePageRole("admin");
  const { role } = await searchParams;
  const roleFilter = typeof role === "string" ? role : undefined;
  const users = await listUsers(admin, roleFilter);

  const filters = [{ value: undefined, label: "All" }, ...ROLES.map((r) => ({ value: r, label: r }))];

  return (
    <AppShell user={admin} title="Users">
      <Card title="Create a security account">
        <CreateSecurityUserForm />
      </Card>
      <Card title="All accounts">
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          {filters.map((f) => {
            const active = f.value === roleFilter || (!f.value && !ROLES.some((r) => r === roleFilter));
            return (
              <Link
                key={f.label}
                href={f.value ? `/admin/users?role=${f.value}` : "/admin/users"}
                className={`rounded-full border px-3 py-1 capitalize ${active ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-300 text-slate-600"}`}
              >
                {f.label}
              </Link>
            );
          })}
        </div>
        <ul className="divide-y divide-slate-100">
          {users.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">
                  {u.name}
                  {u.id === admin.id ? <span className="ml-2 text-xs text-slate-500">(you)</span> : null}
                </p>
                <p className="truncate text-sm text-slate-600">{u.email}</p>
                <p className="text-xs text-slate-500">
                  <span className="capitalize">{u.role}</span> · joined {formatKL(u.createdAt)} ·{" "}
                  <span className={u.isActive ? "text-green-700" : "text-red-700"}>
                    {u.isActive ? "Active" : "Disabled"}
                  </span>
                </p>
              </div>
              {u.id === admin.id ? null : <ToggleActiveButton userId={u.id} isActive={u.isActive} />}
            </li>
          ))}
        </ul>
      </Card>
    </AppShell>
  );
}
