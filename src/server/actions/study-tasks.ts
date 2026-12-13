"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";

const taskSchema = z.object({
  title: z.string().trim().min(1, "Describe the task.").max(200, "Keep it under 200 characters."),
  subjectId: z.union([z.uuid(), z.literal("")]),
  dueOn: z.union([z.iso.date("Pick a valid date."), z.literal("")]),
});

export async function addStudyTaskAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the task details.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const { title, subjectId, dueOn } = parsed.data;
  const [{ open }] = await asCurrentUser((sql) =>
    sql.query<{ open: number }>("select count(*)::int as open from public.study_tasks where user_id = $1 and done_at is null", [user.id]),
  );
  if (open >= 50) return { ok: false, error: "You have 50 open tasks. Complete or delete some first." };
  await asCurrentUser((sql) =>
    sql.query(
      "insert into public.study_tasks (user_id, title, subject_id, due_on) values ($1, $2, nullif($3, '')::uuid, nullif($4, '')::date)",
      [user.id, title, subjectId, dueOn],
    ),
  );
  revalidatePath("/dashboard");
  return { ok: true, message: "Task added." };
}

const idSchema = z.uuid();

export async function completeStudyTaskAction(id: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "That task was not found." };
  const rows = await asCurrentUser((sql) =>
    sql.query("update public.study_tasks set done_at = now() where id = $1 and user_id = $2 and done_at is null returning id", [parsed.data, user.id]),
  );
  revalidatePath("/dashboard");
  return rows.length ? { ok: true, message: "Task completed. Well done." } : { ok: false, error: "That task was not found." };
}

export async function deleteStudyTaskAction(id: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, error: "That task was not found." };
  const rows = await asCurrentUser((sql) =>
    sql.query("delete from public.study_tasks where id = $1 and user_id = $2 returning id", [parsed.data, user.id]),
  );
  revalidatePath("/dashboard");
  return rows.length ? { ok: true, message: "Task deleted." } : { ok: false, error: "That task was not found." };
}
