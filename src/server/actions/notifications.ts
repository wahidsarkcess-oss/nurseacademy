"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";

export async function markNotificationReadAction(id: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: "That notification was not found." };
  await asCurrentUser((sql) =>
    sql.query("update public.notifications set read_at = now() where id = $1 and user_id = $2 and read_at is null", [parsed.data, user.id]),
  );
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const user = await requireUser();
  await asCurrentUser((sql) => sql.query("update public.notifications set read_at = now() where user_id = $1 and read_at is null", [user.id]));
  revalidatePath("/", "layout");
  return { ok: true, message: "All notifications marked as read." };
}

export async function deleteNotificationAction(id: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: "That notification was not found." };
  await asCurrentUser((sql) => sql.query("delete from public.notifications where id = $1 and user_id = $2", [parsed.data, user.id]));
  revalidatePath("/", "layout");
  return { ok: true, message: "Notification deleted." };
}
