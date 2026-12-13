import "server-only";
import type { Sql } from "@/server/db";

/**
 * Practice exams. Every query runs as the signed-in person, so Row Level
 * Security limits what they see. Attempts are created and marked only by the
 * database functions in the practice exams migration, and answer keys are
 * read only through practice_exam_review after an attempt is submitted.
 */

export type QuestionType = "single" | "multiple" | "true_false" | "short_answer" | "scenario";
export type Difficulty = "easy" | "medium" | "hard";

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: "Single best answer",
  multiple: "Multiple select",
  true_false: "True or false",
  short_answer: "Short answer",
  scenario: "Clinical scenario",
};

/** A failure the person can act on, raised by the exam database functions. */
export class ExamError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Turns "NA_PLAN: this practice exam is part of Student Pro" into a readable ExamError. */
export function toExamError(err: unknown): ExamError | null {
  const message = err instanceof Error ? err.message : String(err);
  const match = /NA_([A-Z_]+): (.+)$/m.exec(message);
  if (!match) return null;
  const text = match[2].trim();
  return new ExamError(match[1], text.charAt(0).toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? "" : "."));
}

async function callExamFunction<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw toExamError(err) ?? err;
  }
}

// ---------------------------------------------------------------------------
// Starting, answering and submitting
// ---------------------------------------------------------------------------

export type CustomExamInput = {
  subjectId: string | null;
  difficulty: Difficulty | null;
  questionCount: number;
  timeLimitMinutes: number | null;
  randomiseOptions: boolean;
  types: QuestionType[] | null;
};

export async function startExamination(sql: Sql, examinationId: string): Promise<string> {
  return callExamFunction(async () => {
    const rows = await sql.query<{ id: string }>("select public.start_practice_exam(p_examination => $1) as id", [examinationId]);
    return rows[0].id;
  });
}

export async function startCustomExam(sql: Sql, input: CustomExamInput): Promise<string> {
  return callExamFunction(async () => {
    const rows = await sql.query<{ id: string }>(
      `select public.start_practice_exam(
         p_subject => $1, p_difficulty => $2::public.difficulty_level, p_question_count => $3,
         p_time_limit_minutes => $4, p_randomise_options => $5, p_types => $6::text[]::public.question_type[]) as id`,
      [input.subjectId, input.difficulty, input.questionCount, input.timeLimitMinutes, input.randomiseOptions, input.types],
    );
    return rows[0].id;
  });
}

export type AnswerInput = {
  attemptId: string;
  questionId: string;
  selectedOptionIds: string[];
  textAnswer: string;
  flagged: boolean;
};

/**
 * Saves one answer while the attempt is open. Row Level Security refuses the
 * write once the attempt is submitted or its time (plus 30 seconds) is up.
 * Options that do not belong to the question are dropped, and single-answer
 * questions keep at most one option.
 */
export async function saveAnswer(sql: Sql, userId: string, input: AnswerInput): Promise<"saved" | "closed" | "not_found"> {
  const rows = await sql.query<{ type: QuestionType; status: string; open: boolean; option_ids: string[] }>(
    `select q.type, a.status,
            (a.status = 'in_progress'
              and (a.time_limit_seconds is null or now() <= a.started_at + make_interval(secs => a.time_limit_seconds + 30))) as open,
            array(select o.id from public.question_options o where o.question_id = q.id) as option_ids
     from public.examination_attempts a
     join public.questions q on q.id = $2 and q.id = any (a.question_ids)
     where a.id = $1 and a.user_id = $3`,
    [input.attemptId, input.questionId, userId],
  );
  const row = rows[0];
  if (!row) return "not_found";
  if (!row.open) return "closed";
  const allowed = new Set(row.option_ids);
  let selected = [...new Set(input.selectedOptionIds)].filter((id) => allowed.has(id));
  if (row.type !== "multiple") selected = selected.slice(0, 1);
  const text = row.type === "short_answer" ? input.textAnswer.slice(0, 4000) : "";
  await sql.query(
    `insert into public.examination_answers (attempt_id, question_id, selected_option_ids, text_answer, flagged, answered_at)
     values ($1, $2, $3::uuid[], $4, $5, now())
     on conflict (attempt_id, question_id) do update set
       selected_option_ids = excluded.selected_option_ids,
       text_answer = excluded.text_answer,
       flagged = excluded.flagged,
       answered_at = now()`,
    [input.attemptId, input.questionId, selected, text, input.flagged],
  );
  return "saved";
}

