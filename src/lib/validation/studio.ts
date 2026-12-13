import { z } from "zod";

/** Validation shared by the content studio forms and the server actions behind them. */

export const CONTENT_STATUSES = ["draft", "review", "published", "archived"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const STATUS_LABELS: Record<ContentStatus, string> = {
  draft: "Draft",
  review: "In review",
  published: "Published",
  archived: "Archived",
};

/** Which states someone may move content into. The database enforces the same rule. */
export function allowedStatuses(role: "educator" | "admin"): ContentStatus[] {
  return role === "admin" ? [...CONTENT_STATUSES] : ["draft", "review"];
}

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Use at least 2 characters.")
  .max(80, "Use 80 characters or fewer.")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lower-case letters, numbers and single hyphens, like wound-care.");

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const lines = (max: number, each: number) =>
  z.array(z.string().trim().min(1).max(each)).max(max, `Use ${max} items or fewer.`);

const reference = z.object({
  title: z.string().trim().min(2, "Give the reference a title.").max(300),
  publisher: z.string().trim().max(200).default(""),
  year: z.string().trim().max(10).default(""),
  url: z.union([z.literal(""), z.string().trim().max(500).regex(/^https:\/\//, "Links must start with https://")]).default(""),
});
export type ReferenceInput = z.infer<typeof reference>;

export const subjectSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(160),
  slug,
  code: z.string().trim().max(32).default(""),
  category: z.string().trim().min(2, "Enter a category.").max(80),
  summary: z.string().trim().max(500, "Keep the summary to 500 characters.").default(""),
  overview: z.string().trim().max(10000).default(""),
  objectives: lines(30, 300).default([]),
  isFree: z.boolean().default(false),
  references: z.array(reference).max(30).default([]),
});
export type SubjectInput = z.infer<typeof subjectSchema>;

export const moduleSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(160),
  description: z.string().trim().max(1000).default(""),
});

export const newLessonSchema = z.object({
  moduleId: z.uuid(),
  title: z.string().trim().min(2, "Enter a title.").max(200),
});

export const lessonSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(200),
  slug,
  summary: z.string().trim().max(600, "Keep the summary to 600 characters.").default(""),
  estimatedMinutes: z.coerce.number().int("Use whole minutes.").min(1).max(600),
  moduleId: z.uuid(),
  isFree: z.boolean().default(false),
  contentHtml: z.string().max(200_000, "The lesson text is too long. Split it into two lessons."),
  keyDefinitions: z.array(z.object({ term: z.string().trim().min(1).max(200), definition: z.string().trim().min(1).max(2000) })).max(60).default([]),
  concepts: z.array(z.object({ title: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(4000) })).max(40).default([]),
  theories: z.array(z.object({ name: z.string().trim().min(1).max(200), summary: z.string().trim().min(1).max(4000) })).max(20).default([]),
  clinicalApplications: z.string().trim().max(10000).default(""),
  revisionNotes: z.string().trim().max(10000).default(""),
  references: z.array(reference).max(30).default([]),
});
export type LessonInput = z.infer<typeof lessonSchema>;

export const QUESTION_TYPES = ["single", "multiple", "true_false", "short_answer", "scenario"] as const;
export type QuestionTypeInput = (typeof QUESTION_TYPES)[number];
export const QUESTION_TYPE_LABELS: Record<QuestionTypeInput, string> = {
  single: "Single best answer",
  multiple: "Multiple select",
  true_false: "True or false",
  short_answer: "Short answer",
  scenario: "Clinical scenario",
};
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;

