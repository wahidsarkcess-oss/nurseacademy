import "server-only";
import { htmlToText, sanitizeLessonHtml } from "@/server/content/sanitize";
import type { Sql } from "@/server/db";
import type { ContentStatus, LessonInput, QuestionInput, SubjectInput } from "@/lib/validation/studio";

/**
 * The content studio: subjects, modules, lessons and the question bank.
 * Every query runs as the signed-in educator or administrator under Row Level
 * Security, so an educator only ever reaches the subjects assigned to them,
 * and only administrators can publish or archive (enforced by the database).
 */

export class StudioError extends Error {
  constructor(public readonly code: "forbidden" | "not_found" | "invalid" | "conflict", message: string) {
    super(message);
  }
}

/** Turns database refusals into messages a person can act on. */
export function toStudioError(err: unknown): StudioError | null {
  if (err instanceof StudioError) return err;
  const e = err as { code?: string; message?: string; constraint_name?: string; constraint?: string } | null;
  const constraint = e?.constraint_name ?? e?.constraint ?? "";
  if (e?.code === "42501") {
    return new StudioError("forbidden", e.message?.includes("publish") ? "Only administrators can publish or archive content." : "You don't have permission to change this.");
  }
  if (e?.code === "23505") {
    if (constraint.includes("slug") || e.message?.includes("slug")) return new StudioError("conflict", "That web address is already used. Choose a different one.");
    return new StudioError("conflict", "That already exists.");
  }
  if (e?.code === "23503" && e.message && /Archive it instead/.test(e.message)) return new StudioError("conflict", e.message);
  if (e?.code === "54000") return new StudioError("invalid", e.message ?? "Limit reached.");
  if (e?.code === "23514" || e?.code === "22P02") return new StudioError("invalid", "Some of the values aren't valid. Check the form and try again.");
  return null;
}

// ---------------------------------------------------------------------------
// Subjects

export type StudioSubject = {
  id: string;
  slug: string;
  title: string;
  category: string;
  status: ContentStatus;
  isSample: boolean;
  isFree: boolean;
  modules: number;
  lessons: number;
  published: number;
  drafts: number;
  questions: number;
};

export async function listManagedSubjects(sql: Sql): Promise<StudioSubject[]> {
  const rows = await sql.query<{
    id: string; slug: string; title: string; category: string; status: ContentStatus; is_sample: boolean; is_free: boolean;
    modules: number; lessons: number; published: number; drafts: number; questions: number;
  }>(
    `select s.id, s.slug, s.title, s.category, s.status, s.is_sample, s.is_free,
            (select count(*) from public.modules m where m.subject_id = s.id)::int as modules,
            (select count(*) from public.lessons l where l.subject_id = s.id)::int as lessons,
            (select count(*) from public.lessons l where l.subject_id = s.id and l.status = 'published')::int as published,
            (select count(*) from public.lessons l where l.subject_id = s.id and l.status in ('draft', 'review'))::int as drafts,
            (select count(*) from public.questions q where q.subject_id = s.id)::int as questions
     from public.subjects s
     where public.can_manage_subject(s.id)
     order by s.status = 'archived', s.sort_order, s.title`,
  );
  return rows.map((r) => ({
    id: r.id, slug: r.slug, title: r.title, category: r.category, status: r.status, isSample: r.is_sample, isFree: r.is_free,
    modules: r.modules, lessons: r.lessons, published: r.published, drafts: r.drafts, questions: r.questions,
  }));
}

export type StudioLessonRow = { id: string; title: string; slug: string; status: ContentStatus; isFree: boolean; isSample: boolean; updatedAt: string };
export type StudioModule = { id: string; title: string; description: string; status: ContentStatus; lessons: StudioLessonRow[] };
export type StudioSubjectDetail = SubjectInput & {
  id: string;
  status: ContentStatus;
  isSample: boolean;
  modules: StudioModule[];
};

