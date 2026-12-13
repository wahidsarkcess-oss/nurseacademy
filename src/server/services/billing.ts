import "server-only";
import crypto from "node:crypto";
import type { Sql } from "@/server/db";
import { normaliseEntitlements, type Entitlements, type PlanId, type PlanInfo } from "@/lib/plans";
import { PaymentError, type PaymentProvider } from "@/server/payments/types";

/**
 * Plans, demo plans and paid plans.
 *
 * Rules that keep paid access honest:
 * - Paid access starts only through public.activate_verified_payment, after
 *   the server itself has asked the payment provider about a reference it
 *   created, and the amount and currency match what it asked for.
 * - Demo plans exist only in demo mode (the actions check this) and are
 *   stored with status 'demo', never 'active'.
 */

type WithSql = <T>(fn: (sql: Sql) => Promise<T>) => Promise<T>;

type PlanRow = { plan: PlanId; name: string; price_minor: number; currency: string; period_days: number; entitlements: unknown };

export async function loadPlans(sql: Sql): Promise<PlanInfo[]> {
  const rows = await sql.query<PlanRow>(
    `select plan::text as plan, name, price_minor, currency, period_days, entitlements
     from public.plan_entitlements order by case plan when 'free' then 1 when 'pro' then 2 else 3 end`,
  );
  return rows.map((r) => ({
    plan: r.plan,
    name: r.name,
    priceMinor: r.price_minor,
    currency: r.currency,
    periodDays: r.period_days,
    entitlements: normaliseEntitlements(r.entitlements),
  }));
}

export type SubscriptionView = { id: string; plan: PlanId; status: string; provider: string; endsAt: string | null };
export type PaymentView = { id: string; plan: PlanId; amountMinor: number; currency: string; status: string; reference: string; createdAt: string };
export type BillingSummary = { currentPlan: PlanId; subscriptions: SubscriptionView[]; payments: PaymentView[] };

export async function billingSummary(sql: Sql, userId: string): Promise<BillingSummary> {
  const [plan] = await sql.query<{ plan: PlanId }>("select public.current_plan()::text as plan");
  const subscriptions = await sql.query<{ id: string; plan: PlanId; status: string; provider: string; ends_at: string | null }>(
    `select id, plan::text as plan, status::text as status, provider, current_period_end::text as ends_at
     from public.subscriptions
     where user_id = $1 and status in ('active', 'trialing', 'demo')
       and (current_period_end is null or current_period_end > now())
     order by current_period_end desc nulls first`,
    [userId],
  );
  const payments = await sql.query<{ id: string; plan: PlanId; amount_minor: number; currency: string; status: string; reference: string; created_at: string }>(
    `select id, plan::text as plan, amount_minor, currency, status::text as status, reference, created_at::text as created_at
     from public.payment_records where user_id = $1 order by created_at desc limit 10`,
    [userId],
  );
  return {
    currentPlan: plan?.plan ?? "free",
    subscriptions: subscriptions.map((s) => ({ id: s.id, plan: s.plan, status: s.status, provider: s.provider, endsAt: s.ends_at })),
    payments: payments.map((p) => ({ id: p.id, plan: p.plan, amountMinor: p.amount_minor, currency: p.currency, status: p.status, reference: p.reference, createdAt: p.created_at })),
  };
}

// --- Demo plans (demo mode only) -------------------------------------------------

/** Starts a demo plan for the account. Run with system rights; the caller checks demo mode. */
export async function startDemoPlan(sql: Sql, userId: string, plan: PlanId): Promise<string> {
  if (plan === "free") throw new PaymentError("invalid", "The free plan needs no demo.");
  await sql.query("update public.subscriptions set status = 'cancelled' where user_id = $1 and status = 'demo'", [userId]);
  const [row] = await sql.query<{ id: string }>(
    `insert into public.subscriptions (user_id, plan, status, provider, current_period_end)
     select $1, $2::public.subscription_plan, 'demo', 'demo', now() + make_interval(days => pe.period_days)
     from public.plan_entitlements pe where pe.plan = $2::public.subscription_plan
     returning id`,
    [userId, plan],
  );
  await sql.query(
    "insert into public.audit_logs (actor_id, action, entity_type, entity_id, details) values ($1, 'subscription.demo_started', 'subscription', $2, $3::text::jsonb)",
    [userId, row.id, JSON.stringify({ plan })],
  );
  return row.id;
}

