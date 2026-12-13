import "server-only";
import { sanitizeLessonHtml, tableOfContents, type TocEntry } from "@/server/content/sanitize";
import type { Sql } from "@/server/db";

/**
 * Reads for the learning centre. Every query runs as the signed-in person,
 * so Row Level Security decides which subjects, lessons and lesson bodies
 * they can see. A lesson whose body is not returned is locked for them.
 */

export type CatalogueSubject = {
  id: string;
  slug: string;
  title: string;
  code: string;
  category: string;
  summary: string;
  icon: string;
  isSample: boolean;
  isFree: boolean;
  programmeId: string | null;
  programme: string | null;
  levelOrdinal: number | null;
  level: string | null;
  semester: string | null;
  lessons: number;
  completed: number;
  enrolled: boolean;
};

export async function loadCatalogue(sql: Sql, userId: string): Promise<CatalogueSubject[]> {
  const rows = await sql.query<{
    id: string; slug: string; title: string; code: string; category: string; summary: string; icon: string;
    is_sample: boolean; is_free: boolean; programme_id: string | null; programme: string | null; level_ordinal: number | null;
    level: string | null; semester: string | null; lessons: number; completed: number; enrolled: boolean;
  }>(
    `select s.id, s.slug, s.title, s.code, s.category, s.summary, s.icon, s.is_sample, s.is_free,
            p.id as programme_id, p.name as programme, al.ordinal as level_ordinal, al.name as level, se.name as semester,
            (select count(*) from public.lessons l where l.subject_id = s.id and l.status = 'published')::int as lessons,
            (select count(*) from public.lesson_progress lp where lp.user_id = $1 and lp.subject_id = s.id and lp.status = 'completed')::int as completed,
            exists (select 1 from public.enrolments e where e.user_id = $1 and e.subject_id = s.id) as enrolled
     from public.subjects s
     left join public.semesters se on se.id = s.semester_id
     left join public.academic_levels al on al.id = se.academic_level_id
     left join public.programmes p on p.id = al.programme_id
     where s.status = 'published'
     order by al.ordinal nulls last, se.ordinal nulls last, s.sort_order, s.title`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    code: r.code,
    category: r.category,
    summary: r.summary,
    icon: r.icon,
    isSample: r.is_sample,
    isFree: r.is_free,
    programmeId: r.programme_id,
    programme: r.programme,
    levelOrdinal: r.level_ordinal,
    level: r.level,
    semester: r.semester,
    lessons: r.lessons,
    completed: r.completed,
    enrolled: r.enrolled,
  }));
}

export type SubjectLesson = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  isFree: boolean;
  isSample: boolean;
  locked: boolean;
  status: string | null;
  progress: number;
};

export type SubjectDetail = {
  id: string;
  slug: string;
  title: string;
  code: string;
  category: string;
  summary: string;
  overview: string;
  objectives: string[];
  isSample: boolean;
  programme: string | null;
  curriculumVerified: boolean;
  level: string | null;
  semester: string | null;
  references: { title: string; publisher?: string; url?: string }[];
  related: { slug: string; title: string }[];
  modules: { id: string; title: string; description: string; lessons: SubjectLesson[] }[];
  enrolled: boolean;
  bookmarked: boolean;
  totalLessons: number;
  completedLessons: number;
};

