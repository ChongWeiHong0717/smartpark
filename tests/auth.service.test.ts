import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { authenticate, EMAIL_TAKEN, INVALID_LOGIN, registerCustomer } from "@/services/auth";
import { createUser, resetDb } from "./support/db";

const input = { name: "Ali", email: "Ali@Example.com", password: "password123", confirmPassword: "password123" };

beforeEach(resetDb);

describe("registerCustomer", () => {
  it("creates a customer with a lowercased email and a hashed password", async () => {
    const result = await registerCustomer(input);
    expect(result).toMatchObject({ ok: true, data: { email: "ali@example.com", role: "customer" } });

    const row = await db.user.findUniqueOrThrow({ where: { email: "ali@example.com" } });
    expect(row.passwordHash).not.toBe("password123");
    expect(row.isActive).toBe(true);
  });

  it("ignores a smuggled role", async () => {
    const result = await registerCustomer({ ...input, role: "admin" });
    expect(result.ok && result.data.role).toBe("customer");
  });

  it("rejects a duplicate email regardless of case", async () => {
    await registerCustomer(input);
    const result = await registerCustomer({ ...input, email: "ALI@example.COM" });
    expect(result).toEqual({ ok: false, error: EMAIL_TAKEN, field: "email" });
    expect(await db.user.count()).toBe(1);
  });

  it("rejects invalid input without writing", async () => {
    const result = await registerCustomer({ ...input, password: "short", confirmPassword: "short" });
    expect(result.ok).toBe(false);
    expect(await db.user.count()).toBe(0);
  });
});

describe("authenticate", () => {
  it("succeeds with the right password and a differently cased email", async () => {
    const user = await createUser("security", { email: "guard@test.local" });
    const result = await authenticate("  GUARD@test.local", user.password);
    expect(result).toEqual({
      ok: true,
      data: { id: user.id, name: user.name, email: "guard@test.local", role: "security" },
    });
  });

  it("gives the same error for wrong password, unknown email and inactive user", async () => {
    const active = await createUser("customer", { email: "a@test.local" });
    const inactive = await createUser("customer", { email: "b@test.local", isActive: false });

    const results = await Promise.all([
      authenticate(active.email, "wrong-password"),
      authenticate("nobody@test.local", "password123"),
      authenticate(inactive.email, inactive.password),
      authenticate("", ""),
    ]);
    for (const result of results) expect(result).toEqual({ ok: false, error: INVALID_LOGIN });
  });
});
