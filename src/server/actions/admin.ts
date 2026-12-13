"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";
import { AdminError, assignEducator, ROLES, setUserActive, setUserRole, unassignEducator } from "@/server/services/admin";

function failure(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof AdminError) return { ok: false, error: err.message };
  console.error(fallback, err);
  return { ok: false, error: fallback };
}

async function guard(): Promise<{ ok: false; error: string } | null> {
  const admin = await requireRole("admin");
  if (!(await rateLimit(`admin:${admin.id}`, 120, 600))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  return null;
}

export async function setUserRoleAction(input: unknown): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  const parsed = z.object({ userId: z.uuid(), role: z.enum(ROLES) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid role." };
  try {
    await asCurrentUser((sql) => setUserRole(sql, parsed.data.userId, parsed.data.role));
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Role updated." };
  } catch (err) {
    return failure(err, "The role could not be changed. Please try again.");
  }
}

export async function setUserActiveAction(input: unknown): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  const parsed = z.object({ userId: z.uuid(), active: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change was not valid." };
  try {
    await asCurrentUser((sql) => setUserActive(sql, parsed.data.userId, parsed.data.active));
    revalidatePath("/admin", "layout");
    return { ok: true, message: parsed.data.active ? "Account reactivated." : "Account deactivated. They can no longer sign in." };
  } catch (err) {
    return failure(err, "The account could not be changed. Please try again.");
  }
}

const assignment = z.object({ educatorId: z.uuid(), subjectId: z.uuid() });

export async function assignEducatorAction(input: unknown): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  const parsed = assignment.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a subject." };
  try {
    await asCurrentUser((sql) => assignEducator(sql, parsed.data.educatorId, parsed.data.subjectId));
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Educator assigned." };
  } catch (err) {
    return failure(err, "The educator could not be assigned. Please try again.");
  }
}

export async function unassignEducatorAction(input: unknown): Promise<ActionResult> {
  const blocked = await guard();
  if (blocked) return blocked;
  const parsed = assignment.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That assignment was not found." };
  try {
    await asCurrentUser((sql) => unassignEducator(sql, parsed.data.educatorId, parsed.data.subjectId));
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Educator removed from the subject." };
  } catch (err) {
    return failure(err, "The assignment could not be removed. Please try again.");
  }
}
