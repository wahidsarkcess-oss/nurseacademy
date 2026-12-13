"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";
import {
  ExamError,
  saveAnswer,
  startCustomExam,
  startExamination,
  submitAttempt,
  type QuestionType,
} from "@/server/services/exams";

const QUESTION_TYPES = ["single", "multiple", "true_false", "short_answer", "scenario"] as const satisfies readonly QuestionType[];

const startSchema = z.union([
  z.object({ examinationId: z.uuid() }),
  z.object({
    subjectId: z.uuid().nullable(),
    difficulty: z.enum(["easy", "medium", "hard"]).nullable(),
    questionCount: z.number().int().min(1, "Choose at least 1 question.").max(100, "Choose 100 questions or fewer."),
    timeLimitMinutes: z.number().int().min(1, "Choose at least 1 minute.").max(300, "Choose 300 minutes or fewer.").nullable(),
    randomiseOptions: z.boolean(),
    types: z.array(z.enum(QUESTION_TYPES)).min(1, "Choose at least one question type.").nullable(),
  }),
]);

function failure(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof ExamError) return { ok: false, error: err.message };
  console.error(fallback, err);
  return { ok: false, error: fallback };
}

/** Starts a sample exam or a custom practice exam and returns the new attempt's id. */
export async function startExamAction(input: unknown): Promise<ActionResult<{ attemptId: string }>> {
  const user = await requireUser();
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues.find((i) => i.code !== "invalid_union") ?? parsed.error.issues[0];
    return { ok: false, error: issue?.message && !issue.message.startsWith("Invalid") ? issue.message : "Those exam settings were not valid." };
  }
  if (!(await rateLimit(`exam-start:${user.id}`, 30, 3600))) {
    return { ok: false, error: "You have started a lot of practice exams in the last hour. Please try again later." };
  }
  try {
    const data = parsed.data;
    const attemptId = await asCurrentUser((sql) =>
      "examinationId" in data ? startExamination(sql, data.examinationId) : startCustomExam(sql, data),
    );
    revalidatePath("/exams");
    return { ok: true, data: { attemptId } };
  } catch (err) {
    return failure(err, "The practice exam could not be started. Please try again.");
  }
}

const answerSchema = z.object({
  attemptId: z.uuid(),
  questionId: z.uuid(),
  selectedOptionIds: z.array(z.uuid()).max(20),
  textAnswer: z.string().max(4000, "Answers can be up to 4000 characters."),
  flagged: z.boolean(),
});

/** Saves one answer while the attempt is open. */
export async function saveAnswerAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That answer was not valid." };
  if (!(await rateLimit(`exam-answer:${user.id}`, 600, 600))) {
    return { ok: false, error: "Too many saves in a short time. Please wait a moment." };
  }
  const result = await asCurrentUser((sql) => saveAnswer(sql, user.id, parsed.data));
  if (result === "not_found") return { ok: false, error: "That question is not part of this exam." };
  if (result === "closed") return { ok: false, error: "This exam is closed, so answers can no longer be changed." };
  return { ok: true };
}

/** Submits an attempt for marking on the server. */
export async function submitExamAction(attemptId: unknown): Promise<ActionResult<{ attemptId: string }>> {
  await requireUser();
  const parsed = z.uuid().safeParse(attemptId);
  if (!parsed.success) return { ok: false, error: "That practice exam was not found." };
  try {
    await asCurrentUser((sql) => submitAttempt(sql, parsed.data));
  } catch (err) {
    return failure(err, "The practice exam could not be marked. Your answers are saved; please try again.");
  }
  revalidatePath("/exams");
  revalidatePath("/dashboard");
  revalidatePath("/notifications");
  return { ok: true, data: { attemptId: parsed.data } };
}

/** Saves a question to the student's workspace, or removes it. */
export async function toggleSavedQuestionAction(questionId: unknown): Promise<ActionResult<{ saved: boolean }>> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(questionId);
  if (!parsed.success) return { ok: false, error: "That question was not found." };
  const saved = await asCurrentUser(async (sql) => {
    const removed = await sql.query("delete from public.saved_questions where user_id = $1 and question_id = $2 returning 1", [
      user.id,
      parsed.data,
    ]);
    if (removed.length) return false;
    const [{ n }] = await sql.query<{ n: number }>("select count(*)::int as n from public.saved_questions where user_id = $1", [user.id]);
    if (n >= 500) throw new ExamError("LIMIT", "You can save up to 500 questions.");
    await sql.query("insert into public.saved_questions (user_id, question_id) values ($1, $2)", [user.id, parsed.data]);
    return true;
  }).catch((err) => (err instanceof ExamError ? err : Promise.reject(err)));
  if (saved instanceof ExamError) return { ok: false, error: saved.message };
  return { ok: true, data: { saved }, message: saved ? "Question saved." : "Question removed from saved." };
}
