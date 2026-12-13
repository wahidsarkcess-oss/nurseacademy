"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";
import {
  markSelfAssessedCompetent,
  recordPractice,
  saveChecklist,
  SkillError,
  type CompetencyUpdate,
} from "@/server/services/skills";

const checklistSchema = z.object({
  skillId: z.uuid(),
  checkedItems: z.array(z.string().min(1).max(40)).max(50),
});

function failure(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof SkillError) return { ok: false, error: err.message };
  console.error(fallback, err);
  return { ok: false, error: fallback };
}

async function allowed(userId: string): Promise<boolean> {
  return rateLimit(`skills:${userId}`, 120, 600);
}

/** Saves the ticked items on a skill's competency checklist. */
export async function saveChecklistAction(input: unknown): Promise<ActionResult<CompetencyUpdate>> {
  const user = await requireUser();
  const parsed = checklistSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That checklist update was not valid." };
  if (!(await allowed(user.id))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  try {
    const data = await asCurrentUser((sql) => saveChecklist(sql, user.id, parsed.data.skillId, parsed.data.checkedItems));
    revalidatePath("/skills");
    return { ok: true, data };
  } catch (err) {
    return failure(err, "Your checklist could not be saved. Please try again.");
  }
}

/** Marks a skill as self-assessed competent once every checklist item is ticked. */
export async function markCompetentAction(skillId: unknown): Promise<ActionResult<CompetencyUpdate>> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(skillId);
  if (!parsed.success) return { ok: false, error: "That skill was not found." };
  if (!(await allowed(user.id))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  try {
    const data = await asCurrentUser((sql) => markSelfAssessedCompetent(sql, user.id, parsed.data));
    revalidatePath("/skills");
    return { ok: true, data, message: "Marked as self-assessed competent." };
  } catch (err) {
    return failure(err, "That change could not be saved. Please try again.");
  }
}

/** Records that the student finished a run through practice mode. */
export async function recordPracticeAction(skillId: unknown): Promise<ActionResult<{ practiceCount: number }>> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(skillId);
  if (!parsed.success) return { ok: false, error: "That skill was not found." };
  if (!(await allowed(user.id))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  try {
    const data = await asCurrentUser((sql) => recordPractice(sql, user.id, parsed.data));
    revalidatePath("/skills");
    return { ok: true, data };
  } catch (err) {
    return failure(err, "Your practice could not be recorded. Please try again.");
  }
}
