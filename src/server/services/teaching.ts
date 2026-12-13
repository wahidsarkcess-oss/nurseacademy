import "server-only";
import type { Sql } from "@/server/db";
import { StudioError } from "./studio";

/**
 * What an educator sees of the students in the subjects they manage.
 * Everything is read as the signed-in person under Row Level Security, and
 * every query is limited to one subject the caller manages, so an educator
 * sees only progress in their own subjects.
 */

async function requireManaged(sql: Sql, subjectId: string): Promise<{ id: string; title: string; slug: string }> {
  const [s] = await sql.query<{ id: string; title: string; slug: string }>(
    "select id, title, slug from public.subjects where id = $1 and public.can_manage_subject(id)",
    [subjectId],
  );
  if (!s) throw new StudioError("forbidden", "You don't manage that subject.");
  return s;
}

export type SubjectStudentRow = {
  id: string; name: string; email: string; enrolledAt: string; lessonsCompleted: number; lessonsTotal: number;
  minutes: number; lastActive: string | null; exams: number; averagePct: number | null; latestPct: number | null;
};

export async function listSubjectStudents(sql: Sql, subjectId: string): Promise<{ subject: { id: string; title: string }; lessonsTotal: number; students: SubjectStudentRow[] }> {
  const subject = await requireManaged(sql, subjectId);
  const [{ total }] = await sql.query<{ total: number }>(
    "select count(*)::int as total from public.lessons where subject_id = $1 and status = 'published'",
    [subjectId],
  );
  const rows = await sql.query<{
    id: string; full_name: string; email: string; enrolled_at: string; completed: number; seconds: number; last_active: string | null;
    exams: number; average: string | null; latest: string | null;
  }>(
    `select p.id, p.full_name, p.email, e.enrolled_at::text as enrolled_at,
            (select count(*) from public.lesson_progress lp join public.lessons l on l.id = lp.lesson_id
              where lp.user_id = p.id and lp.subject_id = $1 and lp.status = 'completed' and l.status = 'published')::int as completed,
            (select coalesce(sum(lp.time_spent_seconds), 0) from public.lesson_progress lp where lp.user_id = p.id and lp.subject_id = $1)::int as seconds,
            (select max(lp.last_viewed_at)::text from public.lesson_progress lp where lp.user_id = p.id and lp.subject_id = $1) as last_active,
            (select count(*) from public.examination_attempts a
              where a.user_id = p.id and a.status = 'submitted' and a.config ->> 'subject_id' = $1::text)::int as exams,
            (select round(avg(a.percentage), 0)::text from public.examination_attempts a
              where a.user_id = p.id and a.status = 'submitted' and a.config ->> 'subject_id' = $1::text) as average,
            (select a.percentage::text from public.examination_attempts a
              where a.user_id = p.id and a.status = 'submitted' and a.config ->> 'subject_id' = $1::text
              order by a.submitted_at desc nulls last limit 1) as latest
     from public.enrolments e join public.profiles p on p.id = e.user_id
     where e.subject_id = $1 and p.role = 'student'
     order by lower(coalesce(nullif(p.full_name, ''), p.email))`,
    [subjectId],
  );
  return {
    subject: { id: subject.id, title: subject.title },
    lessonsTotal: total,
    students: rows.map((r) => ({
      id: r.id, name: r.full_name, email: r.email, enrolledAt: r.enrolled_at, lessonsCompleted: r.completed, lessonsTotal: total,
      minutes: Math.round(r.seconds / 60), lastActive: r.last_active, exams: r.exams,
      averagePct: r.average === null ? null : Number(r.average), latestPct: r.latest === null ? null : Number(r.latest),
    })),
  };
}

export type StudentInSubject = {
  subject: { id: string; title: string };
  student: { id: string; name: string; email: string; enrolledAt: string };
  lessons: { id: string; title: string; module: string; status: "not_started" | "in_progress" | "completed"; pct: number; minutes: number; lastViewed: string | null }[];
  exams: { id: string; title: string; submittedAt: string | null; percentage: number | null; passMark: number }[];
  skills: { id: string; title: string; checklistItems: number; checked: number; practiceCount: number; status: string | null; note: string }[];
};