export async function submitAttempt(sql: Sql, attemptId: string): Promise<void> {
  await callExamFunction(() => sql.query("select public.submit_practice_exam($1)", [attemptId]));
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export type ExamListItem = {
  id: string;
  title: string;
  description: string;
  subject: string | null;
  subjectSlug: string | null;
  questionCount: number;
  available: number;
  timeLimitMinutes: number | null;
  difficulty: Difficulty | null;
  passMark: number;
  isFree: boolean;
  isSample: boolean;
  locked: boolean;
};

export type BuilderSubject = { id: string; title: string; available: number };

export type AttemptSummary = {
  id: string;
  title: string;
  status: "in_progress" | "submitted" | "expired";
  startedAt: string;
  submittedAt: string | null;
  questionCount: number;
  score: number | null;
  maxScore: number | null;
  percentage: number | null;
  passMark: number;
  timeTakenSeconds: number | null;
  timeLimitSeconds: number | null;
  timeUp: boolean;
};

export type TopicStat = { subject: string; topic: string; correct: number; total: number; percentage: number };

export type ExamHome = {
  fullAccess: boolean;
  exams: ExamListItem[];
  subjects: BuilderSubject[];
  totalAvailable: number;
  attempts: AttemptSummary[];
  stats: { marked: number; average: number | null; best: number | null; trend: { label: string; percentage: number }[] };
  weakTopics: TopicStat[];
  strongTopics: TopicStat[];
};

type AttemptRow = {
  id: string; title: string; status: AttemptSummary["status"]; started_at: string; submitted_at: string | null;
  question_count: number; score: string | null; max_score: string | null; percentage: string | null; pass_mark: number;
  time_taken_seconds: number | null; time_limit_seconds: number | null; time_up: boolean;
};

const ATTEMPT_COLUMNS = `a.id, a.title, a.status, a.started_at::text, a.submitted_at::text,
  cardinality(a.question_ids) as question_count, a.score::text, a.max_score::text, a.percentage::text,
  coalesce((a.config ->> 'pass_mark')::int, 50) as pass_mark, a.time_taken_seconds, a.time_limit_seconds,
  (a.status = 'in_progress' and a.time_limit_seconds is not null
    and now() > a.started_at + make_interval(secs => a.time_limit_seconds)) as time_up`;

function toSummary(r: AttemptRow): AttemptSummary {
  const num = (v: string | null) => (v === null ? null : Number(v));
  return {
    id: r.id,
    title: r.title,
    status: r.status,
    startedAt: r.started_at,
    submittedAt: r.submitted_at,
    questionCount: r.question_count,
    score: num(r.score),
    maxScore: num(r.max_score),
    percentage: num(r.percentage),
    passMark: r.pass_mark,
    timeTakenSeconds: r.time_taken_seconds,
    timeLimitSeconds: r.time_limit_seconds,
    timeUp: r.time_up,
  };
}

/** Weak and strong topics, from the marked answers in the person's last 20 attempts. */
export function rankTopics(rows: { subject: string; topic: string; correct: number; total: number }[]) {
  const stats = rows
    .filter((r) => r.total >= 2)
    .map((r) => ({ ...r, percentage: Math.round((r.correct / r.total) * 100) }));
  const weak = stats.filter((s) => s.percentage < 60).sort((a, b) => a.percentage - b.percentage || b.total - a.total);
  const strong = stats.filter((s) => s.percentage >= 80).sort((a, b) => b.percentage - a.percentage || b.total - a.total);
  return { weak: weak.slice(0, 5), strong: strong.slice(0, 5) };
}

export async function loadExamHome(sql: Sql, userId: string): Promise<ExamHome> {
  const [access] = await sql.query<{ full: boolean }>("select public.has_entitlement('full_exams') as full");
  const fullAccess = access.full;

  const exams = await sql.query<{
    id: string; title: string; description: string; subject: string | null; subject_slug: string | null;
    question_count: number; available: number; time_limit_minutes: number | null; difficulty: Difficulty | null;
    pass_mark: number; is_free: boolean; is_sample: boolean;
  }>(
    `select e.id, e.title, e.description, s.title as subject, s.slug as subject_slug, e.question_count,
            (select count(*) from public.questions q
             where q.status = 'published' and (e.subject_id is null or q.subject_id = e.subject_id)
               and (e.difficulty is null or q.difficulty = e.difficulty)
               and (q.is_free or (not e.is_free and $1::boolean)))::int as available,
            e.time_limit_minutes, e.difficulty, e.pass_mark, e.is_free, e.is_sample
     from public.examinations e
     left join public.subjects s on s.id = e.subject_id
     where e.status = 'published'
     order by e.is_free desc, e.subject_id is null, e.title`,
    [fullAccess],
  );

  const subjects = await sql.query<{ id: string; title: string; available: number }>(
    `select s.id, s.title, count(q.id)::int as available
     from public.subjects s
     join public.questions q on q.subject_id = s.id and q.status = 'published' and (q.is_free or $1::boolean)
     where s.status = 'published'
     group by s.id, s.title, s.sort_order
     order by s.sort_order, s.title`,
    [fullAccess],
  );

  const attempts = await sql.query<AttemptRow>(
    `select ${ATTEMPT_COLUMNS} from public.examination_attempts a
     where a.user_id = $1 order by a.started_at desc limit 50`,
    [userId],
  );
  const summaries = attempts.map(toSummary);
  const marked = summaries.filter((a) => a.status !== "in_progress" && a.percentage !== null);
  const percentages = marked.map((a) => a.percentage!);

  const topicRows = await sql.query<{ subject: string; topic: string; correct: number; total: number }>(
    `select s.title as subject, coalesce(nullif(q.topic, ''), 'General') as topic,
            count(*) filter (where ea.is_correct)::int as correct, count(ea.score)::int as total
     from (select id from public.examination_attempts
           where user_id = $1 and status in ('submitted', 'expired')
           order by submitted_at desc limit 20) recent
     join public.examination_answers ea on ea.attempt_id = recent.id
     join public.questions q on q.id = ea.question_id
     join public.subjects s on s.id = q.subject_id
     group by s.title, coalesce(nullif(q.topic, ''), 'General')`,
    [userId],
  );
  const topics = rankTopics(topicRows);

  return {
    fullAccess,
    exams: exams.map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      subject: e.subject,
      subjectSlug: e.subject_slug,
      questionCount: e.question_count,
      available: e.available,
      timeLimitMinutes: e.time_limit_minutes,
      difficulty: e.difficulty,
      passMark: e.pass_mark,
      isFree: e.is_free,
      isSample: e.is_sample,
      locked: !e.is_free && !fullAccess,
    })),
    subjects,
    totalAvailable: subjects.reduce((n, s) => n + s.available, 0),
    attempts: summaries,
    stats: {
      marked: marked.length,
      average: percentages.length ? Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length) : null,
      best: percentages.length ? Math.round(Math.max(...percentages)) : null,
      trend: marked
        .slice(0, 10)
        .reverse()
        .map((a, i) => ({ label: `#${i + 1}`, percentage: Math.round(a.percentage!) })),
    },
    weakTopics: topics.weak,
    strongTopics: topics.strong,
  };
}

