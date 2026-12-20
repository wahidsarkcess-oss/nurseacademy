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

// --- Free for everyone ----------------------------------------------------------

/** True while every signed-in account gets Student Pro access and nothing can be bought. */
export async function isFreeForEveryone(sql: Sql): Promise<boolean> {
  const [row] = await sql.query<{ on: boolean }>("select public.free_for_everyone() as on");
  return row?.on === true;
}

/** Admins only (the database checks): switches free for everyone on or off. Audited. */
export async function setFreeForEveryone(sql: Sql, on: boolean): Promise<boolean> {
  try {
    const [row] = await sql.query<{ on: boolean }>("select public.admin_set_free_for_everyone($1) as on", [on]);
    return row.on;
  } catch (err) {
    if (err instanceof Error && /Only administrators/.test(err.message)) {
      throw new PaymentError("not_found", "Only administrators can change this setting.");
    }
    throw err;
  }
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

// --- Plans given by hand (admins only) ----------------------------------------
// For sites without a payment gateway: the student pays another way and an
// administrator gives the plan here. The database checks the administrator,
// and records each grant and ending in the audit log.

function grantError(err: unknown): PaymentError | null {
  const e = err as { code?: string; message?: string } | null;
  if (e?.code === "42501") return new PaymentError("forbidden", "Only administrators can give or end plans.");
  if (e?.code === "P0002") return new PaymentError("not_found", "No account was found with that email address.");
  if (e?.code === "22023") return new PaymentError("invalid", e.message ?? "That change is not allowed.");
  return null;
}

export type ManualGrantInput = { email: string; plan: Exclude<PlanId, "free">; days: number; note: string };

/** Gives an account a plan by hand. Returns the new plan's end date. */
export async function grantPlanByHand(sql: Sql, input: ManualGrantInput): Promise<{ subscriptionId: string; endsAt: string; email: string }> {
  try {
    const [person] = await sql.query<{ id: string; email: string }>(
      "select id, email from public.profiles where lower(email) = lower($1) and public.is_admin() limit 1",
      [input.email.trim()],
    );
    if (!person) {
      const [admin] = await sql.query<{ ok: boolean }>("select public.is_admin() as ok");
      if (!admin?.ok) throw new PaymentError("forbidden", "Only administrators can give or end plans.");
      throw new PaymentError("not_found", "No account was found with that email address.");
    }
    const [row] = await sql.query<{ id: string }>(
      "select public.admin_grant_plan($1, $2::public.subscription_plan, $3, $4) as id",
      [person.id, input.plan, input.days, input.note],
    );
    const [sub] = await sql.query<{ ends_at: string }>("select current_period_end::text as ends_at from public.subscriptions where id = $1", [row.id]);
    return { subscriptionId: row.id, endsAt: sub.ends_at, email: person.email };
  } catch (err) {
    throw grantError(err) ?? err;
  }
}

export type ManualGrantRow = { id: string; email: string | null; plan: PlanId; endsAt: string; grantedAt: string; note: string | null };

/** Plans given by hand that are still running, newest first. Empty for anyone but an administrator. */
export async function listManualGrants(sql: Sql): Promise<ManualGrantRow[]> {
  const rows = await sql.query<{ id: string; email: string | null; plan: PlanId; ends_at: string; created_at: string; note: string | null }>(
    `select s.id, pr.email, s.plan::text as plan, s.current_period_end::text as ends_at, s.created_at::text as created_at,
            (select a.details->>'note' from public.audit_logs a
             where a.entity_type = 'subscription' and a.entity_id = s.id::text and a.action = 'subscription.granted'
             order by a.created_at desc limit 1) as note
     from public.subscriptions s left join public.profiles pr on pr.id = s.user_id
     where public.is_admin() and s.provider = 'manual' and s.status = 'active' and s.current_period_end > now()
     order by s.created_at desc limit 200`,
  );
  return rows.map((r) => ({ id: r.id, email: r.email, plan: r.plan, endsAt: r.ends_at, grantedAt: r.created_at, note: r.note }));
}

/** Ends a plan that was given by hand. Returns false if it was not a running manual plan. */
export async function endPlanGivenByHand(sql: Sql, subscriptionId: string, note = ""): Promise<boolean> {
  try {
    const [row] = await sql.query<{ ended: boolean }>("select public.admin_end_manual_plan($1, $2) as ended", [subscriptionId, note]);
    return row?.ended ?? false;
  } catch (err) {
    throw grantError(err) ?? err;
  }
}
