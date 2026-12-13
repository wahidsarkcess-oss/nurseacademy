"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { asCurrentUser, requireUser } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";

const id = z.uuid();

/** Most reading time one save can add, so a tab left open does not inflate study time. */
const MAX_SECONDS_PER_SAVE = 300;

const progressSchema = z.object({
  lessonId: z.uuid(),
  progressPct: z.number().int().min(0).max(100),
  seconds: z.number().int().min(0).max(3600),
});

async function lessonForUser(lessonId: string) {
  const rows = await asCurrentUser((sql) =>
    sql.query<{ id: string; subject_id: string; slug: string; subject_slug: string; title: string; readable: boolean }>(
      `select l.id, l.subject_id, l.slug, s.slug as subject_slug, l.title,
              exists (select 1 from public.lesson_bodies b where b.lesson_id = l.id) as readable
       from public.lessons l join public.subjects s on s.id = l.subject_id
       where l.id = $1 and l.status = 'published'`,
      [lessonId],
    ),
  );
  return rows[0] ?? null;
}

/** Saves how far through a lesson the reader is and how long they spent. */
export async function saveLessonProgressAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = progressSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That progress update was not valid." };
  const lesson = await lessonForUser(parsed.data.lessonId);
  if (!lesson || !lesson.readable) return { ok: false, error: "That lesson is not available to you." };
  const seconds = Math.min(parsed.data.seconds, MAX_SECONDS_PER_SAVE);

  await asCurrentUser(async (sql) => {
    await sql.query(
      "insert into public.enrolments (user_id, subject_id) values ($1, $2) on conflict do nothing",
      [user.id, lesson.subject_id],
    );
    await sql.query(
      `insert into public.lesson_progress (user_id, lesson_id, subject_id, status, progress_pct, time_spent_seconds, last_viewed_at)
       values ($1, $2, $3, 'in_progress', $4, $5, now())
       on conflict (user_id, lesson_id) do update set
         progress_pct = greatest(public.lesson_progress.progress_pct, excluded.progress_pct),
         time_spent_seconds = public.lesson_progress.time_spent_seconds + excluded.time_spent_seconds,
         last_viewed_at = now(),
         updated_at = now()`,
      [user.id, lesson.id, lesson.subject_id, parsed.data.progressPct, seconds],
    );
    if (seconds > 0) {
      await sql.query(
        "insert into public.activity_log (user_id, kind, subject_id, ref_id, seconds) values ($1, 'lesson_view', $2, $3, $4)",
        [user.id, lesson.subject_id, lesson.id, seconds],
      );
    }
  });
  return { ok: true };
}

export async function markLessonCompleteAction(lessonId: unknown, complete: unknown = true): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = id.safeParse(lessonId);
  if (!parsed.success) return { ok: false, error: "That lesson was not found." };
  const lesson = await lessonForUser(parsed.data);
  if (!lesson || !lesson.readable) return { ok: false, error: "That lesson is not available to you." };

  if (complete === false) {
    await asCurrentUser((sql) =>
      sql.query(
        `update public.lesson_progress set status = 'in_progress', completed_at = null, updated_at = now()
         where user_id = $1 and lesson_id = $2`,
        [user.id, lesson.id],
      ),
    );
    revalidatePath(`/learn/${lesson.subject_slug}`);
    revalidatePath("/dashboard");
    return { ok: true, message: "Lesson marked as not complete." };
  }

  const changed = await asCurrentUser(async (sql) => {
    await sql.query("insert into public.enrolments (user_id, subject_id) values ($1, $2) on conflict do nothing", [user.id, lesson.subject_id]);
    const [before] = await sql.query<{ status: string }>(
      "select status::text from public.lesson_progress where user_id = $1 and lesson_id = $2",
      [user.id, lesson.id],
    );
    await sql.query(
      `insert into public.lesson_progress (user_id, lesson_id, subject_id, status, progress_pct, completed_at)
       values ($1, $2, $3, 'completed', 100, now())
       on conflict (user_id, lesson_id) do update set
         status = 'completed', progress_pct = 100,
         completed_at = coalesce(public.lesson_progress.completed_at, now()), updated_at = now()`,
      [user.id, lesson.id, lesson.subject_id],
    );
    const already = before?.status === "completed";
    if (!already) {
      await sql.query(
        "insert into public.activity_log (user_id, kind, subject_id, ref_id) values ($1, 'lesson_complete', $2, $3)",
        [user.id, lesson.subject_id, lesson.id],
      );
    }
    return !already;
  });
  revalidatePath(`/learn/${lesson.subject_slug}`);
  revalidatePath("/dashboard");
  return { ok: true, message: changed ? "Lesson marked as complete." : "This lesson was already complete." };
}

export async function setEnrolmentAction(subjectId: unknown, enrol: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = id.safeParse(subjectId);
  if (!parsed.success || typeof enrol !== "boolean") return { ok: false, error: "That subject was not found." };
  const rows = await asCurrentUser((sql) =>
    sql.query<{ slug: string }>("select slug from public.subjects where id = $1 and status = 'published'", [parsed.data]),
  );
  if (!rows[0]) return { ok: false, error: "That subject was not found." };
  await asCurrentUser((sql) =>
    enrol
      ? sql.query("insert into public.enrolments (user_id, subject_id) values ($1, $2) on conflict do nothing", [user.id, parsed.data])
      : sql.query("delete from public.enrolments where user_id = $1 and subject_id = $2", [user.id, parsed.data]),
  );
  revalidatePath("/learn");
  revalidatePath(`/learn/${rows[0].slug}`);
  revalidatePath("/dashboard");
  return { ok: true, message: enrol ? "Added to your subjects." : "Removed from your subjects. Your progress is kept." };
}

