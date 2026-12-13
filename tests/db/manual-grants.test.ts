import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver, Sql } from "@/server/db/types";
import { billingSummary, endPlanGivenByHand, grantPlanByHand, listManualGrants } from "@/server/services/billing";
import { PaymentError } from "@/server/payments/types";
import { ADMIN, as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
const system = <T,>(fn: (sql: Sql) => Promise<T>) => driver.transaction(fn);

async function planOf(userId: string) {
  return as(driver, userId, async (sql) => (await sql.query<{ p: string }>("select public.current_plan()::text as p"))[0].p);
}
async function emailOf(userId: string) {
  return system(async (sql) => (await sql.query<{ email: string }>("select email from public.profiles where id = $1", [userId]))[0].email);
}
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  driver = await freshDb();
});
afterAll(async () => {
  await driver.close();
});

describe("plans given by hand", () => {
  it("an administrator gives Student Pro, and it is recorded with the note", async () => {
    const id = await createStudent(driver, "Ama Grant");
    const email = await emailOf(id);
    expect(await planOf(id)).toBe("free");

    const before = Date.now();
    const result = await as(driver, ADMIN, (sql) => grantPlanByHand(sql, { email: email.toUpperCase(), plan: "pro", days: 30, note: "MoMo ref 12345, GHS 49" }));
    expect(result.email).toBe(email);
    const ends = new Date(result.endsAt).getTime();
    expect(ends).toBeGreaterThan(before + 29 * DAY);
    expect(ends).toBeLessThan(before + 31 * DAY);
    expect(await planOf(id)).toBe("pro");

    const summary = await as(driver, id, (sql) => billingSummary(sql, id));
    expect(summary.subscriptions[0]).toMatchObject({ plan: "pro", status: "active", provider: "manual" });
    // A plan given by hand is not a payment.
    expect(summary.payments).toHaveLength(0);

    const audit = await system((sql) =>
      sql.query<{ actor_id: string; details: { note: string; plan: string; days: number } }>(
        "select actor_id, details from public.audit_logs where action = 'subscription.granted' and entity_id = $1",
        [result.subscriptionId],
      ),
    );
    expect(audit).toHaveLength(1);
    expect(audit[0].actor_id).toBe(ADMIN);
    expect(audit[0].details).toMatchObject({ note: "MoMo ref 12345, GHS 49", plan: "pro", days: 30 });

    const grants = await as(driver, ADMIN, listManualGrants);
    expect(grants.find((g) => g.id === result.subscriptionId)).toMatchObject({ email, plan: "pro", note: "MoMo ref 12345, GHS 49" });
  });

  it("more time is added after the time they already have", async () => {
    const id = await createStudent(driver, "Kofi Extend");
    const email = await emailOf(id);
    const first = await as(driver, ADMIN, (sql) => grantPlanByHand(sql, { email, plan: "pro", days: 30, note: "first month" }));
    const second = await as(driver, ADMIN, (sql) => grantPlanByHand(sql, { email, plan: "pro", days: 30, note: "second month" }));
    const gap = new Date(second.endsAt).getTime() - new Date(first.endsAt).getTime();
    expect(Math.round(gap / DAY)).toBe(30);
  });

  it("students and educators can't give or end plans", async () => {
    const id = await createStudent(driver, "Esi Nogrant");
    const email = await emailOf(id);
    for (const who of [STUDENT, EDUCATOR, id]) {
      await expect(as(driver, who, (sql) => grantPlanByHand(sql, { email, plan: "pro", days: 30, note: "trying" }))).rejects.toMatchObject({ code: "forbidden" });
      // Calling the database function directly is refused too.
      await expect(
        as(driver, who, (sql) => sql.query("select public.admin_grant_plan($1, 'pro', 30, 'direct call')", [id])),
      ).rejects.toThrow(/administrators/);
      expect(await as(driver, who, listManualGrants)).toHaveLength(0);
    }
    expect(await planOf(id)).toBe("free");

    const granted = await as(driver, ADMIN, (sql) => grantPlanByHand(sql, { email, plan: "pro", days: 10, note: "paid cash" }));
    await expect(as(driver, STUDENT, (sql) => endPlanGivenByHand(sql, granted.subscriptionId))).rejects.toMatchObject({ code: "forbidden" });
    expect(await planOf(id)).toBe("pro");
  });

  it("checks the account, plan, days and note", async () => {
    const id = await createStudent(driver, "Yaw Checks");
    const email = await emailOf(id);
    const grant = (input: Partial<Parameters<typeof grantPlanByHand>[1]>) =>
      as(driver, ADMIN, (sql) => grantPlanByHand(sql, { email, plan: "pro", days: 30, note: "MoMo ref 1", ...input }));
    await expect(grant({ email: "nobody@example.com" })).rejects.toMatchObject({ code: "not_found" });
    await expect(grant({ days: 0 })).rejects.toMatchObject({ code: "invalid" });
    await expect(grant({ days: 400 })).rejects.toMatchObject({ code: "invalid" });
    await expect(grant({ note: "  " })).rejects.toMatchObject({ code: "invalid" });
    await expect(grant({ plan: "free" as "pro" })).rejects.toBeInstanceOf(PaymentError);
    expect(await planOf(id)).toBe("free");
  });

  it("ending a plan given by hand takes it away and is recorded; paid plans are untouched", async () => {
    const id = await createStudent(driver, "Abena End");
    const email = await emailOf(id);
    const granted = await as(driver, ADMIN, (sql) => grantPlanByHand(sql, { email, plan: "pro", days: 30, note: "MoMo ref 999" }));
    expect(await as(driver, ADMIN, (sql) => endPlanGivenByHand(sql, granted.subscriptionId, "refunded"))).toBe(true);
    expect(await planOf(id)).toBe("free");
    expect(await as(driver, ADMIN, (sql) => endPlanGivenByHand(sql, granted.subscriptionId))).toBe(false);
    expect((await as(driver, ADMIN, listManualGrants)).some((g) => g.id === granted.subscriptionId)).toBe(false);
    const audit = await system((sql) =>
      sql.query<{ details: { note: string } }>("select details from public.audit_logs where action = 'subscription.ended' and entity_id = $1", [granted.subscriptionId]),
    );
    expect(audit[0].details.note).toBe("refunded");

    // A plan paid through a provider can't be ended here.
    const paidId = await system(async (sql) => {
      const [row] = await sql.query<{ id: string }>(
        "insert into public.subscriptions (user_id, plan, status, provider, current_period_end) values ($1, 'pro', 'active', 'paystack', now() + interval '30 days') returning id",
        [id],
      );
      return row.id;
    });
    expect(await as(driver, ADMIN, (sql) => endPlanGivenByHand(sql, paidId))).toBe(false);
    expect(await planOf(id)).toBe("pro");
  });
});