export type PlayerQuestion = {
  id: string;
  number: number;
  type: QuestionType;
  difficulty: Difficulty;
  topic: string;
  subject: string;
  stem: string;
  scenario: string;
  isSample: boolean;
  options: { id: string; label: string }[];
  answer: { selectedOptionIds: string[]; textAnswer: string; flagged: boolean } | null;
};

export type PlayerAttempt = AttemptSummary & {
  isSample: boolean;
  remainingSeconds: number | null;
  questions: PlayerQuestion[];
};

type QuestionRow = {
  id: string; type: QuestionType; difficulty: Difficulty; topic: string; subject: string; stem: string; scenario: string;
  is_sample: boolean; options: { id: string; label: string }[];
  selected_option_ids: string[] | null; text_answer: string | null; flagged: boolean | null;
  is_correct: boolean | null; score: string | null; answered: boolean;
};

async function attemptQuestions(sql: Sql, attemptId: string): Promise<QuestionRow[]> {
  return sql.query<QuestionRow>(
    `select q.id, q.type, q.difficulty, q.topic, s.title as subject, q.stem, q.scenario, q.is_sample,
            coalesce((
              select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label) order by ord.n)
              from jsonb_array_elements_text(coalesce(a.option_order -> q.id::text, '[]'::jsonb)) with ordinality as ord(oid, n)
              join public.question_options o on o.id = ord.oid::uuid
            ), '[]'::jsonb) as options,
            ea.selected_option_ids, ea.text_answer, ea.flagged, ea.is_correct, ea.score::text,
            (ea.question_id is not null and (cardinality(ea.selected_option_ids) > 0 or ea.text_answer <> '')) as answered
     from public.examination_attempts a
     cross join lateral unnest(a.question_ids) with ordinality as aq(qid, n)
     join public.questions q on q.id = aq.qid
     join public.subjects s on s.id = q.subject_id
     left join public.examination_answers ea on ea.attempt_id = a.id and ea.question_id = q.id
     where a.id = $1
     order by aq.n`,
    [attemptId],
  );
}

