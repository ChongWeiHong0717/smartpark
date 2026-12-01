import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { assertRole, type Actor } from "@/lib/roles";

type Tx = Prisma.TransactionClient;

export type NotificationRow = { id: number; title: string; body: string; link: string | null; createdAt: Date; readAt: Date | null };

/** Only in-app paths, so a notification can never send someone to another site. */
function safeLink(link: string | undefined): string | null {
  return link && link.startsWith("/") && !link.startsWith("//") ? link.slice(0, 200) : null;
}

/**
 * Writes a notification inside the caller's transaction, so it exists only if the
 * event it describes is committed.
 */
export async function notify(tx: Tx, userId: number, n: { title: string; body: string; link?: string }): Promise<void> {
  await tx.notification.create({
    data: { userId, title: n.title.slice(0, 120), body: n.body.slice(0, 500), link: safeLink(n.link) },
  });
}

const ANY_ROLE = ["customer", "security", "admin"] as const;

/** The actor's own notifications, newest first. */
export async function listMyNotifications(actor: Actor, take = 50): Promise<NotificationRow[]> {
  assertRole(actor, ...ANY_ROLE);
  return db.notification.findMany({
    where: { userId: actor.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: { id: true, title: true, body: true, link: true, createdAt: true, readAt: true },
  });
}

export async function unreadCount(actor: Actor): Promise<number> {
  assertRole(actor, ...ANY_ROLE);
  return db.notification.count({ where: { userId: actor.id, readAt: null } });
}

/** Marks all of the actor's unread notifications as read. Returns how many changed. */
export async function markAllRead(actor: Actor): Promise<number> {
  assertRole(actor, ...ANY_ROLE);
  const { count } = await db.notification.updateMany({ where: { userId: actor.id, readAt: null }, data: { readAt: new Date() } });
  return count;
}
