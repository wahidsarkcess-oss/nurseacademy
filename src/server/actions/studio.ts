"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { detectMaterialType, MAX_MATERIAL_BYTES, safeFileName } from "@/lib/files/detect";
import {
  allowedStatuses,
  CONTENT_STATUSES,
  lessonSchema,
  moduleSchema,
  newLessonSchema,
  questionSchema,
  slugify,
  subjectSchema,
  type ContentStatus,
} from "@/lib/validation/studio";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { asSystem } from "@/server/db";
import { rateLimit } from "@/server/security/rate-limit";
import { fileStore, StorageUnavailableError, storageAvailable } from "@/server/storage";
import {
  addMaterial,
  createLesson,
  createModule,
  createSubject,
  deleteLesson,
  deleteModule,
  deleteQuestion,
  deleteSubject,
  lessonSubject,
  moveLesson,
  moveModule,
  notifyNewLesson,
  removeMaterial,
  saveLesson,
  saveQuestion,
  setLessonStatus,
  setModuleStatus,
  setQuestionStatus,
  setSubjectStatus,
  toStudioError,
  updateModule,
  updateSubject,
} from "@/server/services/studio";

/**
 * Content studio actions. Each one checks the person's role here, and the
 * database checks again (Row Level Security, publish guard, delete protection),
 * so a hidden button is never the only thing stopping a change.
 */

type Staff = Awaited<ReturnType<typeof requireRole>> & { role: "educator" | "admin" };
type Fail = { ok: false; error: string; fieldErrors?: Record<string, string> };

async function staff(): Promise<Staff | Fail> {
  const user = (await requireRole("educator", "admin")) as Staff;
  if (!(await rateLimit(`studio:${user.id}`, 240, 600))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  return user;
}

function isFail(v: Staff | Fail): v is Fail {
  return "ok" in v;
}

function failure(err: unknown, fallback: string): Fail {
  const known = toStudioError(err);
  if (known) return { ok: false, error: known.message };
  if (err instanceof StorageUnavailableError) return { ok: false, error: err.message };
  console.error(fallback, err);
  return { ok: false, error: fallback };
}

function checkStatus(user: Staff, status: ContentStatus): Fail | null {
  return allowedStatuses(user.role).includes(status) ? null : { ok: false, error: "Only administrators can publish or archive content." };
}

function refresh() {
  revalidatePath("/studio", "layout");
  revalidatePath("/learn", "layout");
  revalidatePath("/exams", "layout");
}

const id = z.uuid();
const statusSchema = z.enum(CONTENT_STATUSES);
const direction = z.enum(["up", "down"]);

// ---------------------------------------------------------------------------
// Subjects

export async function createSubjectAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  if (user.role !== "admin") return { ok: false, error: "Only administrators can create subjects." };
  const parsed = subjectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  try {
    const newId = await asCurrentUser((sql) => createSubject(sql, user.id, parsed.data));
    refresh();
    return { ok: true, message: "Subject created as a draft.", data: { id: newId } };
  } catch (err) {
    return failure(err, "The subject couldn't be created. Please try again.");
  }
}

export async function updateSubjectAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ subjectId: id, subject: subjectSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fieldErrors: fieldErrorsFrom(parsed.error.issues.map((i) => ({ ...i, path: i.path.slice(1) }))) };
  try {
    await asCurrentUser((sql) => updateSubject(sql, parsed.data.subjectId, parsed.data.subject, user.role === "admin"));
    refresh();
    return { ok: true, message: "Subject saved." };
  } catch (err) {
    return failure(err, "The subject couldn't be saved. Please try again.");
  }
}

export async function setSubjectStatusAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ subjectId: id, status: statusSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  const denied = checkStatus(user, parsed.data.status);
  if (denied) return denied;
  try {
    await asCurrentUser((sql) => setSubjectStatus(sql, parsed.data.subjectId, parsed.data.status));
    refresh();
    return { ok: true, message: "Status updated." };
  } catch (err) {
    return failure(err, "The status couldn't be changed. Please try again.");
  }
}

export async function deleteSubjectAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  if (user.role !== "admin") return { ok: false, error: "Only administrators can delete subjects." };
  const parsed = z.object({ subjectId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That subject wasn't found." };
  try {
    await asCurrentUser((sql) => deleteSubject(sql, parsed.data.subjectId));
    refresh();
    return { ok: true, message: "Subject deleted." };
  } catch (err) {
    return failure(err, "The subject couldn't be deleted. Please try again.");
  }
}

// ---------------------------------------------------------------------------
// Modules

export async function createModuleAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ subjectId: id, module: moduleSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Give the module a title (2 to 160 characters)." };
  try {
    const newId = await asCurrentUser((sql) => createModule(sql, parsed.data.subjectId, parsed.data.module));
    refresh();
    return { ok: true, message: "Module added.", data: { id: newId } };
  } catch (err) {
    return failure(err, "The module couldn't be added. Please try again.");
  }
}

