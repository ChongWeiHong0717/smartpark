import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  createSession,
  hashToken,
  invalidateSession,
  invalidateUserSessions,
  SESSION_LIFETIME_MS,
  validateSessionToken,
} from "@/lib/auth/session";
import { createUser, resetDb } from "./support/db";

beforeEach(resetDb);

describe("sessions", () => {
  it("stores only the token hash", async () => {
    const user = await createUser("customer");
    const { token } = await createSession(user.id);

    const rows = await db.session.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(hashToken(token));
    expect(rows[0]!.id).not.toBe(token);
  });

  it("returns the user for a valid token, with no password hash", async () => {
    const user = await createUser("admin");
    const { token } = await createSession(user.id);

    const result = await validateSessionToken(token);
    expect(result?.user).toEqual({ id: user.id, name: user.name, email: user.email, role: "admin" });
    expect(result?.user).not.toHaveProperty("passwordHash");
  });

  it("stores expiry in UTC and reads it back unchanged", async () => {
    const user = await createUser("customer");
    const now = new Date("2026-03-01T23:30:00.000Z");
    const { expiresAt } = await createSession(user.id, now);
    expect(expiresAt.getTime()).toBe(now.getTime() + SESSION_LIFETIME_MS);

    const row = await db.session.findFirstOrThrow();
    expect(row.expiresAt.toISOString()).toBe(expiresAt.toISOString());
  });

  it("rejects and deletes an expired session", async () => {
    const user = await createUser("customer");
    const past = new Date(Date.now() - SESSION_LIFETIME_MS - 1000);
    const { token } = await createSession(user.id, past);

    expect(await validateSessionToken(token)).toBeNull();
    expect(await db.session.count()).toBe(0);
  });

  it("rejects the session of an inactive user", async () => {
    const user = await createUser("customer");
    const { token } = await createSession(user.id);
    await db.user.update({ where: { id: user.id }, data: { isActive: false } });

    expect(await validateSessionToken(token)).toBeNull();
    expect(await db.session.count()).toBe(0);
  });

  it("returns null for missing or garbage tokens", async () => {
    expect(await validateSessionToken(undefined)).toBeNull();
    expect(await validateSessionToken("")).toBeNull();
    expect(await validateSessionToken("garbage")).toBeNull();
    expect(await validateSessionToken("x".repeat(500))).toBeNull();
  });

  it("invalidates one session or all of a user's sessions", async () => {
    const user = await createUser("customer");
    const a = await createSession(user.id);
    const b = await createSession(user.id);
    const c = await createSession(user.id);

    await invalidateSession(hashToken(a.token));
    expect(await validateSessionToken(a.token)).toBeNull();
    expect(await validateSessionToken(b.token)).not.toBeNull();

    await invalidateUserSessions(user.id);
    expect(await validateSessionToken(b.token)).toBeNull();
    expect(await validateSessionToken(c.token)).toBeNull();
  });
});
