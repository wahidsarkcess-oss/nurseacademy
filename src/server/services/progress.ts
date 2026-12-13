import "server-only";
import { addDays, average, dailySeries, percentage, studyStreak, todayIn } from "@/lib/stats";
import type { Sql } from "@/server/db";
import { env } from "@/server/env";
import { rankTopics, type TopicStat } from "./exams";

/**
 * The progress page. Every figure comes from the student's own records
 * (activity log, lesson progress, marked exam answers, flashcard reviews and
 * skill self-assessments), read under their access rules. Nothing is
 * estimated or filled in: with no records, values are zero or empty.
 */

export const PROGRESS_RANGES = [7, 30, 90] as const;
export type ProgressRange = (typeof PROGRESS_RANGES)[number];

export function parseRange(value: string | undefined): ProgressRange {
  const n = Number(value);
  return (PROGRESS_RANGES as readonly number[]).includes(n) ? (n as ProgressRange) : 30;
}

export type ProgressData = {
  range: ProgressRange;
  from: string;
  today: string;
  study: {
    daily: { day: string; minutes: number }[];
    totalMinutes: number;
    activeDays: number;
    streak: number;
    bySubject: { title: string; minutes: number }[];
    byKind: { kind: string; label: string; minutes: number; count: number }[];
  };
  lessons: {
    completedAllTime: number;
    completedInRange: number;
    subjects: { title: string; progress: number; completed: number; total: number }[];
  };
  exams: {
    markedInRange: number;
    average: number | null;
    best: number | null;
    trend: { label: string; date: string; percentage: number }[];
    bySubject: { topic: string; correct: number; total: number; percentage: number }[];
    weakTopics: TopicStat[];
    strongTopics: TopicStat[];
  };
  flashcards: {
    reviewsInRange: number;
    reviewDaily: { day: string; count: number }[];
    cardsStudied: number;
    known: number;
    dueNow: number;
  };
  skills: {
    tracked: number;
    practiceCount: number;
    byStatus: { status: string; label: string; count: number }[];
  };
};

const KIND_LABELS: Record<string, string> = {
  lesson_view: "Reading lessons",
  lesson_complete: "Completing lessons",
  exam_submit: "Practice exams",
  flashcard_review: "Flashcards",
  skill_practice: "Clinical skills",
  note: "Notes",
  tutor: "AI tutor",
};

const SKILL_STATUS: { status: string; label: string }[] = [
  { status: "learning", label: "Learning" },
  { status: "practising", label: "Practising" },
  { status: "self_assessed_competent", label: "Confident (self-assessed)" },
];