export async function loadSubjectForEdit(sql: Sql, subjectId: string): Promise<StudioSubjectDetail | null> {
  const [s] = await sql.query<{
    id: string; slug: string; title: string; code: string; category: string; summary: string; overview: string;
    objectives: string[]; is_free: boolean; is_sample: boolean; status: ContentStatus; references: SubjectInput["references"];
  }>(
    `select id, slug, title, code, category, summary, overview, objectives, is_free, is_sample, status, "references"
     from public.subjects where id = $1 and public.can_manage_subject(id)`,
    [subjectId],
  );
  if (!s) return null;
  const modules = await sql.query<{ id: string; title: string; description: string; status: ContentStatus }>(
    "select id, title, description, status from public.modules where subject_id = $1 order by sort_order, created_at",
    [subjectId],
  );
  const lessons = await sql.query<{
    id: string; module_id: string; title: string; slug: string; status: ContentStatus; is_free: boolean; is_sample: boolean; updated_at: string;
  }>(
    `select id, module_id, title, slug, status, is_free, is_sample, updated_at::text as updated_at
     from public.lessons where subject_id = $1 order by sort_order, created_at`,
    [subjectId],
  );
  return {
    id: s.id, slug: s.slug, title: s.title, code: s.code, category: s.category, summary: s.summary, overview: s.overview,
    objectives: s.objectives, isFree: s.is_free, isSample: s.is_sample, status: s.status,
    references: normaliseReferences(s.references),
    modules: modules.map((m) => ({
      ...m,
      lessons: lessons
        .filter((l) => l.module_id === m.id)
        .map((l) => ({ id: l.id, title: l.title, slug: l.slug, status: l.status, isFree: l.is_free, isSample: l.is_sample, updatedAt: l.updated_at })),
    })),
  };
}

export function normaliseReferences(raw: unknown): SubjectInput["references"] {
  if (!Array.isArray(raw)) return [];
  return raw.map((r: Record<string, unknown>) => ({
    title: String(r.title ?? ""),
    publisher: String(r.publisher ?? ""),
    year: r.year == null ? "" : String(r.year),
    url: typeof r.url === "string" ? r.url : "",
  }));
}

export async function createSubject(sql: Sql, actorId: string, input: SubjectInput): Promise<string> {
  const [row] = await sql.query<{ id: string }>(
    `insert into public.subjects (slug, title, code, category, summary, overview, objectives, is_free, "references", status, created_by, sort_order)
     values ($1, $2, $3, $4, $5, $6, $7::text[], $8, $9::text::jsonb, 'draft', $10,
             (select coalesce(max(sort_order), 0) + 1 from public.subjects))
     returning id`,
    [input.slug, input.title, input.code, input.category, input.summary, input.overview, input.objectives, input.isFree,
      JSON.stringify(input.references), actorId],
  );
  return row.id;
}

/** Which plans include content is an administrator's decision, so only they may change `isFree`. */
export async function updateSubject(sql: Sql, subjectId: string, input: SubjectInput, canSetFree: boolean): Promise<void> {
  const rows = await sql.query<{ id: string }>(
    `update public.subjects set slug = $2, title = $3, code = $4, category = $5, summary = $6, overview = $7,
            objectives = $8::text[], is_free = case when $11 then $9 else is_free end, "references" = $10::text::jsonb, updated_at = now()
     where id = $1 returning id`,
    [subjectId, input.slug, input.title, input.code, input.category, input.summary, input.overview, input.objectives,
      input.isFree, JSON.stringify(input.references), canSetFree],
  );
  if (!rows.length) throw new StudioError("not_found", "That subject wasn't found, or you can't edit it.");
}

export async function setSubjectStatus(sql: Sql, subjectId: string, status: ContentStatus): Promise<void> {
  const rows = await sql.query<{ id: string }>(
    `update public.subjects set status = $2::public.content_status,
            archived_at = case when $2 = 'archived' then now() else null end, updated_at = now()
     where id = $1 returning id`,
    [subjectId, status],
  );
  if (!rows.length) throw new StudioError("not_found", "That subject wasn't found, or you can't edit it.");
}