export async function loadSubject(sql: Sql, userId: string, slug: string): Promise<SubjectDetail | null> {
  const [s] = await sql.query<{
    id: string; slug: string; title: string; code: string; category: string; summary: string; overview: string; objectives: string[];
    is_sample: boolean; programme: string | null; curriculum_verified: boolean | null; level: string | null; semester: string | null;
    references: SubjectDetail["references"]; related_slugs: string[]; enrolled: boolean; bookmarked: boolean;
  }>(
    `select s.id, s.slug, s.title, s.code, s.category, s.summary, s.overview, s.objectives, s.is_sample,
            p.name as programme, p.curriculum_verified, al.name as level, se.name as semester, s."references", s.related_slugs,
            exists (select 1 from public.enrolments e where e.user_id = $1 and e.subject_id = s.id) as enrolled,
            exists (select 1 from public.bookmarks b where b.user_id = $1 and b.kind = 'subject' and b.ref_id = s.id) as bookmarked
     from public.subjects s
     left join public.semesters se on se.id = s.semester_id
     left join public.academic_levels al on al.id = se.academic_level_id
     left join public.programmes p on p.id = al.programme_id
     where s.slug = $2`,
    [userId, slug],
  );
  if (!s) return null;

  const modules = await sql.query<{ id: string; title: string; description: string }>(
    "select id, title, description from public.modules where subject_id = $1 and status = 'published' order by sort_order, title",
    [s.id],
  );
  const lessons = await sql.query<{
    id: string; module_id: string; slug: string; title: string; summary: string; estimated_minutes: number; is_free: boolean;
    is_sample: boolean; locked: boolean; status: string | null; progress_pct: number | null;
  }>(
    `select l.id, l.module_id, l.slug, l.title, l.summary, l.estimated_minutes, l.is_free, l.is_sample,
            not exists (select 1 from public.lesson_bodies b where b.lesson_id = l.id) as locked,
            lp.status::text as status, lp.progress_pct
     from public.lessons l
     left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = $2
     where l.subject_id = $1 and l.status = 'published'
     order by l.sort_order, l.title`,
    [s.id, userId],
  );
  const related = s.related_slugs.length
    ? await sql.query<{ slug: string; title: string }>(
        "select slug, title from public.subjects where slug = any($1::text[]) and status = 'published' order by title",
        [s.related_slugs],
      )
    : [];

  const moduleList = modules.map((m) => ({
    ...m,
    lessons: lessons
      .filter((l) => l.module_id === m.id)
      .map((l) => ({
        id: l.id,
        slug: l.slug,
        title: l.title,
        summary: l.summary,
        minutes: l.estimated_minutes,
        isFree: l.is_free,
        isSample: l.is_sample,
        locked: l.locked,
        status: l.status,
        progress: l.progress_pct ?? 0,
      })),
  }));

  return {
    id: s.id,
    slug: s.slug,
    title: s.title,
    code: s.code,
    category: s.category,
    summary: s.summary,
    overview: s.overview,
    objectives: s.objectives,
    isSample: s.is_sample,
    programme: s.programme,
    curriculumVerified: Boolean(s.curriculum_verified),
    level: s.level,
    semester: s.semester,
    references: Array.isArray(s.references) ? s.references : [],
    related,
    modules: moduleList,
    enrolled: s.enrolled,
    bookmarked: s.bookmarked,
    totalLessons: lessons.length,
    completedLessons: lessons.filter((l) => l.status === "completed").length,
  };
}

export type LessonDetail = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  isSample: boolean;
  isFree: boolean;
  version: number;
  updatedAt: string;
  subject: { id: string; slug: string; title: string };
  module: { title: string };
  locked: boolean;
  body: {
    html: string;
    toc: TocEntry[];
    keyDefinitions: { term: string; definition: string }[];
    concepts: { title: string; body: string }[];
    theories: { name: string; summary: string }[];
    clinicalApplications: string;
    revisionNotes: string;
    references: { title: string; publisher?: string; url?: string }[];
  } | null;
  /** Files an educator attached to the lesson. Row-level security hides them from students who can't read the lesson. */
  files: { id: string; title: string; mimeType: string; sizeBytes: number }[];
  activities: { id: string; kind: string; title: string; body: string }[];
  progress: { status: string; progressPct: number; timeSpentSeconds: number } | null;
  bookmarked: boolean;
  notes: { id: string; title: string; body: string; highlight: string | null; updatedAt: string }[];
  prev: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
};

