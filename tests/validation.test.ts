import { describe, expect, it } from "vitest";
import { emailSchema, passwordSchema, registerSchema } from "@/lib/validation/auth";
import { formatKL } from "@/lib/time";

describe("emailSchema", () => {
  it("trims and lowercases", () => {
    expect(emailSchema.parse("  Ali@Example.COM ")).toBe("ali@example.com");
  });

  it("rejects invalid or overlong emails", () => {
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
    expect(emailSchema.safeParse(`${"a".repeat(190)}@x.com`).success).toBe(false);
    expect(emailSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("passwordSchema", () => {
  it("enforces 8 to 128 characters", () => {
    expect(passwordSchema.safeParse("1234567").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(128)).success).toBe(true);
    expect(passwordSchema.safeParse("a".repeat(129)).success).toBe(false);
  });
});

describe("registerSchema", () => {
  const base = { name: "Ali", email: "ali@example.com", password: "password123" };

  it("requires matching passwords", () => {
    const result = registerSchema.safeParse({ ...base, confirmPassword: "different1" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirmPassword"]);
  });

  it("strips unknown keys such as role", () => {
    const result = registerSchema.parse({ ...base, confirmPassword: "password123", role: "admin" });
    expect(result).not.toHaveProperty("role");
  });
});

describe("formatKL", () => {
  it("shows UTC instants in Malaysia time (UTC+8)", () => {
    expect(formatKL(new Date("2026-01-01T16:30:00Z"))).toMatch(/2 Jan 2026.*12:30/);
  });
});
