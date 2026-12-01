import Link from "next/link";
import { formatKL } from "@/lib/time";
import type { NotificationRow } from "@/services/notifications";

/** A list of notifications; unread ones are highlighted. */
export function NotificationList({ notifications }: { notifications: NotificationRow[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {notifications.map((n) => (
        <li key={n.id} className={`flex flex-col gap-1 py-3 ${n.readAt ? "" : "-mx-2 rounded-lg bg-blue-50 px-2"}`}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium text-slate-900">
              {n.readAt ? null : <span className="sr-only">Unread: </span>}
              {n.title}
            </p>
            <span className="shrink-0 text-xs text-slate-500">{formatKL(n.createdAt)}</span>
          </div>
          <p className="text-sm text-slate-700">{n.body}</p>
          {n.link ? (
            <Link href={n.link} className="text-sm font-medium text-blue-700 hover:underline">
              View
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
