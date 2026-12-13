"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";
import { createNote, deleteNote, NoteError, updateNote } from "@/server/services/notes";

const noteSchema = z
  .object({
    title: z.string().trim().max(200, "Keep the title under 200 characters."),
    body: z.string().trim().max(20000, "Keep the note under 20,000 characters."),
    subjectId: z.uuid().nullable(),
  })
  .refine((v) => v.title.length > 0 || v.body.length > 0, { message: "Write a title or some text.", path: ["body"] });

function failure(err: unknown, fallback: string): { ok: false; error: string } {
  if (err instanceof NoteError) return { ok: false, error: err.message };
  console.error(fallback, err);
  return { ok: false, error: fallback };
}

export async function createNoteAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the note.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await rateLimit(`note:${user.id}`, 60, 60))) return { ok: false, error: "You are saving notes very quickly. Wait a minute and try again." };
  try {
    const id = await asCurrentUser((sql) => createNote(sql, user.id, parsed.data));
    revalidatePath("/notes");
    return { ok: true, message: "Note saved.", data: { id } };
  } catch (err) {
    return failure(err, "The note could not be saved. Please try again.");
  }
}

export async function saveNoteAction(input: unknown): Promise<ActionResult<{ revision: number }>> {
  const user = await requireUser();
  const parsed = z
    .object({ id: z.uuid(), revision: z.number().int().min(1) })
    .and(noteSchema)
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the note.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await rateLimit(`note:${user.id}`, 60, 60))) return { ok: false, error: "You are saving notes very quickly. Wait a minute and try again." };
  try {
    const { id, revision, ...input2 } = parsed.data;
    const next = await asCurrentUser((sql) => updateNote(sql, user.id, id, input2, revision));
    revalidatePath("/notes");
    revalidatePath("/learn", "layout");
    return { ok: true, message: "Note saved.", data: { revision: next } };
  } catch (err) {
    return failure(err, "The note could not be saved. Please try again.");
  }
}

export async function deleteNoteAction(noteId: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(noteId);
  if (!parsed.success) return { ok: false, error: "That note was not found." };
  try {
    await asCurrentUser((sql) => deleteNote(sql, user.id, parsed.data));
    revalidatePath("/notes");
    revalidatePath("/learn", "layout");
    return { ok: true, message: "Note deleted." };
  } catch (err) {
    return failure(err, "The note could not be deleted. Please try again.");
  }
}

/** Removes one of the student's own bookmarks from the notes workspace. */
export async function removeBookmarkAction(bookmarkId: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = z.uuid().safeParse(bookmarkId);
  if (!parsed.success) return { ok: false, error: "That bookmark was not found." };
  try {
    const rows = await asCurrentUser((sql) =>
      sql.query("delete from public.bookmarks where id = $1 and user_id = $2 returning id", [parsed.data, user.id]),
    );
    if (rows.length === 0) return { ok: false, error: "That bookmark was not found." };
    revalidatePath("/notes");
    revalidatePath("/learn", "layout");
    return { ok: true, message: "Bookmark removed." };
  } catch (err) {
    return failure(err, "The bookmark could not be removed. Please try again.");
  }
}
