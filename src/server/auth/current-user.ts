import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { asUser } from "@/server/db";
import { isDemoMode } from "@/server/env";
import { readDemoSession } from "./demo-session";
import { createSupabaseServerClient } from "./supabase";
import type { AppRole, CurrentUser, SessionIdentity } from "./types";

/** Who is signed in, checked on the server. Cached for the length of one request. */
export const getSessionIdentity = cache(async (): Promise<SessionIdentity | null> => {
  if (isDemoMode()) {
    const session = await readDemoSession();
    if (!session) return null;
    const { asSystem } = await import("@/server/db");
    const rows = await asSystem((sql) =>
      sql.query<{ email: string; verified: boolean }>(
        "select email, email_confirmed_at is not null as verified from auth.users where id = $1",
        [session.id],
      ),
    );
    if (!rows[0]) return null;
    return { id: session.id, email: rows[0].email, emailVerified: rows[0].verified };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? "", emailVerified: Boolean(data.user.email_confirmed_at) };
});

type ProfileRow = {
  full_name: string;
  role: AppRole;
  is_active: boolean;
  is_demo: boolean;
  programme_id: string | null;
  academic_level_id: string | null;
  institution_name: string;
  bio: string;
  daily_goal_minutes: number;
  daily_card_goal: number;
  notification_prefs: Record<string, boolean>;
  plan: CurrentUser["plan"];
  free_for_everyone: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const identity = await getSessionIdentity();
  if (!identity) return null;
  const rows = await asUser({ id: identity.id, email: identity.email }, (sql) =>
    sql.query<ProfileRow>(
      `select full_name, role, is_active, is_demo, programme_id, academic_level_id, institution_name, bio,
              daily_goal_minutes, daily_card_goal, notification_prefs, public.current_plan()::text as plan,
              public.free_for_everyone() as free_for_everyone
       from public.profiles where id = $1`,
      [identity.id],
    ),
  );
  const p = rows[0];
  if (!p || !p.is_active) return null;
  return {
    id: identity.id,
    email: identity.email,
    emailVerified: identity.emailVerified,
    fullName: p.full_name || identity.email.split("@")[0],
    role: p.role,
    isDemo: p.is_demo,
    programmeId: p.programme_id,
    academicLevelId: p.academic_level_id,
    institutionName: p.institution_name,
    bio: p.bio,
    dailyGoalMinutes: p.daily_goal_minutes,
    dailyCardGoal: p.daily_card_goal,
    notificationPrefs: p.notification_prefs,
    plan: p.plan,
    freeForEveryone: p.free_for_everyone === true,
  };
});

async function currentPath(): Promise<string> {
  const h = await headers();
  return h.get("x-na-pathname") ?? "/dashboard";
}

/** For pages and actions that need a signed-in, verified, active person. */
export async function requireUser(): Promise<CurrentUser> {
  const identity = await getSessionIdentity();
  if (!identity) redirect(`/login?next=${encodeURIComponent(await currentPath())}`);
  if (!identity.emailVerified) redirect(`/verify-email?email=${encodeURIComponent(identity.email)}`);
  const user = await getCurrentUser();
  if (!user) redirect("/login?reason=inactive");
  return user;
}

/** Same as requireUser, and the person must have one of these roles. Checked on the server. */
export async function requireRole(...roles: AppRole[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/forbidden");
  return user;
}

/** Runs queries for the signed-in person under Row Level Security. */
export async function asCurrentUser<T>(fn: Parameters<typeof asUser<T>>[1]): Promise<T> {
  const user = await requireUser();
  return asUser({ id: user.id, email: user.email }, fn);
}