/** Deleting is only for empty subjects; anything with lessons is archived instead, so student records are kept. */
export async function deleteSubject(sql: Sql, subjectId: string): Promise<void> {
  const [counts] = await sql.query<{ lessons: number; questions: number }>(
    `select (select count(*) from public.lessons where subject_id = $1)::int as lessons,
            (select count(*) from public.questions where subject_id = $1)::int as questions`,
    [subjectId],
  );
  if ((counts?.lessons ?? 0) > 0 || (counts?.questions ?? 0) > 0) {
    throw new StudioError("conflict", "This subject has lessons or questions. Archive it instead, so students' progress and results are kept.");
  }
  const rows = await sql.query<{ id: string }>("delete from public.subjects where id = $1 returning id", [subjectId]);
  if (!rows.length) throw new StudioError("forbidden", "Only administrators can delete subjects.");
}

// ---------------------------------------------------------------------------
// Modules

async function subjectOfModule(sql: Sql, moduleId: string): Promise<string> {
  const [m] = await sql.query<{ subject_id: string }>("select subject_id from public.modules where id = $1", [moduleId]);
  if (!m) throw new StudioError("not_found", "That module wasn't found, or you can't edit it.");
  return m.subject_id;
}

export async function createModule(sql: Sql, subjectId: string, input: { title: string; description: string }): Promise<string> {
  const [row] = await sql.query<{ id: string }>(
    `insert into public.modules (subject_id, title, description, status, sort_order)
     values ($1, $2, $3, 'draft', (select coalesce(max(sort_order), 0) + 1 from public.modules where subject_id = $1))
     returning id`,
    [subjectId, input.title, input.description],
  );
  return row.id;
}

export async function updateModule(sql: Sql, moduleId: string, input: { title: string; description: string }): Promise<string> {
  const rows = await sql.query<{ subject_id: string }>(
    "update public.modules set title = $2, description = $3, updated_at = now() where id = $1 returning subject_id",
    [moduleId, input.title, input.description],
  );
  if (!rows.length) throw new StudioError("not_found", "That module wasn't found, or you can't edit it.");
  return rows[0].subject_id;
}

export async function setModuleStatus(sql: Sql, moduleId: string, status: ContentStatus): Promise<string> {
  const rows = await sql.query<{ subject_id: string }>(
    "update public.modules set status = $2::public.content_status, updated_at = now() where id = $1 returning subject_id",
    [moduleId, status],
  );
  if (!rows.length) throw new StudioError("not_found", "That module wasn't found, or you can't edit it.");
  return rows[0].subject_id;
}

export async function deleteModule(sql: Sql, moduleId: string): Promise<string> {
  const subjectId = await subjectOfModule(sql, moduleId);
  const [c] = await sql.query<{ n: number }>("select count(*)::int as n from public.lessons where module_id = $1", [moduleId]);
  if ((c?.n ?? 0) > 0) throw new StudioError("conflict", "Move or delete this module's lessons first.");
  await sql.query("delete from public.modules where id = $1", [moduleId]);
  return subjectId;
}

/** Swaps a module with its neighbour. */
export async function moveModule(sql: Sql, moduleId: string, direction: "up" | "down"): Promise<string> {
  const subjectId = await subjectOfModule(sql, moduleId);
  const rows = await sql.query<{ id: string }>(
    "select id from public.modules where subject_id = $1 order by sort_order, created_at",
    [subjectId],
  );
  await reorder(sql, "modules", rows.map((r) => r.id), moduleId, direction);
  return subjectId;
}