const bookmarkSchema = z.object({
  kind: z.enum(["lesson", "subject", "skill", "reference"]),
  refId: z.uuid(),
});

/** Adds or removes a bookmark. The title and link are read from the database, never from the browser. */
export async function toggleBookmarkAction(input: unknown): Promise<ActionResult<{ bookmarked: boolean }>> {
  const user = await requireUser();
  const parsed = bookmarkSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That bookmark was not valid." };
  const { kind, refId } = parsed.data;

  const target = await asCurrentUser(async (sql) => {
    if (kind === "lesson") {
      const [row] = await sql.query<{ title: string; href: string }>(
        `select l.title, '/learn/' || s.slug || '/' || l.slug as href
         from public.lessons l join public.subjects s on s.id = l.subject_id where l.id = $1 and l.status = 'published'`,
        [refId],
      );
      return row ?? null;
    }
    if (kind === "skill" || kind === "reference") {
      const [row] = await sql.query<{ title: string; href: string }>(
        kind === "skill"
          ? "select title, '/skills/' || slug as href from public.clinical_skills where id = $1 and status = 'published'"
          : "select title, '/references/' || slug as href from public.medical_references where id = $1 and status = 'published'",
        [refId],
      );
      return row ?? null;
    }
    const [row] = await sql.query<{ title: string; href: string }>(
      "select title, '/learn/' || slug as href from public.subjects where id = $1 and status = 'published'",
      [refId],
    );
    return row ?? null;
  });
  if (!target) return { ok: false, error: "That item was not found." };

  const removed = await asCurrentUser((sql) =>
    sql.query("delete from public.bookmarks where user_id = $1 and kind = $2::public.bookmark_kind and ref_id = $3 returning id", [user.id, kind, refId]),
  );
  if (removed.length === 0) {
    const [{ count }] = await asCurrentUser((sql) =>
      sql.query<{ count: number }>("select count(*)::int as count from public.bookmarks where user_id = $1", [user.id]),
    );
    if (count >= 500) return { ok: false, error: "You have 500 bookmarks. Remove some first." };
    await asCurrentUser((sql) =>
      sql.query(
        "insert into public.bookmarks (user_id, kind, ref_id, title, href) values ($1, $2::public.bookmark_kind, $3, $4, $5) on conflict do nothing",
        [user.id, kind, refId, target.title.slice(0, 240), target.href],
      ),
    );
  }
  revalidatePath(target.href);
  revalidatePath("/learn");
  return removed.length === 0
    ? { ok: true, message: "Bookmarked.", data: { bookmarked: true } }
    : { ok: true, message: "Bookmark removed.", data: { bookmarked: false } };
}

const noteSchema = z.object({
  lessonId: z.uuid(),
  title: z.string().trim().max(200, "Keep the title under 200 characters."),
  body: z.string().trim().max(20000, "Keep the note under 20,000 characters."),
  highlight: z.string().trim().max(2000, "Highlight a shorter passage (under 2,000 characters).").optional(),
}).refine((v) => v.body.length > 0 || (v.highlight ?? "").length > 0, { message: "Write a note or highlight some text.", path: ["body"] });

export async function addLessonNoteAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the note.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  if (!(await rateLimit(`note:${user.id}`, 60, 60))) return { ok: false, error: "You are saving notes very quickly. Wait a minute and try again." };
  const lesson = await lessonForUser(parsed.data.lessonId);
  if (!lesson || !lesson.readable) return { ok: false, error: "That lesson is not available to you." };
  const { title, body, highlight } = parsed.data;
  await asCurrentUser(async (sql) => {
    await sql.query(
      `insert into public.study_notes (user_id, subject_id, lesson_id, title, body, highlight)
       values ($1, $2, $3, $4, $5, nullif($6, ''))`,
      [user.id, lesson.subject_id, lesson.id, title || lesson.title, body, highlight ?? ""],
    );
    await sql.query("insert into public.activity_log (user_id, kind, subject_id, ref_id) values ($1, 'note', $2, $3)", [user.id, lesson.subject_id, lesson.id]);
  });
  revalidatePath(`/learn/${lesson.subject_slug}/${lesson.slug}`);
  return { ok: true, message: highlight ? "Highlight saved." : "Note saved." };
}

const noteUpdateSchema = z.object({
  id: z.uuid(),
  body: z.string().trim().max(20000, "Keep the note under 20,000 characters."),
});

export async function updateLessonNoteAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = noteUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the note.", fieldErrors: fieldErrorsFrom(parsed.error.issues) };
  const rows = await asCurrentUser((sql) =>
    sql.query<{ href: string }>(
      `update public.study_notes n set body = $3, revision = n.revision + 1, updated_at = now()
       from public.lessons l join public.subjects s on s.id = l.subject_id
       where n.id = $1 and n.user_id = $2 and l.id = n.lesson_id
       returning '/learn/' || s.slug || '/' || l.slug as href`,
      [parsed.data.id, user.id, parsed.data.body],
    ),
  );
  if (!rows[0]) return { ok: false, error: "That note was not found." };
  revalidatePath(rows[0].href);
  return { ok: true, message: "Note updated." };
}

export async function deleteLessonNoteAction(noteId: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = id.safeParse(noteId);
  if (!parsed.success) return { ok: false, error: "That note was not found." };
  const rows = await asCurrentUser((sql) =>
    sql.query<{ lesson_id: string | null }>("delete from public.study_notes where id = $1 and user_id = $2 returning lesson_id", [parsed.data, user.id]),
  );
  if (!rows[0]) return { ok: false, error: "That note was not found." };
  revalidatePath("/learn", "layout");
  return { ok: true, message: "Note deleted." };
}
