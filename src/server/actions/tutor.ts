"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { tutorProvider } from "@/server/ai";
import { aiConfig } from "@/server/ai/config";
import { AI_ERROR_MESSAGES, AiError, TUTOR_MODES } from "@/server/ai/types";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { asSystem } from "@/server/db";
import { env } from "@/server/env";
import { rateLimit } from "@/server/security/rate-limit";
import { askTutor, MAX_QUESTION_LENGTH, TutorError, type TutorMessage } from "@/server/services/tutor";

const askSchema = z.object({
  conversationId: z.uuid().nullable(),
  mode: z.enum(TUTOR_MODES),
  question: z
    .string()
    .trim()
    .min(1, "Type a question first.")
    .max(MAX_QUESTION_LENGTH, `Questions can be up to ${MAX_QUESTION_LENGTH} characters.`),
});

export type AskTutorData = { conversationId: string; reply: TutorMessage; truncated: boolean; remaining: number; notConfigured?: boolean };

export async function askTutorAction(input: unknown): Promise<ActionResult<AskTutorData> & { code?: string }> {
  const user = await requireUser();
  const parsed = askSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your question." };

  const provider = tutorProvider();
  if (!provider) return { ok: false, code: "not_configured", error: AI_ERROR_MESSAGES.not_configured };
  if (!(await rateLimit(`tutor:${user.id}`, 20, 600))) {
    return { ok: false, error: "You are asking very quickly. Please wait a few minutes and try again." };
  }

  try {
    const result = await askTutor(
      {
        asUser: (fn) => asCurrentUser(fn),
        asSystem: (fn) => asSystem(fn),
        provider,
        userId: user.id,
        timeZone: env.appTimezone,
        platformDailyLimit: aiConfig()?.dailyLimit,
      },
      parsed.data,
    );
    revalidatePath("/tutor");
    return { ok: true, data: result };
  } catch (error) {
    if (error instanceof TutorError) return { ok: false, code: error.code, error: error.message };
    if (error instanceof AiError) {
      console.error(`AI tutor request failed: ${error.code}`);
      return { ok: false, code: error.code, error: AI_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }
}

export async function deleteConversationAction(conversationId: unknown): Promise<ActionResult> {
  await requireUser();
  const id = z.uuid().safeParse(conversationId);
  if (!id.success) return { ok: false, error: "That conversation was not found." };
  const deleted = await asCurrentUser((sql) =>
    sql.query("delete from public.tutor_conversations where id = $1 returning id", [id.data]),
  );
  if (!deleted.length) return { ok: false, error: "That conversation was not found." };
  revalidatePath("/tutor");
  return { ok: true, message: "Conversation deleted." };
}
