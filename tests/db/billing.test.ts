import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver, Sql } from "@/server/db/types";
import {
  billingSummary,
  confirmPayment,
  endDemoPlan,
  loadPlans,
  startDemoPlan,
  startPaidCheckout,
  updatePlan,
} from "@/server/services/billing";
import { PaymentError, type PaymentProvider, type ProviderTransaction } from "@/server/payments/types";
import { ADMIN, as, createStudent, freshDb, STUDENT } from "../support/db";

let driver: Driver;
const system = <T,>(fn: (sql: Sql) => Promise<T>) => driver.transaction(fn);

/** A stand-in payment provider: the test decides what "the provider" reports. */
function fakeProvider(report: (reference: string) => Partial<ProviderTransaction>) {
  const started: string[] = [];
  const provider: PaymentProvider = {
    id: "fake",
    label: "Fake",
    async startCheckout(req) {
      started.push(req.reference);
      return { redirectUrl: `https://pay.example.com/${req.reference}` };
    },
    async verify(reference) {
      return { reference, status: "success", amountMinor: 4900, currency: "GHS", paidAt: null, summary: {}, ...report(reference) };
    },
  };
  return { provider, started };
}

async function planOf(userId: string) {
  return as(driver, userId, async (sql) => (await sql.query<{ p: string }>("select public.current_plan()::text as p"))[0].p);
}

beforeAll(async () => {
  driver = await freshDb();
  await as(driver, ADMIN, async (sql) => {
    const plans = await loadPlans(sql);
    const pro = plans.find((p) => p.plan === "pro")!;
    await updatePlan(sql, "pro", { name: pro.name, priceMinor: 4900, periodDays: 30, entitlements: pro.entitlements });
  });
});
afterAll(async () => {
  await driver.close();
});

describe("plans", () => {
  it("only administrators change prices, and the free plan stays free", async () => {
    const plans = await as(driver, STUDENT, loadPlans);
    const free = plans.find((p) => p.plan === "free")!;
    await expect(as(driver, STUDENT, (sql) => updatePlan(sql, "pro", { name: "Hacked", priceMinor: 1, periodDays: 30, entitlements: free.entitlements }))).rejects.toThrow();
    await as(driver, ADMIN, (sql) => updatePlan(sql, "free", { name: "Free", priceMinor: 999, periodDays: 30, entitlements: free.entitlements }));
    expect((await as(driver, STUDENT, loadPlans)).find((p) => p.plan === "free")!.priceMinor).toBe(0);
    expect((await as(driver, STUDENT, loadPlans)).find((p) => p.plan === "pro")!.priceMinor).toBe(4900);
  });

  it("people can't write subscriptions or payments themselves", async () => {
    await expect(
      as(driver, STUDENT, (sql) => sql.query("insert into public.subscriptions (user_id, plan, status) values ($1, 'pro', 'active')", [STUDENT])),
    ).rejects.toThrow();
    await expect(
      as(driver, STUDENT, (sql) => sql.query("insert into public.payment_records (user_id, provider, reference, plan, amount_minor, status, verified_at) values ($1, 'x', 'x1', 'pro', 1, 'verified', now())", [STUDENT])),
    ).rejects.toThrow();
    await expect(as(driver, STUDENT, (sql) => sql.query("select public.activate_verified_payment(gen_random_uuid())"))).rejects.toThrow();
  });
});

describe("demo plans", () => {
  it("start and end a labelled demo plan", async () => {
    const user = await createStudent(driver, "Demo Plan Student");
    expect(await planOf(user)).toBe("free");
    await system((sql) => startDemoPlan(sql, user, "pro"));
    expect(await planOf(user)).toBe("pro");
    const summary = await as(driver, user, (sql) => billingSummary(sql, user));
    expect(summary.subscriptions[0]).toMatchObject({ plan: "pro", status: "demo", provider: "demo" });
    expect(await system((sql) => endDemoPlan(sql, user))).toBe(1);
    expect(await planOf(user)).toBe("free");
  });
});

