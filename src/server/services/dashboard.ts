import "server-only";
import { average, dailySeries, percentage, studyStreak, todayIn } from "@/lib/stats";
import type { Sql } from "@/server/db";
import { env } from "@/server/env";

/**
 * Everything on the student dashboard, read from the database under the
 * student's own access rules. No figure is invented: when there is no data
 * yet, the value is zero or null and the page shows an empty state.
 */
export type DashboardData = {
  enrolledSubjects: {
    id: string;
    slug: string;
    title: string;
    code: string;
    isSample: boolean;
    totalLessons: number;
    completedLessons: number;
    progress: number;
  }[];
  lessonsCompleted: number;
  overallProgress: number;
  totalLessonsInEnrolled: number;
  exams: { attempts: number; averagePercentage: number | null; best: number | null };
  recentResults: { id: string; title: string; percentage: number; submittedAt: string }[];
  streak: number;
  weekly: { day: string; minutes: number }[];
  weeklyMinutes: number;
  recentlyViewed: { lessonId: string; lessonSlug: string; lessonTitle: string; subjectSlug: string; subjectTitle: string; progress: number; status: string; lastViewedAt: string }[];
  continueLearning: DashboardData["recentlyViewed"][number] | null;
  tasks: { id: string; title: string; dueOn: string | null; subjectTitle: string | null; overdue: boolean }[];
  recommended: { lessonId: string; lessonSlug: string; lessonTitle: string; subjectSlug: string; subjectTitle: string; estimatedMinutes: number; locked: boolean }[];
  subjectOptions: { id: string; title: string }[];
  today: string;
};

export async function loadDashboard(sql: Sql, userId: string): Promise<DashboardData> {
  const tz = env.appTimezone;
  const today = todayIn(tz);

  const enrolled = await sql.query<{
    id: string; slug: string; title: string; code: string; is_sample: boolean; total: number; completed: number;
  }>(
    `select s.id, s.slug, s.title, s.code, s.is_sample,
            (select count(*) from public.lessons l where l.subject_id = s.id and l.status = 'published')::int as total,
            (select count(*) from public.lesson_progress lp join public.lessons l on l.id = lp.lesson_id
               where lp.user_id = $1 and lp.subject_id = s.id and lp.status = 'completed' and l.status = 'published')::int as completed
     from public.enrolments e join public.subjects s on s.id = e.subject_id
     where e.user_id = $1 and s.status = 'published'
     order by e.enrolled_at, s.sort_order`,
    [userId],
  );
  const enrolledSubjects = enrolled.map((s) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    code: s.code,
    isSample: s.is_sample,
    totalLessons: s.total,
    completedLessons: s.completed,
    progress: percentage(s.completed, s.total),
  }));
  const totalLessonsInEnrolled = enrolledSubjects.reduce((a, s) => a + s.totalLessons, 0);
  const completedInEnrolled = enrolledSubjects.reduce((a, s) => a + s.completedLessons, 0);

  const [{ completed: lessonsCompleted }] = await sql.query<{ completed: number }>(
    "select count(*)::int as completed from public.lesson_progress where user_id = $1 and status = 'completed'",
    [userId],
  );

  const attempts = await sql.query<{ id: string; title: string; percentage: number; submitted_at: string }>(
    `select id, title, percentage, submitted_at::text from public.examination_attempts
     where user_id = $1 and status in ('submitted', 'expired') and percentage is not null order by submitted_at desc`,
    [userId],
  );
  const percentages = attempts.map((a) => Number(a.percentage));

  const activity = await sql.query<{ day: string; seconds: number }>(
    `select to_char(occurred_at at time zone $2, 'YYYY-MM-DD') as day, sum(seconds)::int as seconds
     from public.activity_log where user_id = $1 and occurred_at > now() - interval '400 days'
     group by 1`,
    [userId, tz],
  );
  const weekly = dailySeries(activity, today, 7);

  const viewed = await sql.query<{
    lesson_id: string; lesson_slug: string; lesson_title: string; subject_slug: string; subject_title: string;
    progress_pct: number; status: string; last_viewed_at: string;
  }>(
    `select l.id as lesson_id, l.slug as lesson_slug, l.title as lesson_title, s.slug as subject_slug, s.title as subject_title,
            lp.progress_pct, lp.status::text, lp.last_viewed_at::text
     from public.lesson_progress lp
     join public.lessons l on l.id = lp.lesson_id and l.status = 'published'
     join public.subjects s on s.id = lp.subject_id
     where lp.user_id = $1 order by lp.last_viewed_at desc limit 5`,
    [userId],
  );
  const recentlyViewed = viewed.map((v) => ({
    lessonId: v.lesson_id,
    lessonSlug: v.lesson_slug,
    lessonTitle: v.lesson_title,
    subjectSlug: v.subject_slug,
    subjectTitle: v.subject_title,
    progress: v.progress_pct,
    status: v.status,
    lastViewedAt: v.last_viewed_at,
  }));

  const tasks = await sql.query<{ id: string; title: string; due_on: string | null; subject_title: string | null; overdue: boolean }>(
    `select t.id, t.title, t.due_on::text, s.title as subject_title, (t.due_on is not null and t.due_on < $2::date) as overdue
     from public.study_tasks t left join public.subjects s on s.id = t.subject_id
     where t.user_id = $1 and t.done_at is null
     order by t.due_on nulls last, t.created_at limit 8`,
    [userId, today],
  );

  // Next lessons the student has not started, in course order, from enrolled subjects.
  const recommended = await sql.query<{
    lesson_id: string; lesson_slug: string; lesson_title: string; subject_slug: string; subject_title: string;
    estimated_minutes: number; locked: boolean;
  }>(
    `select distinct on (s.id) l.id as lesson_id, l.slug as lesson_slug, l.title as lesson_title,
            s.slug as subject_slug, s.title as subject_title, l.estimated_minutes,
            not exists (select 1 from public.lesson_bodies b where b.lesson_id = l.id) as locked
     from public.enrolments e
     join public.subjects s on s.id = e.subject_id and s.status = 'published'
     join public.lessons l on l.subject_id = s.id and l.status = 'published'
     join public.modules m on m.id = l.module_id
     where e.user_id = $1
       and not exists (select 1 from public.lesson_progress lp where lp.user_id = $1 and lp.lesson_id = l.id)
     order by s.id, m.sort_order, l.sort_order
     limit 6`,
    [userId],
  );

  const subjectOptions = await sql.query<{ id: string; title: string }>(
    "select id, title from public.subjects where status = 'published' order by title",
  );

  return {
    enrolledSubjects,
    lessonsCompleted,
    overallProgress: percentage(completedInEnrolled, totalLessonsInEnrolled),
    totalLessonsInEnrolled,
    exams: {
      attempts: attempts.length,
      averagePercentage: average(percentages),
      best: percentages.length ? Math.max(...percentages) : null,
    },
    recentResults: attempts.slice(0, 5).map((a) => ({ id: a.id, title: a.title, percentage: Number(a.percentage), submittedAt: a.submitted_at })),
    streak: studyStreak(activity.filter((a) => a.seconds > 0).map((a) => a.day), today),
    weekly,
    weeklyMinutes: weekly.reduce((a, d) => a + d.minutes, 0),
    recentlyViewed,
    continueLearning: recentlyViewed.find((v) => v.status !== "completed") ?? null,
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, dueOn: t.due_on, subjectTitle: t.subject_title, overdue: t.overdue })),
    recommended: recommended
      .map((r) => ({
        lessonId: r.lesson_id,
        lessonSlug: r.lesson_slug,
        lessonTitle: r.lesson_title,
        subjectSlug: r.subject_slug,
        subjectTitle: r.subject_title,
        estimatedMinutes: r.estimated_minutes,
        locked: r.locked,
      }))
      .slice(0, 4),
    subjectOptions,
    today,
  };
}

