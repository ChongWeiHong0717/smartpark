import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import type { Role } from "@/lib/roles";

/** Login lifetime. A security constant, not a business setting. */
export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export type SessionUser = { id: number; name: string; email: string; role: Role };
export type ValidSession = { session: { id: string; expiresAt: Date }; user: SessionUser };

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a session and returns the raw token, which only the cookie ever holds. */
export async function createSession(
  userId: number,
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
  await db.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

export async function validateSessionToken(
  token: string | undefined | null,
  now = new Date(),
): Promise<ValidSession | null> {
  if (!token || token.length > 128) return null;
  const id = hashToken(token);
  const row = await db.session.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true } } },
  });
  if (!row) return null;
  if (row.expiresAt.getTime() <= now.getTime() || !row.user.isActive) {
    await db.session.deleteMany({ where: { id } });
    return null;
  }
  const { id: userId, name, email, role } = row.user;
  return { session: { id: row.id, expiresAt: row.expiresAt }, user: { id: userId, name, email, role } };
}

export async function invalidateSession(sessionId: string): Promise<void> {
  await db.session.deleteMany({ where: { id: sessionId } });
}

export async function invalidateUserSessions(userId: number): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}
