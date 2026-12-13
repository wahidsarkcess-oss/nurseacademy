"use server";

import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asCurrentUser } from "@/server/auth/current-user";
import { setSkillNote } from "@/server/services/teaching";
import { failure, isFail, refresh, staff } from "@/server/studio-guard";

const schema = z.object({
  studentId: z.uuid(),
  skillId: z.uuid(),
  note: z.string().trim().max(2000, "Keep the note under 2,000 characters."),
});

/** An educator's note on a student's practice of one skill. The student sees it on the skill page. */
export async function setSkillNoteAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the note." };
  try {
    await asCurrentUser((sql) => setSkillNote(sql, parsed.data.studentId, parsed.data.skillId, parsed.data.note));
    refresh("/studio/students", "/skills");
    return { ok: true, message: parsed.data.note ? "Note saved. The student can see it on the skill page." : "Note removed." };
  } catch (err) {
    return failure(err, "The note couldn't be saved. Please try again.");
  }
}