export type StaffOverview = {
  role: "educator" | "admin";
  subjects: { id: string; slug: string; title: string; code: string; students: number; lessons: number; drafts: number }[];
  people: { role: string; count: number }[] | null;
  totals: { subjects: number; lessons: number; drafts: number } | null;
};

/**
 * What an educator or administrator sees first. Educators see only the
 * subjects assigned to them; administrators also see platform totals.
 * Access rules decide which rows are visible.
 */
export async function loadStaffOverview(sql: Sql, userId: string, role: "educator" | "admin"): Promise<StaffOverview> {
  const subjects = await sql.query<{ id: string; slug: string; title: string; code: string; students: number; lessons: number; drafts: number }>(
    `select s.id, s.slug, s.title, s.code,
            (select count(*) from public.enrolments e where e.subject_id = s.id)::int as students,
            (select count(*) from public.lessons l where l.subject_id = s.id and l.status = 'published')::int as lessons,
            (select count(*) from public.lessons l where l.subject_id = s.id and l.status in ('draft', 'review'))::int as drafts
     from public.subjects s
     where ($2 = 'admin' or exists (select 1 from public.subject_educators se where se.subject_id = s.id and se.educator_id = $1))
     order by s.title`,
    [userId, role],
  );
  if (role === "educator") return { role, subjects, people: null, totals: null };
  const people = await sql.query<{ role: string; count: number }>(
    "select role::text, count(*)::int as count from public.profiles where is_active group by role order by role",
  );
  return {
    role,
    subjects,
    people,
    totals: {
      subjects: subjects.length,
      lessons: subjects.reduce((a, s) => a + s.lessons, 0),
      drafts: subjects.reduce((a, s) => a + s.drafts, 0),
    },
  };
}
