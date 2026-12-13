import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/server/auth/password";

describe("password hashing", () => {
  it("verifies the right password and rejects the wrong one", async () => {
    const hash = await hashPassword("Nursing2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("Nursing2026", hash)).toBe(true);
    expect(await verifyPassword("nursing2026", hash)).toBe(false);
  });

  it("salts each hash", async () => {
    expect(await hashPassword("Same1234")).not.toBe(await hashPassword("Same1234"));
  });

  it("rejects missing or malformed hashes", async () => {
    expect(await verifyPassword("x", null)).toBe(false);
    expect(await verifyPassword("x", "plain")).toBe(false);
  });
});