export async function updateModuleAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ moduleId: id, module: moduleSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Give the module a title (2 to 160 characters)." };
  try {
    await asCurrentUser((sql) => updateModule(sql, parsed.data.moduleId, parsed.data.module));
    refresh();
    return { ok: true, message: "Module saved." };
  } catch (err) {
    return failure(err, "The module couldn't be saved. Please try again.");
  }
}

export async function setModuleStatusAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ moduleId: id, status: statusSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  const denied = checkStatus(user, parsed.data.status);
  if (denied) return denied;
  try {
    await asCurrentUser((sql) => setModuleStatus(sql, parsed.data.moduleId, parsed.data.status));
    refresh();
    return { ok: true, message: "Status updated." };
  } catch (err) {
    return failure(err, "The status couldn't be changed. Please try again.");
  }
}

export async function deleteModuleAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ moduleId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That module wasn't found." };
  try {
    await asCurrentUser((sql) => deleteModule(sql, parsed.data.moduleId));
    refresh();
    return { ok: true, message: "Module deleted." };
  } catch (err) {
    return failure(err, "The module couldn't be deleted. Please try again.");
  }
}

export async function moveModuleAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ moduleId: id, direction }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That module wasn't found." };
  try {
    await asCurrentUser((sql) => moveModule(sql, parsed.data.moduleId, parsed.data.direction));
    refresh();
    return { ok: true };
  } catch (err) {
    return failure(err, "The module couldn't be moved. Please try again.");
  }
}

// ---------------------------------------------------------------------------
// Lessons

export async function createLessonAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = newLessonSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Give the lesson a title (2 to 200 characters)." };
  const slug = slugify(parsed.data.title);
  if (slug.length < 2) return { ok: false, error: "Use some letters or numbers in the title." };
  try {
    const newId = await asCurrentUser((sql) => createLesson(sql, user.id, parsed.data.moduleId, parsed.data.title, slug));
    refresh();
    return { ok: true, message: "Lesson created as a draft.", data: { id: newId } };
  } catch (err) {
    return failure(err, "The lesson couldn't be created. Please try again.");
  }
}

export async function saveLessonAction(input: unknown): Promise<ActionResult<{ version: number }>> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ lessonId: id, version: z.number().int().min(1), lesson: lessonSchema }).safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error.issues.map((i) => ({ ...i, path: i.path[0] === "lesson" ? i.path.slice(1) : i.path }))),
    };
  }
  try {
    const res = await asCurrentUser((sql) => saveLesson(sql, parsed.data.lessonId, parsed.data.lesson, parsed.data.version, user.role === "admin"));
    refresh();
    return { ok: true, message: "Lesson saved.", data: res };
  } catch (err) {
    return failure(err, "The lesson couldn't be saved. Your changes are still on this page; please try again.");
  }
}

export async function setLessonStatusAction(input: unknown): Promise<ActionResult<{ notified: number }>> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ lessonId: id, status: statusSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  const denied = checkStatus(user, parsed.data.status);
  if (denied) return denied;
  try {
    const res = await asCurrentUser((sql) => setLessonStatus(sql, parsed.data.lessonId, parsed.data.status));
    let notified = 0;
    if (res.firstPublish) notified = await asSystem((sql) => notifyNewLesson(sql, parsed.data.lessonId));
    refresh();
    const message = res.firstPublish
      ? notified > 0
        ? `Published. ${notified === 1 ? "1 enrolled student was" : `${notified} enrolled students were`} notified.`
        : "Published. No one was notified, because no students are enrolled or the subject or module isn't published yet."
      : "Status updated.";
    return { ok: true, message, data: { notified } };
  } catch (err) {
    return failure(err, "The status couldn't be changed. Please try again.");
  }
}

export async function deleteLessonAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ lessonId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That lesson wasn't found." };
  try {
    const res = await asCurrentUser((sql) => deleteLesson(sql, parsed.data.lessonId));
    await removeStoredFiles(res.storageKeys);
    refresh();
    return { ok: true, message: "Lesson deleted." };
  } catch (err) {
    return failure(err, "The lesson couldn't be deleted. Please try again.");
  }
}