async function reorder(sql: Sql, table: "modules" | "lessons", ids: string[], id: string, direction: "up" | "down") {
  const i = ids.indexOf(id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  // Rewrite every position so ties left by older data are resolved too.
  await sql.query(
    `update public.${table} t set sort_order = o.pos
     from unnest($1::uuid[]) with ordinality as o(id, pos) where t.id = o.id`,
    [ids],
  );
}

// ---------------------------------------------------------------------------
// Lessons

export type StudioMaterial = { id: string; title: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string };

export type StudioLessonDetail = LessonInput & {
  id: string;
  subjectId: string;
  subjectTitle: string;
  subjectSlug: string;
  status: ContentStatus;
  isSample: boolean;
  version: number;
  updatedAt: string;
  modules: { id: string; title: string }[];
  materials: StudioMaterial[];
};

export async function loadLessonForEdit(sql: Sql, lessonId: string): Promise<StudioLessonDetail | null> {
  const [l] = await sql.query<{
    id: string; subject_id: string; subject_title: string; subject_slug: string; module_id: string; slug: string; title: string;
    summary: string; estimated_minutes: number; status: ContentStatus; is_free: boolean; is_sample: boolean; version: number;
    updated_at: string; content_html: string | null; key_definitions: LessonInput["keyDefinitions"] | null;
    concepts: LessonInput["concepts"] | null; nursing_theories: LessonInput["theories"] | null;
    clinical_applications: string | null; revision_notes: string | null; references: unknown;
  }>(
    `select l.id, l.subject_id, s.title as subject_title, s.slug as subject_slug, l.module_id, l.slug, l.title, l.summary,
            l.estimated_minutes, l.status, l.is_free, l.is_sample, l.version, l.updated_at::text as updated_at,
            b.content_html, b.key_definitions, b.concepts, b.nursing_theories, b.clinical_applications, b.revision_notes, b."references"
     from public.lessons l
     join public.subjects s on s.id = l.subject_id
     left join public.lesson_bodies b on b.lesson_id = l.id
     where l.id = $1 and public.can_manage_subject(l.subject_id)`,
    [lessonId],
  );
  if (!l) return null;
  const modules = await sql.query<{ id: string; title: string }>(
    "select id, title from public.modules where subject_id = $1 order by sort_order, created_at",
    [l.subject_id],
  );
  const materials = await listMaterials(sql, lessonId);
  return {
    id: l.id, subjectId: l.subject_id, subjectTitle: l.subject_title, subjectSlug: l.subject_slug, moduleId: l.module_id,
    slug: l.slug, title: l.title, summary: l.summary, estimatedMinutes: l.estimated_minutes, status: l.status,
    isFree: l.is_free, isSample: l.is_sample, version: l.version, updatedAt: l.updated_at,
    contentHtml: l.content_html ?? "",
    keyDefinitions: l.key_definitions ?? [],
    concepts: l.concepts ?? [],
    theories: l.nursing_theories ?? [],
    clinicalApplications: l.clinical_applications ?? "",
    revisionNotes: l.revision_notes ?? "",
    references: normaliseReferences(l.references),
    modules,
    materials,
  };
}

export async function createLesson(sql: Sql, actorId: string, moduleId: string, title: string, slug: string): Promise<string> {
  const subjectId = await subjectOfModule(sql, moduleId);
  const [taken] = await sql.query<{ n: number }>(
    "select count(*)::int as n from public.lessons where subject_id = $1 and (slug = $2 or slug like $2 || '-%')",
    [subjectId, slug],
  );
  const finalSlug = (taken?.n ?? 0) > 0 ? `${slug}-${(taken?.n ?? 0) + 1}` : slug;
  const [row] = await sql.query<{ id: string }>(
    `insert into public.lessons (module_id, subject_id, slug, title, status, created_by, sort_order)
     values ($1, $2, $3, $4, 'draft', $5, (select coalesce(max(sort_order), 0) + 1 from public.lessons where module_id = $1))
     returning id`,
    [moduleId, subjectId, finalSlug, title, actorId],
  );
  await sql.query(
    "insert into public.lesson_bodies (lesson_id, content_html, search_text) values ($1, '', $2)",
    [row.id, title],
  );
  return row.id;
}

/**
 * Saves a lesson's details and text. The HTML is cleaned on the server before
 * it is stored, whatever the editor sent. `expectedVersion` stops two people
 * silently overwriting each other's changes.
 */
export async function saveLesson(
  sql: Sql,
  lessonId: string,
  input: LessonInput,
  expectedVersion: number,
  canSetFree: boolean,
): Promise<{ version: number }> {
  const html = sanitizeLessonHtml(input.contentHtml);
  const searchText = [
    input.title, input.summary, htmlToText(html),
    input.keyDefinitions.map((d) => `${d.term} ${d.definition}`).join(" "),
    input.concepts.map((c) => `${c.title} ${c.body}`).join(" "),
    input.clinicalApplications, input.revisionNotes,
  ].join(" ").slice(0, 400_000);
  const rows = await sql.query<{ version: number }>(
    `update public.lessons set title = $2, slug = $3, summary = $4, estimated_minutes = $5, module_id = $6,
            is_free = case when $9 then $7 else is_free end, version = version + 1, updated_at = now()
     where id = $1 and version = $8 returning version`,
    [lessonId, input.title, input.slug, input.summary, input.estimatedMinutes, input.moduleId, input.isFree, expectedVersion, canSetFree],
  );
  if (!rows.length) {
    const [exists] = await sql.query<{ version: number }>("select version from public.lessons where id = $1", [lessonId]);
    if (!exists) throw new StudioError("not_found", "That lesson wasn't found, or you can't edit it.");
    throw new StudioError("conflict", "Someone else saved this lesson while you were editing. Copy your changes, reload the page and try again.");
  }
  await sql.query(
    `insert into public.lesson_bodies (lesson_id, content_html, key_definitions, concepts, nursing_theories,
       clinical_applications, revision_notes, "references", search_text, updated_at)
     values ($1, $2, $3::text::jsonb, $4::text::jsonb, $5::text::jsonb, $6, $7, $8::text::jsonb, $9, now())
     on conflict (lesson_id) do update set content_html = excluded.content_html, key_definitions = excluded.key_definitions,
       concepts = excluded.concepts, nursing_theories = excluded.nursing_theories,
       clinical_applications = excluded.clinical_applications, revision_notes = excluded.revision_notes,
       "references" = excluded."references", search_text = excluded.search_text, updated_at = now()`,
    [lessonId, html, JSON.stringify(input.keyDefinitions), JSON.stringify(input.concepts), JSON.stringify(input.theories),
      input.clinicalApplications, input.revisionNotes, JSON.stringify(input.references), searchText],
  );
  return { version: rows[0].version };
}

export async function setLessonStatus(sql: Sql, lessonId: string, status: ContentStatus): Promise<{ subjectId: string; firstPublish: boolean }> {
  const [before] = await sql.query<{ status: ContentStatus; subject_id: string; published_at: string | null }>(
    "select status, subject_id, published_at::text as published_at from public.lessons where id = $1",
    [lessonId],
  );
  if (!before) throw new StudioError("not_found", "That lesson wasn't found, or you can't edit it.");
  await sql.query(
    `update public.lessons set status = $2::public.content_status,
            published_at = case when $2 = 'published' then coalesce(published_at, now()) else published_at end,
            updated_at = now()
     where id = $1`,
    [lessonId, status],
  );
  return { subjectId: before.subject_id, firstPublish: status === "published" && before.published_at === null };
}

export async function deleteLesson(sql: Sql, lessonId: string): Promise<{ subjectId: string; storageKeys: string[] }> {
  const [l] = await sql.query<{ subject_id: string }>("select subject_id from public.lessons where id = $1", [lessonId]);
  if (!l) throw new StudioError("not_found", "That lesson wasn't found, or you can't edit it.");
  const keys = await sql.query<{ storage_key: string }>("select storage_key from public.lesson_materials where lesson_id = $1", [lessonId]);
  const rows = await sql.query<{ id: string }>("delete from public.lessons where id = $1 returning id", [lessonId]);
  if (!rows.length) throw new StudioError("forbidden", "You can't delete this lesson.");
  return { subjectId: l.subject_id, storageKeys: keys.map((k) => k.storage_key) };
}

export async function moveLesson(sql: Sql, lessonId: string, direction: "up" | "down"): Promise<string> {
  const [l] = await sql.query<{ module_id: string; subject_id: string }>("select module_id, subject_id from public.lessons where id = $1", [lessonId]);
  if (!l) throw new StudioError("not_found", "That lesson wasn't found, or you can't edit it.");
  const rows = await sql.query<{ id: string }>("select id from public.lessons where module_id = $1 order by sort_order, created_at", [l.module_id]);
  await reorder(sql, "lessons", rows.map((r) => r.id), lessonId, direction);
  return l.subject_id;
}

/** Everyone enrolled in a subject, for a "new lesson" notification. Runs as the system. */
export async function notifyNewLesson(sql: Sql, lessonId: string): Promise<number> {
  const rows = await sql.query<{ n: number }>(
    `with l as (
       select l.id, l.title, l.slug, s.id as subject_id, s.slug as subject_slug, s.title as subject_title
       from public.lessons l join public.subjects s on s.id = l.subject_id join public.modules m on m.id = l.module_id
       where l.id = $1 and l.status = 'published' and s.status = 'published' and m.status = 'published'
     ), ins as (
       insert into public.notifications (user_id, kind, title, body, link)
       select e.user_id, 'new_lessons', 'New lesson: ' || left(l.title, 180), 'Added to ' || l.subject_title || '.',
              '/learn/' || l.subject_slug || '/' || l.slug
       from l join public.enrolments e on e.subject_id = l.subject_id
       join public.profiles p on p.id = e.user_id
       where p.is_active and coalesce((p.notification_prefs ->> 'new_lessons')::boolean, true)
       returning 1
     )
     select count(*)::int as n from ins`,
    [lessonId],
  );
  return rows[0]?.n ?? 0;
}

// ---------------------------------------------------------------------------
// Lesson materials

export async function listMaterials(sql: Sql, lessonId: string): Promise<StudioMaterial[]> {
  const rows = await sql.query<{ id: string; title: string; file_name: string; mime_type: string; size_bytes: number; created_at: string }>(
    `select id, title, file_name, mime_type, size_bytes, created_at::text as created_at
     from public.lesson_materials where lesson_id = $1 order by created_at`,
    [lessonId],
  );
  return rows.map((r) => ({ id: r.id, title: r.title, fileName: r.file_name, mimeType: r.mime_type, sizeBytes: r.size_bytes, createdAt: r.created_at }));
}

export async function lessonSubject(sql: Sql, lessonId: string): Promise<string | null> {
  const [l] = await sql.query<{ subject_id: string }>(
    "select subject_id from public.lessons where id = $1 and public.can_manage_subject(subject_id)",
    [lessonId],
  );
  return l?.subject_id ?? null;
}

export async function addMaterial(
  sql: Sql,
  actorId: string,
  m: { id: string; lessonId: string; subjectId: string; title: string; fileName: string; mimeType: string; sizeBytes: number; storageKey: string },
): Promise<void> {
  await sql.query(
    `insert into public.lesson_materials (id, lesson_id, subject_id, title, file_name, mime_type, size_bytes, storage_key, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [m.id, m.lessonId, m.subjectId, m.title, m.fileName, m.mimeType, m.sizeBytes, m.storageKey, actorId],
  );
}

export async function removeMaterial(sql: Sql, materialId: string): Promise<{ lessonId: string; storageKey: string }> {
  const rows = await sql.query<{ lesson_id: string; storage_key: string }>(
    "delete from public.lesson_materials where id = $1 returning lesson_id, storage_key",
    [materialId],
  );
  if (!rows.length) throw new StudioError("not_found", "That file wasn't found, or you can't remove it.");
  return { lessonId: rows[0].lesson_id, storageKey: rows[0].storage_key };
}

/** A file someone may download: Row Level Security decides. */
export async function findMaterial(sql: Sql, materialId: string) {
  const [row] = await sql.query<{ file_name: string; mime_type: string; storage_key: string; size_bytes: number }>(
    "select file_name, mime_type, storage_key, size_bytes from public.lesson_materials where id = $1",
    [materialId],
  );
  return row ?? null;
}

// ---------------------------------------------------------------------------
// Question bank

export const QUESTIONS_PER_PAGE = 30;

export type StudioQuestionRow = {
  id: string;
  subject: string;
  topic: string;
  type: QuestionInput["type"];
  difficulty: QuestionInput["difficulty"];
  stem: string;
  status: ContentStatus;
  isSample: boolean;
  isFree: boolean;
  updatedAt: string;
};

export async function listQuestions(
  sql: Sql,
  filter: { subjectId?: string | null; status?: ContentStatus | null; type?: QuestionInput["type"] | null; query?: string; page?: number },
): Promise<{ questions: StudioQuestionRow[]; total: number }> {
  const where = ["public.can_manage_subject(q.subject_id)"];
  const params: unknown[] = [];
  if (filter.subjectId) {
    params.push(filter.subjectId);
    where.push(`q.subject_id = $${params.length}`);
  }
  if (filter.status) {
    params.push(filter.status);
    where.push(`q.status = $${params.length}::public.content_status`);
  }
  if (filter.type) {
    params.push(filter.type);
    where.push(`q.type = $${params.length}::public.question_type`);
  }
  if (filter.query) {
    params.push(`%${filter.query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`(q.stem ilike $${params.length} or q.topic ilike $${params.length})`);
  }
  const page = Math.max(1, filter.page ?? 1);
  const clause = where.join(" and ");
  const [count] = await sql.query<{ n: number }>(`select count(*)::int as n from public.questions q where ${clause}`, params);
  const rows = await sql.query<{
    id: string; subject: string; topic: string; type: QuestionInput["type"]; difficulty: QuestionInput["difficulty"]; stem: string;
    status: ContentStatus; is_sample: boolean; is_free: boolean; updated_at: string;
  }>(
    `select q.id, s.title as subject, q.topic, q.type, q.difficulty, q.stem, q.status, q.is_sample, q.is_free, q.updated_at::text as updated_at
     from public.questions q join public.subjects s on s.id = q.subject_id
     where ${clause}
     order by q.updated_at desc, q.id
     limit ${QUESTIONS_PER_PAGE} offset ${(page - 1) * QUESTIONS_PER_PAGE}`,
    params,
  );
  return {
    total: count?.n ?? 0,
    questions: rows.map((r) => ({
      id: r.id, subject: r.subject, topic: r.topic, type: r.type, difficulty: r.difficulty, stem: r.stem, status: r.status,
      isSample: r.is_sample, isFree: r.is_free, updatedAt: r.updated_at,
    })),
  };
}

export type StudioQuestionDetail = QuestionInput & { id: string; status: ContentStatus; isSample: boolean; usedInAttempts: number };

export async function loadQuestionForEdit(sql: Sql, questionId: string): Promise<StudioQuestionDetail | null> {
  const [q] = await sql.query<{
    id: string; subject_id: string; topic: string; type: QuestionInput["type"]; difficulty: QuestionInput["difficulty"]; stem: string;
    scenario: string; status: ContentStatus; is_sample: boolean; is_free: boolean;
    correct_option_ids: string[] | null; accepted_answers: string[] | null; explanation: string | null; used: number;
  }>(
    `select q.id, q.subject_id, q.topic, q.type, q.difficulty, q.stem, q.scenario, q.status, q.is_sample, q.is_free,
            k.correct_option_ids, k.accepted_answers, k.explanation,
            public.content_usage('question', q.id) as used
     from public.questions q left join public.question_keys k on k.question_id = q.id
     where q.id = $1 and public.can_manage_subject(q.subject_id)`,
    [questionId],
  );
  if (!q) return null;
  const options = await sql.query<{ id: string; label: string }>(
    "select id, label from public.question_options where question_id = $1 order by sort_order, id",
    [questionId],
  );
  const correct = new Set(q.correct_option_ids ?? []);
  return {
    id: q.id, subjectId: q.subject_id, topic: q.topic, type: q.type, difficulty: q.difficulty, stem: q.stem, scenario: q.scenario,
    status: q.status, isSample: q.is_sample, isFree: q.is_free, usedInAttempts: q.used,
    options: options.map((o) => ({ id: o.id, label: o.label, correct: correct.has(o.id) })),
    acceptedAnswers: q.accepted_answers ?? [],
    explanation: q.explanation ?? "",
  };
}

/**
 * Creates or updates a question, its options and its answer key together.
 * Existing options keep their ids, so past exam answers still line up with
 * the options a student picked.
 */
export async function saveQuestion(
  sql: Sql,
  actorId: string,
  questionId: string | null,
  input: QuestionInput,
  canSetFree: boolean,
): Promise<string> {
  let id = questionId;
  if (id) {
    const rows = await sql.query<{ id: string }>(
      `update public.questions set subject_id = $2, topic = $3, type = $4::public.question_type,
              difficulty = $5::public.difficulty_level, stem = $6, scenario = $7,
              is_free = case when $9 then $8 else is_free end, updated_at = now()
       where id = $1 returning id`,
      [id, input.subjectId, input.topic, input.type, input.difficulty, input.stem, input.scenario, input.isFree, canSetFree],
    );
    if (!rows.length) throw new StudioError("not_found", "That question wasn't found, or you can't edit it.");
  } else {
    const [row] = await sql.query<{ id: string }>(
      `insert into public.questions (subject_id, topic, type, difficulty, stem, scenario, is_free, status, created_by)
       values ($1, $2, $3::public.question_type, $4::public.difficulty_level, $5, $6, $7, 'draft', $8) returning id`,
      [input.subjectId, input.topic, input.type, input.difficulty, input.stem, input.scenario, canSetFree && input.isFree, actorId],
    );
    id = row.id;
  }

  const options = input.type === "short_answer" ? [] : input.options;
  const existing = await sql.query<{ id: string }>("select id from public.question_options where question_id = $1", [id]);
  const existingIds = new Set(existing.map((o) => o.id));
  const keep = new Set(options.filter((o) => o.id && existingIds.has(o.id)).map((o) => o.id!));
  const removed = existing.filter((o) => !keep.has(o.id)).map((o) => o.id);
  if (removed.length) await sql.query("delete from public.question_options where id = any($1::uuid[])", [removed]);

  const correctIds: string[] = [];
  for (const [i, o] of options.entries()) {
    let optionId = o.id && keep.has(o.id) ? o.id : null;
    if (optionId) {
      await sql.query("update public.question_options set label = $2, sort_order = $3 where id = $1", [optionId, o.label, i]);
    } else {
      const [row] = await sql.query<{ id: string }>(
        "insert into public.question_options (question_id, label, sort_order) values ($1, $2, $3) returning id",
        [id, o.label, i],
      );
      optionId = row.id;
    }
    if (o.correct) correctIds.push(optionId);
  }

  await sql.query(
    `insert into public.question_keys (question_id, correct_option_ids, accepted_answers, explanation, updated_at)
     values ($1, $2::uuid[], $3::text[], $4, now())
     on conflict (question_id) do update set correct_option_ids = excluded.correct_option_ids,
       accepted_answers = excluded.accepted_answers, explanation = excluded.explanation, updated_at = now()`,
    [id, correctIds, input.type === "short_answer" ? input.acceptedAnswers : [], input.explanation],
  );
  return id!;
}

export async function setQuestionStatus(sql: Sql, questionId: string, status: ContentStatus): Promise<void> {
  const rows = await sql.query<{ id: string }>(
    "update public.questions set status = $2::public.content_status, updated_at = now() where id = $1 returning id",
    [questionId, status],
  );
  if (!rows.length) throw new StudioError("not_found", "That question wasn't found, or you can't edit it.");
}

/** Questions already used in an exam are archived, never deleted (the database refuses), so results stay reviewable. */
export async function deleteQuestion(sql: Sql, questionId: string): Promise<void> {
  const rows = await sql.query<{ id: string }>("delete from public.questions where id = $1 returning id", [questionId]);
  if (!rows.length) throw new StudioError("not_found", "That question wasn't found, or you can't delete it.");
}
