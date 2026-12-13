"use server";

import { redirect } from "next/navigation";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";
import * as auth from "@/server/auth/service";
import { allowAttempt } from "@/server/security/rate-limit";

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";

/** Only allow redirects to paths inside the app. */
function safeNext(next: unknown): string {
  const value = typeof next === "string" ? next : "";
  return value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/dashboard";
}

export type AuthActionData = { demoLink?: string; email?: string; needsVerification?: boolean };

export async function signInAction(input: unknown, next?: string): Promise<ActionResult<AuthActionData>> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const { email, password } = parsed.data;
  if (!(await allowAttempt("sign-in", email))) return { ok: false, error: TOO_MANY };
  const result = await auth.signIn(email, password);
  if (!result.ok) {
    return { ok: false, error: result.error, fieldErrors: result.code === "unverified" ? { email: "unverified" } : undefined };
  }
  redirect(safeNext(next));
}

export async function signUpAction(input: unknown): Promise<ActionResult<AuthActionData>> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const { fullName, email, password } = parsed.data;
  if (!(await allowAttempt("sign-up", email, 5))) return { ok: false, error: TOO_MANY };
  const result = await auth.signUp(fullName, email, password);
  if (!result.ok) return { ok: false, error: result.error, fieldErrors: result.code === "exists" ? { email: result.error } : undefined };
  if (!result.needsVerification) redirect("/dashboard");
  return { ok: true, data: { email, demoLink: result.demoLink, needsVerification: true } };
}

export async function resendVerificationAction(input: unknown): Promise<ActionResult<AuthActionData>> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a valid email address." };
  if (!(await allowAttempt("resend", parsed.data.email, 3))) return { ok: false, error: TOO_MANY };
  const result = await auth.resendVerification(parsed.data.email);
  return result.ok
    ? { ok: true, message: "If that account still needs verifying, a new link is on its way.", data: { demoLink: result.demoLink } }
    : { ok: false, error: result.error };
}

export async function forgotPasswordAction(input: unknown): Promise<ActionResult<AuthActionData>> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a valid email address.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await allowAttempt("forgot", parsed.data.email, 3))) return { ok: false, error: TOO_MANY };
  const result = await auth.requestPasswordReset(parsed.data.email);
  // Same message whether or not the account exists, so emails cannot be discovered.
  return result.ok
    ? { ok: true, message: "If an account uses that email, a reset link is on its way.", data: { demoLink: result.demoLink } }
    : { ok: false, error: result.error };
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await allowAttempt("reset", undefined, 10))) return { ok: false, error: TOO_MANY };
  const result = await auth.resetPassword(parsed.data.password, parsed.data.token);
  if (!result.ok) return { ok: false, error: result.error };
  redirect("/dashboard?passwordUpdated=1");
}

export async function signOutAction(): Promise<void> {
  await auth.signOut();
  redirect("/login?signedOut=1");
}
