import "server-only";
import type { Sql } from "@/server/db";

/**
 * The notes workspace: every note a student has written, whether from a
 * lesson (with or without a highlight) or on its own. Notes are private to
 * their author; Row Level Security enforces that, and every query here also
 * names the owner.
 */

export class NoteError extends Error {
  constructor(public readonly code: "not_found" | "invalid", message: string) {
    super(message);
    this.name = "NoteError";
  }
}

export type NoteItem = {
  id: string;
  title: string;
  body: string;
  highlight: string | null;
  subjectId: string | null;
  subjectTitle: string | null;
  lessonTitle: string | null;
  lessonHref: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
};

type NoteRow = {
  id: string;
  title: string;
  body: string;
  highlight: string | null;
  subject_id: string | null;
  subject_title: string | null;
  lesson_title: string | null;
  lesson_href: string | null;
  revision: number;
  created_at: string;
  updated_at: string;
};

const NOTE_COLUMNS = `n.id, n.title, n.body, n.highlight, n.subject_id, s.title as subject_title,
  l.title as lesson_title,
  case when l.id is not null and ls.slug is not null then '/learn/' || ls.slug || '/' || l.slug end as lesson_href,
  n.revision, n.created_at::text, n.updated_at::text`;

const NOTE_FROM = `from public.study_notes n
  left join public.subjects s on s.id = n.subject_id
  left join public.lessons l on l.id = n.lesson_id
  left join public.subjects ls on ls.id = l.subject_id`;

function toItem(r: NoteRow): NoteItem {
  return {
    id: r.id, title: r.title, body: r.body, highlight: r.highlight,
    subjectId: r.subject_id, subjectTitle: r.subject_title,
    lessonTitle: r.lesson_title, lessonHref: r.lesson_href,
    revision: r.revision, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export type NoteFilter = { query?: string; subjectId?: string | null; limit?: number };

/** Escapes % and _ so a search for them matches the characters themselves. */
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function listNotes(sql: Sql, userId: string, filter: NoteFilter = {}): Promise<NoteItem[]> {
  const params: unknown[] = [userId];
  const where = ["n.user_id = $1"];
  const q = filter.query?.trim();
  if (q) {
    params.push(likePattern(q));
    const i = params.length;
    where.push(`(n.title ilike $${i} or n.body ilike $${i} or coalesce(n.highlight, '') ilike $${i} or coalesce(l.title, '') ilike $${i})`);
  }
  if (filter.subjectId) {
    params.push(filter.subjectId);
    where.push(`n.subject_id = $${params.length}`);
  }
  params.push(Math.min(Math.max(filter.limit ?? 200, 1), 1000));
  const rows = await sql.query<NoteRow>(
    `select ${NOTE_COLUMNS} ${NOTE_FROM} where ${where.join(" and ")} order by n.updated_at desc limit $${params.length}`,
    params,
  );
  return rows.map(toItem);
}

/** Subjects the student has notes in, with counts, for the filter. */
export async function noteSubjects(sql: Sql, userId: string): Promise<{ id: string; title: string; count: number }[]> {
  return sql.query(
    `select s.id, s.title, count(*)::int as count
     from public.study_notes n join public.subjects s on s.id = n.subject_id
     where n.user_id = $1 group by s.id, s.title order by s.title`,
    [userId],
  );
}

export type NoteInput = { title: string; body: string; subjectId: string | null };

async function checkSubject(sql: Sql, subjectId: string | null): Promise<void> {
  if (!subjectId) return;
  const [row] = await sql.query("select 1 from public.subjects where id = $1", [subjectId]);
  if (!row) throw new NoteError("invalid", "That subject is not available.");
}

export async function createNote(sql: Sql, userId: string, input: NoteInput): Promise<string> {
  await checkSubject(sql, input.subjectId);
  const [row] = await sql.query<{ id: string }>(
    "insert into public.study_notes (user_id, subject_id, title, body) values ($1, $2, $3, $4) returning id",
    [userId, input.subjectId, input.title, input.body],
  );
  await sql.query("insert into public.activity_log (user_id, kind, subject_id, ref_id) values ($1, 'note', $2, $3)", [userId, input.subjectId, row!.id]);
  return row!.id;
}

/**
 * Saves a note. `expectedRevision` guards against two tabs overwriting each
 * other: if the note changed since it was opened, nothing is saved.
 */
export async function updateNote(
  sql: Sql,
  userId: string,
  noteId: string,
  input: NoteInput,
  expectedRevision?: number,
): Promise<number> {
  await checkSubject(sql, input.subjectId);
  const [current] = await sql.query<{ revision: number; lesson_id: string | null; subject_id: string | null }>(
    "select revision, lesson_id, subject_id from public.study_notes where id = $1 and user_id = $2",
    [noteId, userId],
  );
  if (!current) throw new NoteError("not_found", "That note was not found.");
  if (expectedRevision !== undefined && current.revision !== expectedRevision) {
    throw new NoteError("invalid", "This note was changed somewhere else. Reload the page to see the latest version before saving.");
  }
  // A note made from a lesson keeps that lesson's subject.
  const subjectId = current.lesson_id ? current.subject_id : input.subjectId;
  const [row] = await sql.query<{ revision: number }>(
    `update public.study_notes set title = $3, body = $4, subject_id = $5, revision = revision + 1, updated_at = now()
     where id = $1 and user_id = $2 returning revision`,
    [noteId, userId, input.title, input.body, subjectId],
  );
  return row!.revision;
}

export async function deleteNote(sql: Sql, userId: string, noteId: string): Promise<void> {
  const rows = await sql.query("delete from public.study_notes where id = $1 and user_id = $2 returning id", [noteId, userId]);
  if (rows.length === 0) throw new NoteError("not_found", "That note was not found.");
}

/** A plain Markdown export of the given notes, for download or printing. */
export function notesToMarkdown(notes: NoteItem[], exportedAt: Date = new Date()): string {
  const lines: string[] = [
    "# My NurseAcademy notes",
    "",
    `Exported ${exportedAt.toISOString().slice(0, 10)}. ${notes.length} ${notes.length === 1 ? "note" : "notes"}.`,
    "",
  ];
  const groups = new Map<string, NoteItem[]>();
  for (const n of notes) {
    const key = n.subjectTitle ?? "No subject";
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  for (const [subject, items] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`## ${subject}`, "");
    for (const n of items) {
      lines.push(`### ${n.title || "Untitled note"}`, "");
      if (n.lessonTitle) lines.push(`Lesson: ${n.lessonTitle}`, "");
      if (n.highlight) lines.push(...n.highlight.split("\n").map((l) => `> ${l}`), "");
      if (n.body) lines.push(n.body, "");
      lines.push(`_Last edited ${n.updatedAt.slice(0, 10)}_`, "");
    }
  }
  return `${lines.join("\n").trimEnd()}\n`;
}