export async function loadStudentInSubject(sql: Sql, subjectId: string, studentId: string): Promise<StudentInSubject | null> {
  const subject = await requireManaged(sql, subjectId);
  const [p] = await sql.query<{ id: string; full_name: string; email: string; enrolled_at: string }>(
    `select p.id, p.full_name, p.email, e.enrolled_at::text as enrolled_at
     from public.enrolments e join public.profiles p on p.id = e.user_id
     where e.subject_id = $1 and e.user_id = $2 and p.role = 'student'`,
    [subjectId, studentId],
  );
  if (!p) return null;
  const [lessons, exams, skills] = await Promise.all([
    sql.query<{ id: string; title: string; module: string; status: string | null; pct: number | null; seconds: number | null; last_viewed: string | null }>(
      `select l.id, l.title, m.title as module, lp.status::text as status, lp.progress_pct as pct, lp.time_spent_seconds as seconds,
              lp.last_viewed_at::text as last_viewed
       from public.lessons l join public.modules m on m.id = l.module_id
       left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = $2
       where l.subject_id = $1 and l.status = 'published'
       order by m.sort_order, l.sort_order`,
      [subjectId, studentId],
    ),
    sql.query<{ id: string; title: string; submitted_at: string | null; percentage: string | null; pass_mark: number }>(
      `select a.id, a.title, a.submitted_at::text as submitted_at, a.percentage::text as percentage,
              coalesce((a.config ->> 'pass_mark')::int, 50) as pass_mark
       from public.examination_attempts a
       where a.user_id = $2 and a.status = 'submitted' and a.config ->> 'subject_id' = $1::text
       order by a.submitted_at desc nulls last limit 50`,
      [subjectId, studentId],
    ),
    sql.query<{ id: string; title: string; items: number; checked: number | null; practice_count: number | null; status: string | null; note: string | null }>(
      `select k.id, k.title,
              (select coalesce(sum(jsonb_array_length(c.items)), 0) from public.skill_checklists c where c.skill_id = k.id)::int as items,
              (select count(*) from unnest(sc.checked_items) ci
                where exists (select 1 from public.skill_checklists c, jsonb_array_elements(c.items) it
                              where c.skill_id = k.id and it ->> 'id' = ci))::int as checked, sc.practice_count, sc.status, sc.educator_note as note
       from public.clinical_skills k
       left join public.skill_competencies sc on sc.skill_id = k.id and sc.user_id = $2
       where k.subject_id = $1 and k.status = 'published'
       order by k.title`,
      [subjectId, studentId],
    ),
  ]);
  return {
    subject: { id: subject.id, title: subject.title },
    student: { id: p.id, name: p.full_name, email: p.email, enrolledAt: p.enrolled_at },
    lessons: lessons.map((l) => ({
      id: l.id, title: l.title, module: l.module,
      status: (l.status === "completed" || l.status === "in_progress" ? l.status : "not_started") as "not_started" | "in_progress" | "completed",
      pct: l.pct ?? 0, minutes: Math.round((l.seconds ?? 0) / 60), lastViewed: l.last_viewed,
    })),
    exams: exams.map((e) => ({ id: e.id, title: e.title, submittedAt: e.submitted_at, percentage: e.percentage === null ? null : Number(e.percentage), passMark: e.pass_mark })),
    skills: skills.map((k) => ({
      id: k.id, title: k.title, checklistItems: k.items, checked: k.checked ?? 0, practiceCount: k.practice_count ?? 0, note: k.note ?? "",
      // A row made only by an educator's note isn't the student starting the skill.
      status: k.status === "learning" && !k.practice_count && !k.checked ? null : k.status,
    })),
  };
}

export async function setSkillNote(sql: Sql, studentId: string, skillId: string, note: string): Promise<void> {
  await sql.query("select public.set_skill_educator_note($1, $2, $3)", [studentId, skillId, note]);
}
