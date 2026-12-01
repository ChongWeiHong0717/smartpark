import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatKL } from "@/lib/time";
import type { NotificationRow } from "@/services/notifications";

/** A list of notifications; unread ones are highlighted. */
export function NotificationList({ notifications }: { notifications: NotificationRow[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {notifications.map((n) => (
        <li
          key={n.id}
          className={`relative flex flex-col gap-1 rounded-xl border px-4 py-3 ${
            n.readAt ? "border-line bg-surface" : "border-accent/25 bg-accent-soft/60"
          }`}
        >
          <div className="flex items-baseline justify-between gap-3">
            <p className="flex items-center gap-2 font-medium text-fg">
              {n.readAt ? null : (
                <>
                  <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden />
                  <span className="sr-only">Unread: </span>
                </>
              )}
              {n.title}
            </p>
            <span className="shrink-0 text-xs text-subtle">{formatKL(n.createdAt)}</span>
          </div>
          <p className="text-sm text-muted">{n.body}</p>
          {n.link ? (
            <Link href={n.link} className="inline-flex w-fit items-center gap-1 text-sm font-medium text-accent-text hover:underline">
              View <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
