"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { endGrantSchema, manualGrantSchema, planEditSchema, priceToMinor } from "@/lib/validation/plans";
import { asCurrentUser, requireRole, requireUser } from "@/server/auth/current-user";
import { asSystem } from "@/server/db";
import { env, isDemoMode } from "@/server/env";
import { paymentProvider } from "@/server/payments/config";
import { PaymentError } from "@/server/payments/types";
import { rateLimit } from "@/server/security/rate-limit";
import {
  endDemoPlan,
  endPlanGivenByHand,
  grantPlanByHand,
  isFreeForEveryone,
  setFreeForEveryone,
  startDemoPlan,
  startPaidCheckout,
  updatePlan,
} from "@/server/services/billing";
import { formatDate } from "@/lib/format";

const TOO_MANY = { ok: false as const, error: "Too many requests in a short time. Please wait a moment." };
const planChoice = z.enum(["pro", "institution"]);

function refreshPlans() {
  revalidatePath("/", "layout");
}

/** Demo mode only: tries a paid plan with sample data. No payment is involved or recorded. */
export async function startDemoPlanAction(plan: unknown): Promise<ActionResult> {
  const user = await requireUser();
  if (!isDemoMode()) return { ok: false, error: "Demo plans are only available in demo mode." };
  const parsed = planChoice.safeParse(plan);
  if (!parsed.success) return { ok: false, error: "Choose Student Pro or Institution." };
  if (!(await rateLimit(`plans:${user.id}`, 20, 600))) return TOO_MANY;
  await asSystem((sql) => startDemoPlan(sql, user.id, parsed.data));
  refreshPlans();
  return { ok: true, message: "Demo plan started. Nothing was paid; this only works in demo mode." };
}

export async function endDemoPlanAction(): Promise<ActionResult> {
  const user = await requireUser();
  if (!isDemoMode()) return { ok: false, error: "Demo plans are only available in demo mode." };
  if (!(await rateLimit(`plans:${user.id}`, 20, 600))) return TOO_MANY;
  const ended = await asSystem((sql) => endDemoPlan(sql, user.id));
  refreshPlans();
  return { ok: true, message: ended ? "Demo plan ended. You're back on the free plan." : "You had no demo plan." };
}

/** Starts a real checkout with the configured payment provider and returns its page. */
export async function startCheckoutAction(plan: unknown): Promise<ActionResult<{ redirectUrl: string }>> {
  const user = await requireUser();
  const provider = paymentProvider();
  if (!provider) return { ok: false, error: "Payments are not set up on this site yet." };
  if (await asCurrentUser(isFreeForEveryone)) return { ok: false, error: "Everything on NurseAcademy is free right now, so there is nothing to buy." };
  const parsed = planChoice.safeParse(plan);
  if (!parsed.success) return { ok: false, error: "That plan can't be bought here." };
  if (!user.emailVerified) return { ok: false, error: "Please verify your email address before paying." };
  if (!(await rateLimit(`checkout:${user.id}`, 5, 600))) return TOO_MANY;
  try {
    const { redirectUrl } = await startPaidCheckout(asSystem, provider, {
      userId: user.id,
      email: user.email,
      plan: parsed.data,
      callbackUrl: `${env.siteUrl}/plans/return`,
    });
    return { ok: true, data: { redirectUrl } };
  } catch (err) {
    if (err instanceof PaymentError) return { ok: false, error: err.message };
    console.error("checkout failed", err);
    return { ok: false, error: "The payment page couldn't be opened. Nothing was charged. Please try again later." };
  }
}

export async function updatePlanAction(input: unknown): Promise<ActionResult> {
  const user = await requireRole("admin");
  if (!(await rateLimit(`admin:${user.id}`, 120, 600))) return TOO_MANY;
  const parsed = planEditSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  }
  const { plan, name, price, periodDays, entitlements } = parsed.data;
  try {
    await asCurrentUser((sql) => updatePlan(sql, plan, { name, priceMinor: priceToMinor(price), periodDays, entitlements }));
  } catch (err) {
    if (err instanceof PaymentError) return { ok: false, error: err.message };
    throw err;
  }
  revalidatePath("/admin/plans");
  revalidatePath("/plans");
  return { ok: true, message: plan === "free" ? "Plan saved. The free plan always costs nothing." : "Plan saved." };
}

/** Admins only: gives an account a plan by hand, after the person paid another way (for example by mobile money). */
export async function grantPlanAction(input: unknown): Promise<ActionResult> {
  const user = await requireRole("admin");
  if (!(await rateLimit(`admin:${user.id}`, 120, 600))) return TOO_MANY;
  const parsed = manualGrantSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  }
  try {
    const result = await asCurrentUser((sql) => grantPlanByHand(sql, parsed.data));
    revalidatePath("/admin/plans");
    refreshPlans();
    return { ok: true, message: `Plan given to ${result.email}. It runs until ${formatDate(result.endsAt)}.` };
  } catch (err) {
    if (err instanceof PaymentError) {
      return { ok: false, error: err.message, fieldErrors: err.code === "not_found" ? { email: err.message } : undefined };
    }
    throw err;
  }
}

/** Admins only: ends a plan that was given by hand. */
export async function endGrantedPlanAction(input: unknown): Promise<ActionResult> {
  const user = await requireRole("admin");
  if (!(await rateLimit(`admin:${user.id}`, 120, 600))) return TOO_MANY;
  const parsed = endGrantSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That plan could not be found." };
  try {
    const ended = await asCurrentUser((sql) => endPlanGivenByHand(sql, parsed.data.id, parsed.data.note));
    revalidatePath("/admin/plans");
    refreshPlans();
    return ended ? { ok: true, message: "Plan ended." } : { ok: false, error: "That plan has already ended or wasn't given by hand." };
  } catch (err) {
    if (err instanceof PaymentError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Admins only: makes everything free for every signed-in account, or turns that off. */
export async function setFreeForEveryoneAction(on: unknown): Promise<ActionResult> {
  const user = await requireRole("admin");
  if (typeof on !== "boolean") return { ok: false, error: "Choose on or off." };
  if (!(await rateLimit(`admin:${user.id}`, 120, 600))) return TOO_MANY;
  try {
    await asCurrentUser((sql) => setFreeForEveryone(sql, on));
  } catch (err) {
    if (err instanceof PaymentError) return { ok: false, error: err.message };
    throw err;
  }
  revalidatePath("/admin/plans");
  refreshPlans();
  return {
    ok: true,
    message: on
      ? "Everything is now free for every signed-in account, and nothing can be bought."
      : "Free for everyone is off. People's own plans apply again.",
  };
}