export async function endDemoPlan(sql: Sql, userId: string): Promise<number> {
  const rows = await sql.query("update public.subscriptions set status = 'cancelled' where user_id = $1 and status = 'demo' returning id", [userId]);
  return rows.length;
}

// --- Paid plans ------------------------------------------------------------------

export function newPaymentReference(): string {
  return `na-${crypto.randomBytes(12).toString("hex")}`;
}

/**
 * Records a pending payment and asks the provider for a checkout page.
 * The amount comes from the plan's price in the database, never from the browser.
 */
export async function startPaidCheckout(
  withSql: WithSql,
  provider: PaymentProvider,
  input: { userId: string; email: string; plan: PlanId; callbackUrl: string },
): Promise<{ redirectUrl: string; reference: string }> {
  if (input.plan !== "pro") throw new PaymentError("invalid", "Only Student Pro can be bought here. Institution plans are arranged with the NurseAcademy team.");
  const reference = newPaymentReference();
  const record = await withSql(async (sql) => {
    const [plan] = await sql.query<{ price_minor: number; currency: string }>(
      "select price_minor, currency from public.plan_entitlements where plan = $1::public.subscription_plan",
      [input.plan],
    );
    if (!plan || plan.price_minor <= 0) throw new PaymentError("invalid", "This plan has no price set yet, so it can't be bought.");
    const [row] = await sql.query<{ id: string }>(
      `insert into public.payment_records (user_id, provider, reference, plan, amount_minor, currency, status)
       values ($1, $2, $3, $4::public.subscription_plan, $5, $6, 'pending') returning id`,
      [input.userId, provider.id, reference, input.plan, plan.price_minor, plan.currency],
    );
    return { id: row.id, amountMinor: plan.price_minor, currency: plan.currency };
  });
  try {
    const { redirectUrl } = await provider.startCheckout({
      reference,
      email: input.email,
      amountMinor: record.amountMinor,
      currency: record.currency,
      callbackUrl: input.callbackUrl,
      metadata: { plan: input.plan, payment_id: record.id },
    });
    return { redirectUrl, reference };
  } catch (err) {
    await withSql((sql) =>
      sql.query(
        `update public.payment_records set status = 'failed', updated_at = now(),
           provider_response = $2::text::jsonb where id = $1`,
        [record.id, JSON.stringify({ error: "checkout_not_started" })],
      ),
    );
    throw err;
  }
}

export type ConfirmOutcome =
  | { state: "active"; userId: string; plan: PlanId }
  | { state: "pending"; userId: string | null }
  | { state: "failed"; userId: string | null; reason: "declined" | "mismatch" | "earlier" };

type PaymentRecordRow = { id: string; user_id: string | null; plan: PlanId; amount_minor: number; currency: string; status: string; reference: string };

export async function findPayment(sql: Sql, providerId: string, reference: string): Promise<PaymentRecordRow | null> {
  const [row] = await sql.query<PaymentRecordRow>(
    `select id, user_id, plan::text as plan, amount_minor, currency, status::text as status, reference
     from public.payment_records where provider = $1 and reference = $2`,
    [providerId, reference],
  );
  return row ?? null;
}

/**
 * Asks the provider whether a payment we started went through, and activates
 * the plan when it did. Safe to call many times, from the return page and
 * from webhooks at once. Run with system rights.
 */
