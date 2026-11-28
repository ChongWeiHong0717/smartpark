import { describe, expect, it } from "vitest";
import { isValidPlate, normalizePlate } from "@/lib/plates";
import { plateSchema } from "@/lib/validation/auth";

describe("normalizePlate", () => {
  it("uppercases and strips spaces and hyphens", () => {
    expect(normalizePlate("wxy 1234")).toBe("WXY1234");
    expect(normalizePlate(" vab-1234 a ")).toBe("VAB1234A");
    expect(normalizePlate("Putrajaya  1")).toBe("PUTRAJAYA1");
  });
});

describe("isValidPlate", () => {
  it.each(["WXY1234", "VAB1234A", "PUTRAJAYA1", "W1"])("accepts %s", (plate) => {
    expect(isValidPlate(plate)).toBe(true);
  });

  it.each([
    ["empty", ""],
    ["single character", "W"],
    ["letters only", "ABCDEF"],
    ["digits only", "123456"],
    ["too long", "ABCDEFGH123"],
    ["symbols", "WXY#1234"],
    ["lowercase (not normalized)", "wxy1234"],
  ])("rejects %s", (_label, plate) => {
    expect(isValidPlate(plate)).toBe(false);
  });
});

describe("plateSchema", () => {
  it("normalizes before validating", () => {
    expect(plateSchema.parse("wxy 1234")).toBe("WXY1234");
  });

  it("rejects invalid plates with a message", () => {
    const result = plateSchema.safeParse("!!");
    expect(result.success).toBe(false);
  });
});
