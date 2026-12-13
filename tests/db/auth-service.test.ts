import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Driver } from "@/server/db/types";
import { cookieJar, cookiesMock, headersMock } from "../support/next-headers-mock";
import { freshDb } from "../support/db";

vi.mock("next/headers", () => ({ cookies: cookiesMock, headers: headersMock }));

let driver: Driver;
const g = globalThis as typeof globalThis & { __nurseacademyDriver?: Promise<Driver> };

beforeAll(async () => {
  driver = await freshDb();
  g.__nurseacademyDriver = Promise.resolve(driver);
});
afterAll(async () => {
  g.__nurseacademyDriver = undefined;
  await driver.close();
});
beforeEach(() => cookieJar.clear());

const auth = () => import("@/server/auth/service");
const session = () => import("@/server/auth/demo-session");
const linkToken = (link: string) => decodeURIComponent(new URL(link, "http://x").searchParams.get("token")!);

describe("demo-mode sign-in and accounts", () => {
  it("signs in a demo account and sets a session cookie", async () => {
    const res = await (await auth()).signIn("student.demo@example.com", "DemoStudent#2026");
    expect(res.ok).toBe(true);
    const s = await (await session()).readDemoSession();
    expect(s?.email).toBe("student.demo@example.com");
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    const a = await (await auth()).signIn("student.demo@example.com", "wrong-password1");
    const b = await (await auth()).signIn("nobody@example.com", "wrong-password1");
    expect(a.ok || b.ok).toBe(false);
    expect(!a.ok && !b.ok && a.error === b.error).toBe(true);
    expect(cookieJar.size).toBe(0);
  });

  it("requires email verification before the first sign-in", async () => {
    const svc = await auth();
    const up = await svc.signUp("Yaw Darko", "yaw@example.com", "Nursing2026");
    expect(up.ok && up.needsVerification && up.demoLink).toBeTruthy();
    const early = await svc.signIn("yaw@example.com", "Nursing2026");
    expect(early.ok).toBe(false);
    expect(!early.ok && early.code).toBe("unverified");

    expect(await svc.confirmDemoEmail(linkToken((up as { demoLink: string }).demoLink))).toBe(true);
    cookieJar.clear();
    expect((await svc.signIn("yaw@example.com", "Nursing2026")).ok).toBe(true);

    const rows = await driver.transaction((sql) =>
      sql.query<{ role: string; full_name: string }>("select p.role, p.full_name from public.profiles p join auth.users u on u.id = p.id where u.email = 'yaw@example.com'"),
    );
    expect(rows[0]).toEqual({ role: "student", full_name: "Yaw Darko" });
  });

  it("refuses a second account with the same email", async () => {
    const res = await (await auth()).signUp("Copy", "student.demo@example.com", "Nursing2026");
    expect(res.ok).toBe(false);
    expect(!res.ok && res.code).toBe("exists");
  });

  it("does not accept a verification token as a session or a reset token", async () => {
    const { signToken, verifyToken } = await session();
    const verify = await signToken({ sub: "00000000-0000-0000-0000-000000000000" }, "verify", "1h");
    expect(await verifyToken(verify, "session")).toBeNull();
    expect(await verifyToken(verify, "reset")).toBeNull();
    expect(await verifyToken(`${verify}x`, "verify")).toBeNull();
  });

  it("lets a reset link be used once only", async () => {
    const svc = await auth();
    const req = await svc.requestPasswordReset("educator.demo@example.com");
    const token = linkToken((req as { demoLink: string }).demoLink);
    expect((await svc.resetPassword("NewPassword2026", token)).ok).toBe(true);
    expect((await svc.resetPassword("Another2026", token)).ok).toBe(false);
    cookieJar.clear();
    expect((await svc.signIn("educator.demo@example.com", "NewPassword2026")).ok).toBe(true);
  });

  it("does not reveal whether an email has an account when resetting", async () => {
    const res = await (await auth()).requestPasswordReset("nobody@example.com");
    expect(res).toEqual({ ok: true });
  });

  it("changes a password only with the current password", async () => {
    const svc = await auth();
    const { demoUserId } = await import("@/server/db/demo-accounts");
    const id = demoUserId("admin");
    expect((await svc.changePassword(id, "admin.demo@example.com", "wrong", "Changed2026")).ok).toBe(false);
    expect((await svc.changePassword(id, "admin.demo@example.com", "DemoAdmin#2026", "Changed2026")).ok).toBe(true);
    expect((await svc.signIn("admin.demo@example.com", "Changed2026")).ok).toBe(true);
  });

  it("refuses sign-in for a deactivated account", async () => {
    const svc = await auth();
    await svc.signUp("Kofi Inactive", "kofi@example.com", "Nursing2026");
    await driver.transaction((sql) =>
      sql.query("update auth.users set email_confirmed_at = now() where email = 'kofi@example.com'").then(() =>
        sql.query("update public.profiles set is_active = false where email = 'kofi@example.com'"),
      ),
    );
    const res = await svc.signIn("kofi@example.com", "Nursing2026");
    expect(res.ok).toBe(false);
  });

  it("rate-limits repeated attempts", async () => {
    const { allowAttempt } = await import("@/server/security/rate-limit");
    const results: boolean[] = [];
    for (let i = 0; i < 4; i += 1) results.push(await allowAttempt("test-action", "limit@example.com", 3));
    expect(results).toEqual([true, true, true, false]);
  });
});