export const questionSchema = z
  .object({
    subjectId: z.uuid("Choose a subject."),
    topic: z.string().trim().max(160).default(""),
    type: z.enum(QUESTION_TYPES),
    difficulty: z.enum(DIFFICULTIES),
    stem: z.string().trim().min(5, "Write the question (at least 5 characters).").max(4000),
    scenario: z.string().trim().max(4000).default(""),
    isFree: z.boolean().default(false),
    options: z
      .array(z.object({ id: z.uuid().optional(), label: z.string().trim().min(1, "Options can't be empty.").max(1000), correct: z.boolean() }))
      .max(8, "Use 8 options or fewer.")
      .default([]),
    acceptedAnswers: lines(20, 200).default([]),
    explanation: z.string().trim().max(4000).default(""),
  })
  .superRefine((q, ctx) => {
    const correct = q.options.filter((o) => o.correct).length;
    if (q.type === "short_answer") {
      if (q.acceptedAnswers.length === 0) ctx.addIssue({ code: "custom", path: ["acceptedAnswers"], message: "Add at least one accepted answer." });
      return;
    }
    if (q.type === "scenario" && q.scenario.length < 10) {
      ctx.addIssue({ code: "custom", path: ["scenario"], message: "Describe the clinical scenario." });
    }
    if (q.type === "true_false" && q.options.length !== 2) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "True or false questions have exactly two options." });
    } else if (q.options.length < 2) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least two options." });
    }
    if (q.type === "multiple") {
      if (correct < 1) ctx.addIssue({ code: "custom", path: ["options"], message: "Mark at least one correct option." });
    } else if (correct !== 1) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Mark exactly one correct option." });
    }
    const labels = q.options.map((o) => o.label.toLowerCase());
    if (new Set(labels).size !== labels.length) ctx.addIssue({ code: "custom", path: ["options"], message: "Two options have the same text." });
  });
export type QuestionInput = z.infer<typeof questionSchema>;

// ---------------------------------------------------------------------------
// Clinical skills, reference tables and platform flashcard collections

const optionalSubject = z.union([z.literal(""), z.uuid()]).default("");
const listField = lines(30, 500).default([]);

export const skillSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(160),
  slug,
  category: z.string().trim().min(2, "Enter a category.").max(80),
  subjectId: optionalSubject,
  definition: z.string().trim().max(4000).default(""),
  purpose: z.string().trim().max(4000).default(""),
  indications: listField,
  contraindications: listField,
  equipment: listField,
  preparation: listField,
  steps: z.array(z.object({ step: z.string().trim().min(1).max(1000), rationale: z.string().trim().max(2000).default("") })).max(60).default([]),
  infectionPrevention: listField,
  complications: listField,
  documentation: z.string().trim().max(4000).default(""),
  evaluation: z.string().trim().max(4000).default(""),
  references: z.array(reference).max(30).default([]),
  isFree: z.boolean().default(false),
  checklist: z
    .array(z.object({ id: z.uuid().optional(), text: z.string().trim().min(1, "Checklist items can't be empty.").max(500), critical: z.boolean().default(false) }))
    .max(60)
    .default([]),
});
export type SkillInput = z.infer<typeof skillSchema>;

export const REFERENCE_CATEGORIES = ["vital_signs", "laboratory", "terminology", "medication"] as const;
export const REFERENCE_CATEGORY_LABELS: Record<(typeof REFERENCE_CATEGORIES)[number], string> = {
  vital_signs: "Vital signs",
  laboratory: "Laboratory values",
  terminology: "Medical terminology",
  medication: "Medication information",
};

export const referenceTableSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(160),
  slug,
  category: z.enum(REFERENCE_CATEGORIES),
  subcategory: z.string().trim().max(80).default(""),
  summary: z.string().trim().max(1000).default(""),
  entries: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Every row needs a name.").max(200),
        value: z.string().trim().min(1, "Every row needs a value.").max(500),
        unit: z.string().trim().max(60).default(""),
        note: z.string().trim().max(500).default(""),
      }),
    )
    .max(200)
    .default([]),
  population: z.string().trim().max(200).default(""),
  source: z.string().trim().min(2, "Name the source of these values.").max(300),
  sourceUrl: z.union([z.literal(""), z.string().trim().max(500).regex(/^https:\/\//, "Links must start with https://")]).default(""),
  reviewedOn: z.union([z.literal(""), z.iso.date("Use a full date.")]).default(""),
  caution: z.string().trim().max(1000).default(""),
  isFree: z.boolean().default(true),
});
export type ReferenceTableInput = z.infer<typeof referenceTableSchema>;

export const collectionSchema = z.object({
  title: z.string().trim().min(2, "Enter a title.").max(160),
  description: z.string().trim().max(1000).default(""),
  subjectId: optionalSubject,
  isFree: z.boolean().default(false),
  cards: z
    .array(z.object({ id: z.uuid().optional(), front: z.string().trim().min(1, "Cards need a front.").max(2000), back: z.string().trim().min(1, "Cards need a back.").max(4000) }))
    .max(500, "A collection can hold up to 500 cards.")
    .default([]),
});
export type CollectionInput = z.infer<typeof collectionSchema>;