export async function loadLesson(sql: Sql, userId: string, subjectSlug: string, lessonSlug: string): Promise<LessonDetail | null> {
  const [l] = await sql.query<{
    id: string; slug: string; title: string; summary: string; estimated_minutes: number; is_sample: boolean; is_free: boolean;
    version: number; updated_at: string; subject_id: string; subject_slug: string; subject_title: string; module_title: string;
  }>(
    `select l.id, l.slug, l.title, l.summary, l.estimated_minutes, l.is_sample, l.is_free, l.version, l.updated_at::text,
            s.id as subject_id, s.slug as subject_slug, s.title as subject_title, m.title as module_title
     from public.lessons l join public.subjects s on s.id = l.subject_id join public.modules m on m.id = l.module_id
     where s.slug = $1 and l.slug = $2 and l.status = 'published'`,
    [subjectSlug, lessonSlug],
  );
  if (!l) return null;

  const [b] = await sql.query<{
    content_html: string; key_definitions: { term: string; definition: string }[];
    concepts: { title: string; body: string }[]; nursing_theories: { name: string; summary: string }[];
    clinical_applications: string; revision_notes: string; references: { title: string; publisher?: string; url?: string }[];
  }>(
    `select content_html, key_definitions, concepts, nursing_theories, clinical_applications, revision_notes, "references"
     from public.lesson_bodies where lesson_id = $1`,
    [l.id],
  );
  const activities = b
    ? await sql.query<{ id: string; kind: string; title: string; body: string }>(
        "select id, kind, title, body from public.learning_activities where lesson_id = $1 order by sort_order",
        [l.id],
      )
    : [];
  const [progress] = await sql.query<{ status: string; progress_pct: number; time_spent_seconds: number }>(
    "select status::text, progress_pct, time_spent_seconds from public.lesson_progress where user_id = $1 and lesson_id = $2",
    [userId, l.id],
  );
  const [{ bookmarked }] = await sql.query<{ bookmarked: boolean }>(
    "select exists (select 1 from public.bookmarks where user_id = $1 and kind = 'lesson' and ref_id = $2) as bookmarked",
    [userId, l.id],
  );
  const notes = await sql.query<{ id: string; title: string; body: string; highlight: string | null; updated_at: string }>(
    "select id, title, body, highlight, updated_at::text from public.study_notes where user_id = $1 and lesson_id = $2 order by created_at",
    [userId, l.id],
  );
  const siblings = await sql.query<{ slug: string; title: string }>(
    `select l.slug, l.title from public.lessons l join public.modules m on m.id = l.module_id
     where l.subject_id = $1 and l.status = 'published' and m.status = 'published'
     order by m.sort_order, l.sort_order, l.title`,
    [l.subject_id],
  );
  const index = siblings.findIndex((x) => x.slug === l.slug);
  const html = b ? sanitizeLessonHtml(b.content_html) : "";
  const files = b
    ? await sql.query<{ id: string; title: string; mime_type: string; size_bytes: number }>(
        "select id, title, mime_type, size_bytes from public.lesson_materials where lesson_id = $1 order by created_at",
        [l.id],
      )
    : [];

  return {
    id: l.id,
    slug: l.slug,
    title: l.title,
    summary: l.summary,
    minutes: l.estimated_minutes,
    isSample: l.is_sample,
    isFree: l.is_free,
    version: l.version,
    updatedAt: l.updated_at,
    subject: { id: l.subject_id, slug: l.subject_slug, title: l.subject_title },
    module: { title: l.module_title },
    locked: !b,
    body: b
      ? {
          html,
          toc: tableOfContents(html),
          keyDefinitions: b.key_definitions ?? [],
          concepts: b.concepts ?? [],
          theories: b.nursing_theories ?? [],
          clinicalApplications: b.clinical_applications,
          revisionNotes: b.revision_notes,
          references: b.references ?? [],
        }
      : null,
    files: files.map((f) => ({ id: f.id, title: f.title, mimeType: f.mime_type, sizeBytes: Number(f.size_bytes) })),
    activities,
    progress: progress ? { status: progress.status, progressPct: progress.progress_pct, timeSpentSeconds: progress.time_spent_seconds } : null,
    bookmarked,
    notes: notes.map((n) => ({ id: n.id, title: n.title, body: n.body, highlight: n.highlight, updatedAt: n.updated_at })),
    prev: index > 0 ? siblings[index - 1] : null,
    next: index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null,
  };
}

