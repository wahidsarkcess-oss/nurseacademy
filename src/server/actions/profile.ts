"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { changePasswordSchema, profileSchema } from "@/lib/validation/auth";
import { changePassword } from "@/server/auth/service";
import { allowAttempt } from "@/server/security/rate-limit";
import { NOTIFICATION_PREF_KEYS } from "@/lib/notification-prefs";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";

export async function updateProfileAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const v = parsed.data;
  await asCurrentUser((sql) =>
    sql.query(
      `update public.profiles set full_name = $2, institution_name = $3, bio = $4,
         programme_id = nullif($5, '')::uuid, academic_level_id = nullif($6, '')::uuid, daily_goal_minutes = $7
       where id = $1`,
      [user.id, v.fullName, v.institutionName, v.bio, v.programmeId, v.academicLevelId, v.dailyGoalMinutes],
    ),
  );
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}


const prefsSchema = z.object(Object.fromEntries(NOTIFICATION_PREF_KEYS.map((k) => [k, z.boolean()])) as Record<
  (typeof NOTIFICATION_PREF_KEYS)[number],
  z.ZodBoolean
>);

export async function updateNotificationPrefsAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = prefsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Those settings could not be saved." };
  await asCurrentUser((sql) =>
    sql.query("update public.profiles set notification_prefs = $2::text::jsonb where id = $1", [user.id, JSON.stringify(parsed.data)]),
  );
  revalidatePath("/profile");
  return { ok: true, message: "Notification settings saved." };
}

export async function changePasswordAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await allowAttempt("change-password", user.email, 5))) return { ok: false, error: "Too many attempts. Please wait a few minutes." };
  const result = await changePassword(user.id, user.email, parsed.data.currentPassword, parsed.data.password);
  if (!result.ok) return { ok: false, error: result.error, fieldErrors: result.code === "invalid" ? { currentPassword: result.error } : undefined };
  return { ok: true, message: "Password changed." };
}