export async function moveLessonAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ lessonId: id, direction }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That lesson wasn't found." };
  try {
    await asCurrentUser((sql) => moveLesson(sql, parsed.data.lessonId, parsed.data.direction));
    refresh();
    return { ok: true };
  } catch (err) {
    return failure(err, "The lesson couldn't be moved. Please try again.");
  }
}

// ---------------------------------------------------------------------------
// Lesson files

async function removeStoredFiles(keys: string[]) {
  if (!keys.length || !storageAvailable()) return;
  const store = fileStore();
  for (const key of keys) {
    try {
      await store.remove(key);
    } catch (err) {
      // The database row is already gone, so nobody can download it; log the leftover for clean-up.
      console.error("Could not remove stored file", key, err);
    }
  }
}

export async function uploadMaterialAction(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  if (!(await rateLimit(`upload:${user.id}`, 30, 600))) return { ok: false, error: "You've uploaded a lot of files in a short time. Please wait a few minutes." };
  if (!storageAvailable()) return { ok: false, error: new StorageUnavailableError().message };

  const lessonId = id.safeParse(formData.get("lessonId"));
  const file = formData.get("file");
  const title = z.string().trim().max(200).safeParse(formData.get("title") ?? "");
  if (!lessonId.success || !title.success) return { ok: false, error: "That lesson wasn't found." };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file to upload." };
  if (file.size > MAX_MATERIAL_BYTES) return { ok: false, error: "Files can be up to 10 MB." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const fileName = safeFileName(file.name);
  const mime = detectMaterialType(bytes, fileName);
  if (!mime) return { ok: false, error: "Upload a PDF, PNG, JPEG, WebP, Word (.docx) or PowerPoint (.pptx) file. The file's name must match what it contains." };

  try {
    const subjectId = await asCurrentUser((sql) => lessonSubject(sql, lessonId.data));
    if (!subjectId) return { ok: false, error: "That lesson wasn't found, or you can't edit it." };
    const materialId = randomUUID();
    const storageKey = `${subjectId}/${materialId}`;
    await fileStore().put(storageKey, bytes, mime);
    try {
      await asCurrentUser((sql) =>
        addMaterial(sql, user.id, {
          id: materialId, lessonId: lessonId.data, subjectId, title: title.data || fileName.replace(/\.[^.]+$/, ""),
          fileName, mimeType: mime, sizeBytes: bytes.byteLength, storageKey,
        }),
      );
    } catch (err) {
      await removeStoredFiles([storageKey]);
      throw err;
    }
    refresh();
    return { ok: true, message: "File uploaded.", data: { id: materialId } };
  } catch (err) {
    return failure(err, "The file couldn't be uploaded. Please try again.");
  }
}

export async function removeMaterialAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ materialId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That file wasn't found." };
  try {
    const res = await asCurrentUser((sql) => removeMaterial(sql, parsed.data.materialId));
    await removeStoredFiles([res.storageKey]);
    refresh();
    return { ok: true, message: "File removed." };
  } catch (err) {
    return failure(err, "The file couldn't be removed. Please try again.");
  }
}

// ---------------------------------------------------------------------------
// Question bank

export async function saveQuestionAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ questionId: id.nullable(), question: questionSchema }).safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error.issues.map((i) => ({ ...i, path: i.path[0] === "question" ? i.path.slice(1) : i.path }))),
    };
  }
  try {
    const savedId = await asCurrentUser((sql) => saveQuestion(sql, user.id, parsed.data.questionId, parsed.data.question, user.role === "admin"));
    refresh();
    return { ok: true, message: parsed.data.questionId ? "Question saved." : "Question added as a draft.", data: { id: savedId } };
  } catch (err) {
    return failure(err, "The question couldn't be saved. Please try again.");
  }
}

export async function setQuestionStatusAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ questionId: id, status: statusSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status." };
  const denied = checkStatus(user, parsed.data.status);
  if (denied) return denied;
  try {
    await asCurrentUser((sql) => setQuestionStatus(sql, parsed.data.questionId, parsed.data.status));
    refresh();
    return { ok: true, message: "Status updated." };
  } catch (err) {
    return failure(err, "The status couldn't be changed. Please try again.");
  }
}

export async function deleteQuestionAction(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (isFail(user)) return user;
  const parsed = z.object({ questionId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That question wasn't found." };
  try {
    await asCurrentUser((sql) => deleteQuestion(sql, parsed.data.questionId));
    refresh();
    return { ok: true, message: "Question deleted." };
  } catch (err) {
    return failure(err, "The question couldn't be deleted. Please try again.");
  }
}
