import { describe, expect, it } from "vitest";
import { changePasswordSchema, profileSchema, resetPasswordSchema, signInSchema, signUpSchema } from "@/lib/validation/auth";

const goodSignUp = { fullName: "Abena Asante", email: "  Abena@Example.com ", password: "Nursing2026", confirmPassword: "Nursing2026", acceptNotice: true };

describe("auth validation", () => {
  it("normalises email addresses", () => {
    const r = signUpSchema.parse(goodSignUp);
    expect(r.email).toBe("abena@example.com");
  });

  it("requires a letter, a number and at least 8 characters", () => {
    expect(signUpSchema.safeParse({ ...goodSignUp, password: "short1", confirmPassword: "short1" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...goodSignUp, password: "onlyletters", confirmPassword: "onlyletters" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...goodSignUp, password: "12345678", confirmPassword: "12345678" }).success).toBe(false);
  });

  it("rejects mismatched confirmation and an unticked study notice", () => {
    const mismatch = signUpSchema.safeParse({ ...goodSignUp, confirmPassword: "Different1" });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0].path).toEqual(["confirmPassword"]);
    expect(signUpSchema.safeParse({ ...goodSignUp, acceptNotice: false }).success).toBe(false);
  });

  it("rejects invalid email on sign-in", () => {
    expect(signInSchema.safeParse({ email: "not-an-email", password: "x" }).success).toBe(false);
  });

  it("checks reset and change password rules", () => {
    expect(resetPasswordSchema.safeParse({ password: "Nursing2026", confirmPassword: "Nursing2026" }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ currentPassword: "Nursing2026", password: "Nursing2026", confirmPassword: "Nursing2026" }).success).toBe(false);
  });

  it("validates profile goals and ids", () => {
    const base = { fullName: "Abena", institutionName: "", bio: "", programmeId: "", academicLevelId: "", dailyGoalMinutes: "30" };
    expect(profileSchema.parse(base).dailyGoalMinutes).toBe(30);
    expect(profileSchema.safeParse({ ...base, dailyGoalMinutes: "2" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, programmeId: "not-a-uuid" }).success).toBe(false);
  });
});