describe("paid plans", () => {
  it("activates only after the provider confirms the exact amount, once", async () => {
    const user = await createStudent(driver, "Paying Student");
    const { provider, started } = fakeProvider(() => ({}));
    const { redirectUrl, reference } = await startPaidCheckout(system, provider, { userId: user, email: "p@example.com", plan: "pro", callbackUrl: "https://site/plans/return" });
    expect(redirectUrl).toContain(reference);
    expect(started).toEqual([reference]);
    // Started is not paid.
    expect(await planOf(user)).toBe("free");

    const first = await confirmPayment(system, provider, reference);
    expect(first).toMatchObject({ state: "active", plan: "pro", userId: user });
    expect(await planOf(user)).toBe("pro");
    // A webhook and the return page both confirming does not add a second period.
    await confirmPayment(system, provider, reference);
    const subs = await system((sql) => sql.query("select id from public.subscriptions where user_id = $1 and status = 'active'", [user]));
    expect(subs).toHaveLength(1);
    const audit = await system((sql) => sql.query("select id from public.audit_logs where action = 'subscription.activated' and actor_id = $1", [user]));
    expect(audit).toHaveLength(1);
  });

  it("refuses a payment whose amount or currency differs", async () => {
    const user = await createStudent(driver, "Underpaying Student");
    const { provider } = fakeProvider(() => ({ amountMinor: 100 }));
    const { reference } = await startPaidCheckout(system, provider, { userId: user, email: "u@example.com", plan: "pro", callbackUrl: "https://site/plans/return" });
    expect(await confirmPayment(system, provider, reference)).toMatchObject({ state: "failed", reason: "mismatch" });
    expect(await planOf(user)).toBe("free");

    const other = fakeProvider(() => ({ currency: "NGN" })).provider;
    const second = await startPaidCheckout(system, other, { userId: user, email: "u@example.com", plan: "pro", callbackUrl: "https://site/plans/return" });
    expect(await confirmPayment(system, other, second.reference)).toMatchObject({ state: "failed", reason: "mismatch" });
    expect(await planOf(user)).toBe("free");
  });

  it("leaves declined and unfinished payments without access", async () => {
    const user = await createStudent(driver, "Declined Student");
    const pending = fakeProvider(() => ({ status: "pending" })).provider;
    const a = await startPaidCheckout(system, pending, { userId: user, email: "d@example.com", plan: "pro", callbackUrl: "https://site/plans/return" });
    expect(await confirmPayment(system, pending, a.reference)).toMatchObject({ state: "pending" });
    const declined = fakeProvider(() => ({ status: "failed" })).provider;
    const b = await startPaidCheckout(system, declined, { userId: user, email: "d@example.com", plan: "pro", callbackUrl: "https://site/plans/return" });
    expect(await confirmPayment(system, declined, b.reference)).toMatchObject({ state: "failed", reason: "declined" });
    expect(await planOf(user)).toBe("free");
    await expect(confirmPayment(system, declined, "na-unknown-reference")).rejects.toBeInstanceOf(PaymentError);
  });

  it("won't sell a plan with no price or the institution plan", async () => {
    const { provider } = fakeProvider(() => ({}));
    await expect(startPaidCheckout(system, provider, { userId: STUDENT, email: "s@example.com", plan: "institution", callbackUrl: "x" })).rejects.toBeInstanceOf(PaymentError);
    await as(driver, ADMIN, async (sql) => {
      const pro = (await loadPlans(sql)).find((p) => p.plan === "pro")!;
      await updatePlan(sql, "pro", { ...pro, priceMinor: 0 });
    });
    await expect(startPaidCheckout(system, provider, { userId: STUDENT, email: "s@example.com", plan: "pro", callbackUrl: "x" })).rejects.toThrow(/no price/);
  });

  it("people see only their own payments", async () => {
    const rows = await as(driver, STUDENT, (sql) => sql.query<{ user_id: string }>("select user_id from public.payment_records"));
    expect(rows.every((r) => r.user_id === STUDENT)).toBe(true);
  });
});
