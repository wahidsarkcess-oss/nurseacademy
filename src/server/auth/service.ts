import "server-only";
import { asSystem } from "@/server/db";
import { env, isDemoMode } from "@/server/env";
import { clearDemoSession, setDemoSession, signToken, verifyToken } from "./demo-session";
import { hashPassword, verifyPassword } from "./password";
import { createSupabaseServerClient } from "./supabase";

/**
 * Sign-in, sign-up and password flows. Production uses Supabase Auth, which
 * sends real emails. Demo mode keeps accounts in the in-memory database and,
 * because it sends no email, returns the verification or reset link so the
 * page can show it, clearly labelled as demo.
 */

export type AuthOutcome =
  | { ok: true; demoLink?: string; needsVerification?: boolean }
  | { ok: false; error: string; code?: "unverified" | "invalid" | "exists" | "expired" };

const GENERIC_SIGN_IN_ERROR = "That email and password do not match an account.";

export async function signIn(email: string, password: string): Promise<AuthOutcome> {
  if (!isDemoMode()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return { ok: true };
    if (/confirm/i.test(error.message)) {
      return { ok: false, code: "unverified", error: "Please verify your email address first. We can send the link again." };
    }
    return { ok: false, code: "invalid", error: GENERIC_SIGN_IN_ERROR };
  }
  const rows = await asSystem((sql) =>
    sql.query<{ id: string; encrypted_password: string | null; verified: boolean; is_active: boolean | null }>(
      `select u.id, u.encrypted_password, u.email_confirmed_at is not null as verified, p.is_active
       from auth.users u left join public.profiles p on p.id = u.id where lower(u.email) = $1`,
      [email],
    ),
  );
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.encrypted_password))) {
    return { ok: false, code: "invalid", error: GENERIC_SIGN_IN_ERROR };
  }
  if (user.is_active === false) return { ok: false, code: "invalid", error: "This account has been deactivated. Contact your administrator." };
  if (!user.verified) {
    return { ok: false, code: "unverified", error: "Please verify your email address first. We can send the link again." };
  }
  await setDemoSession(user.id, email);
  return { ok: true };
}

export async function signUp(fullName: string, email: string, password: string): Promise<AuthOutcome> {
  if (!isDemoMode()) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${env.siteUrl}/auth/confirm?next=/dashboard` },
    });
    if (error) {
      if (/registered|exists/i.test(error.message)) return { ok: false, code: "exists", error: "An account with this email already exists. Try signing in." };
      return { ok: false, error: "We could not create your account. Please try again." };
    }
    return { ok: true, needsVerification: !data.session };
  }
  const existing = await asSystem((sql) => sql.query("select 1 from auth.users where lower(email) = $1", [email]));
  if (existing.length) return { ok: false, code: "exists", error: "An account with this email already exists. Try signing in." };
  const hash = await hashPassword(password);
  const rows = await asSystem((sql) =>
    sql.query<{ id: string }>(
      `insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3::text::jsonb) returning id`,
      [email, hash, JSON.stringify({ full_name: fullName })],
    ),
  );
  const token = await signToken({ sub: rows[0].id }, "verify", "1d");
  return { ok: true, needsVerification: true, demoLink: `/auth/demo-verify?token=${encodeURIComponent(token)}` };
}

export async function resendVerification(email: string): Promise<AuthOutcome> {
  if (!isDemoMode()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${env.siteUrl}/auth/confirm?next=/dashboard` } });
    return { ok: true };
  }
  const rows = await asSystem((sql) =>
    sql.query<{ id: string }>("select id from auth.users where lower(email) = $1 and email_confirmed_at is null", [email]),
  );
  if (!rows[0]) return { ok: true };
  const token = await signToken({ sub: rows[0].id }, "verify", "1d");
  return { ok: true, demoLink: `/auth/demo-verify?token=${encodeURIComponent(token)}` };
}

/** Demo mode: confirms an email from a verification link and signs the person in. */
export async function confirmDemoEmail(token: string): Promise<boolean> {
  const payload = await verifyToken(token, "verify");
  if (!payload) return false;
  const rows = await asSystem((sql) =>
    sql.query<{ email: string }>(
      "update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1 returning email",
      [payload.sub],
    ),
  );
  if (!rows[0]) return false;
  await setDemoSession(payload.sub, rows[0].email);
  return true;
}

export async function requestPasswordReset(email: string): Promise<AuthOutcome> {
  if (!isDemoMode()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl}/auth/confirm?next=/reset-password` });
    return { ok: true };
  }
  const rows = await asSystem((sql) =>
    sql.query<{ id: string; encrypted_password: string | null }>(
      "select id, encrypted_password from auth.users where lower(email) = $1",
      [email],
    ),
  );
  if (!rows[0]) return { ok: true };
  // The token is tied to the current password, so it stops working once used.
  const token = await signToken({ sub: rows[0].id, fp: (rows[0].encrypted_password ?? "").slice(-16) }, "reset", "30m");
  return { ok: true, demoLink: `/reset-password?token=${encodeURIComponent(token)}` };
}

/**
 * Sets a new password. In production the person arrives with a recovery
 * session from the email link. In demo mode they bring the reset token.
 */
export async function resetPassword(password: string, token?: string): Promise<AuthOutcome> {
  if (!isDemoMode()) {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return { ok: false, code: "expired", error: "This reset link has expired. Please request a new one." };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { ok: false, error: "We could not update your password. Please try a different one." };
    return { ok: true };
  }
  const payload = token ? await verifyToken<{ fp?: string }>(token, "reset") : null;
  if (!payload) return { ok: false, code: "expired", error: "This reset link has expired. Please request a new one." };
  const rows = await asSystem((sql) =>
    sql.query<{ email: string; encrypted_password: string | null }>(
      "select email, encrypted_password from auth.users where id = $1",
      [payload.sub],
    ),
  );
  if (!rows[0] || (rows[0].encrypted_password ?? "").slice(-16) !== payload.fp) {
    return { ok: false, code: "expired", error: "This reset link has already been used or has expired." };
  }
  const hash = await hashPassword(password);
  await asSystem((sql) =>
    sql.query("update auth.users set encrypted_password = $2, email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1", [
      payload.sub,
      hash,
    ]),
  );
  await setDemoSession(payload.sub, rows[0].email);
  return { ok: true };
}

export async function signOut(): Promise<void> {
  if (!isDemoMode()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
    return;
  }
  await clearDemoSession();
}

/** Changes the password of the signed-in person after checking the current one. */
export async function changePassword(userId: string, email: string, currentPassword: string, newPassword: string): Promise<AuthOutcome> {
  if (!isDemoMode()) {
    const supabase = await createSupabaseServerClient();
    const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
    if (check.error) return { ok: false, code: "invalid", error: "Your current password is not correct." };
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return error ? { ok: false, error: "We could not update your password. Please try a different one." } : { ok: true };
  }
  const rows = await asSystem((sql) =>
    sql.query<{ encrypted_password: string | null }>("select encrypted_password from auth.users where id = $1", [userId]),
  );
  if (!rows[0] || !(await verifyPassword(currentPassword, rows[0].encrypted_password))) {
    return { ok: false, code: "invalid", error: "Your current password is not correct." };
  }
  const hash = await hashPassword(newPassword);
  await asSystem((sql) => sql.query("update auth.users set encrypted_password = $2 where id = $1", [userId, hash]));
  return { ok: true };
}