export type SearchResults = {
  subjects: { slug: string; title: string; summary: string }[];
  lessons: { subjectSlug: string; subjectTitle: string; slug: string; title: string; snippet: string; locked: boolean }[];
  skills: { slug: string; title: string; category: string; locked: boolean }[];
  references: { slug: string; title: string; subcategory: string; locked: boolean }[];
};

/** Searches subjects, lesson titles, the lesson text the person is allowed to read, skills and reference tables. */
export async function search(sql: Sql, query: string): Promise<SearchResults> {
  const q = query.trim().slice(0, 100);
  if (q.length < 2) return { subjects: [], lessons: [], skills: [], references: [] };
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const subjects = await sql.query<{ slug: string; title: string; summary: string }>(
    `select slug, title, summary from public.subjects
     where status = 'published' and (title ilike $1 or summary ilike $1 or code ilike $1 or category ilike $1)
     order by title limit 10`,
    [like],
  );
  const lessons = await sql.query<{
    subject_slug: string; subject_title: string; slug: string; title: string; snippet: string | null; summary: string; locked: boolean; rank: number;
  }>(
    `with body_hits as (
       select b.lesson_id,
              ts_rank(to_tsvector('english', b.search_text), websearch_to_tsquery('english', $2)) as rank,
              ts_headline('english', b.search_text, websearch_to_tsquery('english', $2),
                          'MaxWords=24, MinWords=10, StartSel=<<, StopSel=>>, MaxFragments=1') as snippet
       from public.lesson_bodies b
       where to_tsvector('english', b.search_text) @@ websearch_to_tsquery('english', $2)
     )
     select s.slug as subject_slug, s.title as subject_title, l.slug, l.title, h.snippet, l.summary,
            not exists (select 1 from public.lesson_bodies b where b.lesson_id = l.id) as locked,
            coalesce(h.rank, 0) + case when l.title ilike $1 then 1 else 0 end as rank
     from public.lessons l
     join public.subjects s on s.id = l.subject_id
     left join body_hits h on h.lesson_id = l.id
     where l.status = 'published' and (h.lesson_id is not null or l.title ilike $1 or l.summary ilike $1)
     order by rank desc, l.title limit 20`,
    [like, q],
  );
  const skills = await sql.query<{ slug: string; title: string; category: string; locked: boolean }>(
    `select slug, title, category, locked from public.skill_catalogue()
     where title ilike $1 or category ilike $1 or purpose ilike $1 order by title limit 10`,
    [like],
  );
  const references = await sql.query<{ slug: string; title: string; subcategory: string; locked: boolean }>(
    `select c.slug, c.title, c.subcategory, c.locked from public.reference_catalogue() c
     left join public.medical_references r on r.id = c.id
     where c.title ilike $1 or c.subcategory ilike $1 or c.summary ilike $1 or r.entries::text ilike $1
     order by c.title limit 10`,
    [like],
  );
  return {
    subjects,
    skills,
    references,
    lessons: lessons.map((l) => ({
      subjectSlug: l.subject_slug,
      subjectTitle: l.subject_title,
      slug: l.slug,
      title: l.title,
      snippet: l.snippet ?? l.summary,
      locked: l.locked,
    })),
  };
}

export async function loadBookmarks(sql: Sql, userId: string) {
  return sql.query<{ id: string; kind: string; title: string; href: string; created_at: string }>(
    "select id, kind::text, title, href, created_at::text from public.bookmarks where user_id = $1 order by created_at desc limit 50",
    [userId],
  );
}
