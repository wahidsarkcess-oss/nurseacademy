import { z } from "zod";

export const QUESTION_TYPE_OPTIONS = [
  { value: "single", label: "Single best answer" },
  { value: "multiple", label: "Multiple select" },
  { value: "true_false", label: "True or false" },
  { value: "short_answer", label: "Short answer" },
  { value: "scenario", label: "Clinical scenario" },
] as const;

export type QuestionTypeValue = (typeof QUESTION_TYPE_OPTIONS)[number]["value"];

/** The custom practice exam form, as the browser holds it. */
export const customExamFormSchema = z
  .object({
    subjectId: z.string(),
    difficulty: z.enum(["", "easy", "medium", "hard"]),
    questionCount: z.number({ error: "Enter a number of questions." }).int("Use a whole number.").min(1, "Choose at least 1 question.").max(100, "Choose 100 questions or fewer."),
    timed: z.boolean(),
    timeLimitMinutes: z.number({ error: "Enter a time limit in minutes." }).int("Use whole minutes."),
    randomiseOptions: z.boolean(),
    types: z.array(z.enum(["single", "multiple", "true_false", "short_answer", "scenario"])).min(1, "Choose at least one question type."),
  })
  .superRefine((v, ctx) => {
    if (v.timed && (v.timeLimitMinutes < 1 || v.timeLimitMinutes > 300)) {
      ctx.addIssue({ code: "custom", path: ["timeLimitMinutes"], message: "Choose a time limit between 1 and 300 minutes." });
    }
  });

export type CustomExamFormValues = z.infer<typeof customExamFormSchema>;

/** Converts the form into what startExamAction expects. */
export function toCustomExamInput(v: CustomExamFormValues) {
  return {
    subjectId: v.subjectId || null,
    difficulty: v.difficulty || null,
    questionCount: v.questionCount,
    timeLimitMinutes: v.timed ? v.timeLimitMinutes : null,
    randomiseOptions: v.randomiseOptions,
    types: v.types.length === QUESTION_TYPE_OPTIONS.length ? null : v.types,
  };
}