export async function loadProgress(sql: Sql, userId: string, range: ProgressRange, now: Date = new Date()): Promise<ProgressData> {
  const tz = env.appTimezone;
  const today = todayIn(tz, now);
  const from = addDays(today, -(range - 1));

  // Study time, from the activity log, counted in the app's time zone.
  const byDayRows = await sql.query<{ day: string; seconds: number; reviews: number }>(
    `select to_char(occurred_at at time zone $2, 'YYYY-MM-DD') as day, sum(seconds)::int as seconds,
            count(*) filter (where kind = 'flashcard_review')::int as reviews
     from public.activity_log where user_id = $1 and occurred_at > now() - interval '400 days'
     group by 1`,
    [userId, tz],
  );
  const daily = dailySeries(byDayRows, today, range);
  const inRange = byDayRows.filter((r) => r.day >= from && r.day <= today);
  const reviewsByDay = new Map(inRange.map((r) => [r.day, r.reviews]));

  const bySubject = await sql.query<{ title: string; seconds: number }>(
    `select coalesce(s.title, 'Other study') as title, sum(a.seconds)::int as seconds
     from public.activity_log a left join public.subjects s on s.id = a.subject_id
     where a.user_id = $1 and (a.occurred_at at time zone $2)::date between $3::date and $4::date
     group by 1 having sum(a.seconds) > 0 order by 2 desc limit 10`,
    [userId, tz, from, today],
  );
  const byKind = await sql.query<{ kind: string; seconds: number; count: number }>(
    `select kind, sum(seconds)::int as seconds, count(*)::int as count
     from public.activity_log
     where user_id = $1 and (occurred_at at time zone $2)::date between $3::date and $4::date
     group by kind order by 2 desc, 3 desc`,
    [userId, tz, from, today],
  );

  // Lessons.
  const [lessonCounts] = await sql.query<{ all_time: number; in_range: number }>(
    `select count(*)::int as all_time,
            count(*) filter (where (completed_at at time zone $2)::date between $3::date and $4::date)::int as in_range
     from public.lesson_progress where user_id = $1 and status = 'completed'`,
    [userId, tz, from, today],
  );
  const subjectRows = await sql.query<{ title: string; total: number; completed: number }>(
    `select s.title,
            (select count(*) from public.lessons l where l.subject_id = s.id and l.status = 'published')::int as total,
            (select count(*) from public.lesson_progress lp join public.lessons l on l.id = lp.lesson_id
               where lp.user_id = $1 and lp.subject_id = s.id and lp.status = 'completed' and l.status = 'published')::int as completed
     from public.subjects s
     where s.status = 'published'
       and (exists (select 1 from public.enrolments e where e.user_id = $1 and e.subject_id = s.id)
            or exists (select 1 from public.lesson_progress lp where lp.user_id = $1 and lp.subject_id = s.id))
     order by s.title`,
    [userId],
  );

  // Practice exams: marked attempts in the range, oldest first.
  const attempts = await sql.query<{ id: string; title: string; percentage: string; day: string }>(
    `select id, title, percentage::text, to_char(submitted_at at time zone $2, 'YYYY-MM-DD') as day
     from public.examination_attempts
     where user_id = $1 and status in ('submitted', 'expired') and percentage is not null
       and (submitted_at at time zone $2)::date between $3::date and $4::date
     order by submitted_at`,
    [userId, tz, from, today],
  );
  const percentages = attempts.map((a) => Number(a.percentage));
  const answerRows = await sql.query<{ subject: string; topic: string; correct: number; total: number }>(
    `select s.title as subject, coalesce(nullif(q.topic, ''), 'General') as topic,
            count(*) filter (where ea.is_correct)::int as correct, count(ea.score)::int as total
     from public.examination_attempts a
     join public.examination_answers ea on ea.attempt_id = a.id
     join public.questions q on q.id = ea.question_id
     join public.subjects s on s.id = q.subject_id
     where a.user_id = $1 and a.status in ('submitted', 'expired')
       and (a.submitted_at at time zone $2)::date between $3::date and $4::date
     group by s.title, coalesce(nullif(q.topic, ''), 'General')`,
    [userId, tz, from, today],
  );
  const subjectScores = new Map<string, { correct: number; total: number }>();
  for (const r of answerRows) {
    const s = subjectScores.get(r.subject) ?? { correct: 0, total: 0 };
    s.correct += r.correct;
    s.total += r.total;
    subjectScores.set(r.subject, s);
  }
  const topics = rankTopics(answerRows);

  // Flashcards.
  const [cards] = await sql.query<{ studied: number; known: number; due: number }>(
    `select count(*)::int as studied, count(*) filter (where known)::int as known,
            count(*) filter (where due_at <= now())::int as due
     from public.flashcard_reviews r
     join public.flashcards f on f.id = r.flashcard_id
     join public.flashcard_decks d on d.id = f.deck_id
     where r.user_id = $1 and (d.owner_id = $1 or (d.owner_id is null and d.status = 'published'))`,
    [userId],
  );

  // Clinical skills (the student's own self-assessment).
  const skillRows = await sql.query<{ status: string; count: number; practice: number }>(
    `select status, count(*)::int as count, sum(practice_count)::int as practice
     from public.skill_competencies where user_id = $1 group by status`,
    [userId],
  );

  return {
    range,
    from,
    today,
    study: {
      daily,
      totalMinutes: daily.reduce((a, d) => a + d.minutes, 0),
      activeDays: inRange.filter((r) => r.seconds > 0 || r.reviews > 0).length,
      streak: studyStreak(byDayRows.filter((r) => r.seconds > 0).map((r) => r.day), today),
      bySubject: bySubject.map((r) => ({ title: r.title, minutes: Math.round(r.seconds / 60) })).filter((r) => r.minutes > 0),
      byKind: byKind.map((r) => ({ kind: r.kind, label: KIND_LABELS[r.kind] ?? r.kind, minutes: Math.round(r.seconds / 60), count: r.count })),
    },
    lessons: {
      completedAllTime: lessonCounts?.all_time ?? 0,
      completedInRange: lessonCounts?.in_range ?? 0,
      subjects: subjectRows.map((s) => ({ ...s, progress: percentage(s.completed, s.total) })),
    },
    exams: {
      markedInRange: attempts.length,
      average: average(percentages),
      best: percentages.length ? Math.max(...percentages) : null,
      trend: attempts.map((a, i) => ({ label: `#${i + 1}`, date: a.day, percentage: Math.round(Number(a.percentage)) })),
      bySubject: [...subjectScores.entries()]
        .filter(([, s]) => s.total > 0)
        .map(([topic, s]) => ({ topic, ...s, percentage: Math.round((s.correct / s.total) * 100) }))
        .sort((a, b) => a.percentage - b.percentage),
      weakTopics: topics.weak,
      strongTopics: topics.strong,
    },
    flashcards: {
      reviewsInRange: inRange.reduce((a, r) => a + r.reviews, 0),
      reviewDaily: daily.map((d) => ({ day: d.day, count: reviewsByDay.get(d.day) ?? 0 })),
      cardsStudied: cards?.studied ?? 0,
      known: cards?.known ?? 0,
      dueNow: cards?.due ?? 0,
    },
    skills: {
      tracked: skillRows.reduce((a, r) => a + r.count, 0),
      practiceCount: skillRows.reduce((a, r) => a + (r.practice ?? 0), 0),
      byStatus: SKILL_STATUS.map((s) => ({ ...s, count: skillRows.find((r) => r.status === s.status)?.count ?? 0 })),
    },
  };
}