export async function confirmPayment(withSql: WithSql, provider: PaymentProvider, reference: string): Promise<ConfirmOutcome> {
  const record = await withSql((sql) => findPayment(sql, provider.id, reference));
  if (!record) throw new PaymentError("not_found", "No payment with that reference was started here.");
  if (record.status === "verified") {
    await withSql((sql) => sql.query("select public.activate_verified_payment($1)", [record.id]));
    return { state: "active", userId: record.user_id as string, plan: record.plan };
  }
  if (record.status !== "pending") return { state: "failed", userId: record.user_id, reason: "earlier" };

  const tx = await provider.verify(reference);
  const summary = JSON.stringify(tx.summary);
  if (tx.status === "pending") return { state: "pending", userId: record.user_id };
  if (tx.status === "failed") {
    await withSql((sql) =>
      sql.query(
        "update public.payment_records set status = 'failed', provider_response = $2::text::jsonb, updated_at = now() where id = $1 and status = 'pending'",
        [record.id, summary],
      ),
    );
    return { state: "failed", userId: record.user_id, reason: "declined" };
  }
  const matches = tx.reference === record.reference && tx.amountMinor === record.amount_minor && tx.currency === record.currency.toUpperCase();
  if (!matches) {
    await withSql(async (sql) => {
      await sql.query(
        "update public.payment_records set status = 'failed', provider_response = $2::text::jsonb, updated_at = now() where id = $1 and status = 'pending'",
        [record.id, JSON.stringify({ ...tx.summary, mismatch: true, amount_seen: tx.amountMinor, currency_seen: tx.currency })],
      );
      await sql.query(
        "insert into public.audit_logs (actor_id, action, entity_type, entity_id, details) values ($1, 'payment.mismatch', 'payment', $2, $3::text::jsonb)",
        [record.user_id, record.id, JSON.stringify({ reference, expected: record.amount_minor, seen: tx.amountMinor, currency: tx.currency })],
      );
    });
    return { state: "failed", userId: record.user_id, reason: "mismatch" };
  }
  await withSql(async (sql) => {
    await sql.query(
      `update public.payment_records set status = 'verified', verified_at = coalesce(verified_at, now()),
         provider_response = $2::text::jsonb, updated_at = now()
       where id = $1 and status in ('pending', 'verified')`,
      [record.id, summary],
    );
    await sql.query("select public.activate_verified_payment($1)", [record.id]);
  });
  return { state: "active", userId: record.user_id as string, plan: record.plan };
}

// --- Administration ----------------------------------------------------------------

/** Changes a plan's name, price and entitlements. Row Level Security allows administrators only. */
export async function updatePlan(
  sql: Sql,
  plan: PlanId,
  input: { name: string; priceMinor: number; periodDays: number; entitlements: Entitlements },
): Promise<void> {
  const price = plan === "free" ? 0 : input.priceMinor;
  const rows = await sql.query(
    `update public.plan_entitlements set name = $2, price_minor = $3, period_days = $4, entitlements = $5::text::jsonb
     where plan = $1::public.subscription_plan returning plan`,
    [plan, input.name, price, input.periodDays, JSON.stringify(input.entitlements)],
  );
  if (rows.length === 0) throw new PaymentError("not_found", "Only administrators can change plans.");
}

export type AdminPaymentRow = PaymentView & { email: string | null; provider: string };

export async function listPaymentsForAdmin(sql: Sql): Promise<AdminPaymentRow[]> {
  const rows = await sql.query<{ id: string; plan: PlanId; amount_minor: number; currency: string; status: string; reference: string; created_at: string; email: string | null; provider: string }>(
    `select p.id, p.plan::text as plan, p.amount_minor, p.currency, p.status::text as status, p.reference,
            p.created_at::text as created_at, pr.email, p.provider
     from public.payment_records p left join public.profiles pr on pr.id = p.user_id
     where public.is_admin() order by p.created_at desc limit 100`,
  );
  return rows.map((r) => ({ id: r.id, plan: r.plan, amountMinor: r.amount_minor, currency: r.currency, status: r.status, reference: r.reference, createdAt: r.created_at, email: r.email, provider: r.provider }));
}
