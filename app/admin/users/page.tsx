import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { UserPlus, Users as UsersIcon } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, PageSkeleton, Badge } from "@/components/ui";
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
    <AppShell user={admin} title="Users" subtitle="Create security accounts and enable or disable users.">
      <Card title="Create a security account" icon={UserPlus}>
        <CreateSecurityUserForm />
      </Card>
      <Card title="All accounts" icon={UsersIcon}>
        <div className="mb-4 flex w-fit flex-wrap gap-1 rounded-xl border border-line bg-surface-2/60 p-1 text-sm">
          {filters.map((f) => {
            const active = f.value === roleFilter || (!f.value && !ROLES.some((r) => r === roleFilter));
            return (
              <Link
                key={f.label}
                href={f.value ? `/admin/users?role=${f.value}` : "/admin/users"}
                className={`rounded-lg px-3 py-1.5 font-medium capitalize transition ${active ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"}`}
              >
                {f.label}
              </Link>
            );
          })}
        </div>
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-3 py-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-semibold text-muted uppercase">
                {u.name.trim().slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-fg">
                  {u.name}
                  {u.id === admin.id ? <span className="ml-2 text-xs text-subtle">(you)</span> : null}
                </p>
                <p className="truncate text-sm text-muted">{u.email}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-subtle">
                  <Badge tone={u.role === "admin" ? "accent" : u.role === "security" ? "info" : "neutral"}>
                    <span className="capitalize">{u.role}</span>
                  </Badge>
                  <Badge tone={u.isActive ? "success" : "danger"} dot>
                    {u.isActive ? "Active" : "Disabled"}
                  </Badge>
                  joined {formatKL(u.createdAt)}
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