export async function loadAttemptForPlayer(sql: Sql, attemptId: string): Promise<PlayerAttempt | null> {
  const rows = await sql.query<AttemptRow & { is_sample: boolean; remaining: number | null; user_id: string }>(
    `select ${ATTEMPT_COLUMNS}, coalesce((a.config ->> 'is_sample')::boolean, false) as is_sample, a.user_id,
            case when a.time_limit_seconds is null then null
                 else greatest(0, a.time_limit_seconds - floor(extract(epoch from now() - a.started_at)))::int end as remaining
     from public.examination_attempts a where a.id = $1 and a.user_id = auth.uid()`,
    [attemptId],
  );
  const a = rows[0];
  if (!a) return null;
  const questions = await attemptQuestions(sql, attemptId);
  return {
    ...toSummary(a),
    isSample: a.is_sample || questions.some((q) => q.is_sample),
    remainingSeconds: a.remaining,
    questions: questions.map((q, i) => ({
      id: q.id,
      number: i + 1,
      type: q.type,
      difficulty: q.difficulty,
      topic: q.topic,
      subject: q.subject,
      stem: q.stem,
      scenario: q.scenario,
      isSample: q.is_sample,
      options: q.options,
      answer: q.selected_option_ids
        ? { selectedOptionIds: q.selected_option_ids, textAnswer: q.text_answer ?? "", flagged: Boolean(q.flagged) }
        : null,
    })),
  };
}

export type ReviewQuestion = PlayerQuestion & {
  correctOptionIds: string[];
  acceptedAnswers: string[];
  explanation: string;
  isCorrect: boolean | null;
  answered: boolean;
  saved: boolean;
};

export type AttemptResult = AttemptSummary & {
  isOwn: boolean;
  isSample: boolean;
  topics: TopicStat[];
  questions: ReviewQuestion[];
};

/** A finished attempt with its answer keys. Returns null while it is still open. */
export async function loadAttemptResult(sql: Sql, userId: string, attemptId: string): Promise<AttemptResult | null> {
  const rows = await sql.query<AttemptRow & { user_id: string; is_sample: boolean; topic_breakdown: TopicStat[] }>(
    `select ${ATTEMPT_COLUMNS}, a.user_id, coalesce((a.config ->> 'is_sample')::boolean, false) as is_sample, a.topic_breakdown
     from public.examination_attempts a where a.id = $1 and a.status in ('submitted', 'expired')`,
    [attemptId],
  );
  const a = rows[0];
  if (!a) return null;
  const questions = await attemptQuestions(sql, attemptId);
  const keys = await sql.query<{ question_id: string; correct_option_ids: string[]; accepted_answers: string[]; explanation: string }>(
    "select question_id, correct_option_ids, accepted_answers, explanation from public.practice_exam_review($1)",
    [attemptId],
  );
  const keyMap = new Map(keys.map((k) => [k.question_id, k]));
  const saved = new Set(
    (await sql.query<{ question_id: string }>("select question_id from public.saved_questions where user_id = $1", [userId])).map(
      (r) => r.question_id,
    ),
  );
  const breakdown = (a.topic_breakdown ?? []).map((t) => ({
    subject: t.subject,
    topic: t.topic,
    correct: Number(t.correct),
    total: Number(t.total),
    percentage: Number(t.total) ? Math.round((Number(t.correct) / Number(t.total)) * 100) : 0,
  }));
  return {
    ...toSummary(a),
    isOwn: a.user_id === userId,
    isSample: a.is_sample || questions.some((q) => q.is_sample),
    topics: breakdown,
    questions: questions.map((q, i) => {
      const k = keyMap.get(q.id);
      return {
        id: q.id,
        number: i + 1,
        type: q.type,
        difficulty: q.difficulty,
        topic: q.topic,
        subject: q.subject,
        stem: q.stem,
        scenario: q.scenario,
        isSample: q.is_sample,
        options: q.options,
        answer: q.selected_option_ids
          ? { selectedOptionIds: q.selected_option_ids, textAnswer: q.text_answer ?? "", flagged: Boolean(q.flagged) }
          : null,
        correctOptionIds: k?.correct_option_ids ?? [],
        acceptedAnswers: k?.accepted_answers ?? [],
        explanation: k?.explanation ?? "",
        isCorrect: q.is_correct,
        answered: q.answered,
        saved: saved.has(q.id),
      };
    }),
  };
}
