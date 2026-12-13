import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isFreeSampleQuestion, sampleExaminations, sampleQuestions } from "@/content/sample/questions";
import { sampleSubjects } from "@/content/sample/subjects";
import { seedId } from "@/server/db/ids";
import type { Driver, Sql } from "@/server/db/types";
import {
  loadAttemptForPlayer,
  loadAttemptResult,
  loadExamHome,
  saveAnswer,
  startCustomExam,
  startExamination,
  submitAttempt,
} from "@/server/services/exams";
import { ADMIN, as, createStudent, EDUCATOR, freshDb } from "../support/db";

let driver: Driver;
let student: string;
let pro: string;
let other: string;

const exam = (key: string) => seedId(`examination:${key}`);

async function keysFor(questionIds: string[]) {
  return driver.transaction((sql) =>
    sql.query<{ question_id: string; correct_option_ids: string[]; accepted_answers: string[] }>(
      "select question_id, correct_option_ids, accepted_answers from public.question_keys where question_id = any ($1::uuid[])",
      [questionIds],
    ),
  );
}

/** Answers every question in an attempt, correctly unless the question is in `wrong`. */
async function answerAll(user: string, attemptId: string, wrong = new Set<string>()) {
  const attempt = (await as(driver, user, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
  const keys = new Map((await keysFor(attempt.questions.map((q) => q.id))).map((k) => [k.question_id, k]));
  for (const q of attempt.questions) {
    const k = keys.get(q.id)!;
    const bad = wrong.has(q.id);
    const selected = bad ? q.options.filter((o) => !k.correct_option_ids.includes(o.id)).slice(0, 1).map((o) => o.id) : k.correct_option_ids;
    const text = q.type === "short_answer" ? (bad ? "something else" : `  ${k.accepted_answers[0].toUpperCase()}!! `) : "";
    const res = await as(driver, user, (sql) =>
      saveAnswer(sql, user, { attemptId, questionId: q.id, selectedOptionIds: selected, textAnswer: text, flagged: false }),
    );
    expect(res).toBe("saved");
  }
  return attempt;
}

beforeAll(async () => {
  driver = await freshDb();
  student = await createStudent(driver, "Ama Free");
  pro = await createStudent(driver, "Yaw Pro");
  other = await createStudent(driver, "Esi Other");
  await driver.transaction((sql) =>
    sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'test')", [pro]),
  );
});
afterAll(async () => driver.close());

describe("sample question bank", () => {
  it("covers all 30 subjects with well-formed, labelled practice questions", () => {
    for (const s of sampleSubjects) expect(sampleQuestions.some((q) => q.subject === s.slug), s.slug).toBe(true);
    for (const q of sampleQuestions) {
      const where = `${q.subject}: ${q.stem}`;
      expect(q.explanation.length, where).toBeGreaterThan(10);
      if (q.type === "short_answer") {
        expect(q.accepted.length, where).toBeGreaterThan(0);
        expect(q.options).toHaveLength(0);
      } else if (q.type === "multiple") {
        expect(q.correct.length, where).toBeGreaterThanOrEqual(2);
        expect(q.correct.length, where).toBeLessThan(q.options.length);
      } else {
        expect(q.correct, where).toHaveLength(1);
        expect(q.options.length, where).toBeGreaterThanOrEqual(2);
      }
      if (q.type === "true_false") expect(q.options).toEqual(["True", "False"]);
      if (q.type === "scenario") expect(q.scenario.length, where).toBeGreaterThan(20);
      expect(q.options.every((o) => !o.startsWith("*")), where).toBe(true);
    }
    for (const t of ["single", "multiple", "true_false", "short_answer", "scenario"]) {
      expect(sampleQuestions.some((q) => q.type === t), t).toBe(true);
    }
    for (const e of sampleExaminations) {
      const pool = sampleQuestions.filter((q) => (!e.subject || q.subject === e.subject) && (!e.isFree || isFreeSampleQuestion(q)));
      expect(pool.length, e.key).toBeGreaterThanOrEqual(e.questionCount);
    }
  });
});

describe("answer keys stay hidden", () => {
  it("never lets a student read answer keys, even for questions in their own attempt", async () => {
    const attemptId = await as(driver, student, (sql) => startExamination(sql, exam("ap-practice")));
    const keys = await as(driver, student, (sql) => sql.query("select * from public.question_keys"));
    expect(keys).toHaveLength(0);
    const review = await as(driver, student, (sql) => sql.query("select * from public.practice_exam_review($1)", [attemptId]));
    expect(review).toHaveLength(0);
    expect(await as(driver, student, (sql) => loadAttemptResult(sql, student, attemptId))).toBeNull();
  });

  it("sends the player no correctness information", async () => {
    const attemptId = await as(driver, student, (sql) => startExamination(sql, exam("ethics-quick")));
    const attempt = await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId));
    const json = JSON.stringify(attempt);
    expect(json).not.toMatch(/correct|explanation|accepted/i);
    expect(attempt!.questions).toHaveLength(5);
  });

  it("lets staff manage keys for their own subjects only", async () => {
    const own = await as(driver, EDUCATOR, (sql) =>
      sql.query("select count(*)::int as n from public.question_keys k join public.questions q on q.id = k.question_id"),
    );
    expect((own[0] as { n: number }).n).toBe(sampleQuestions.filter((q) => ["anatomy-and-physiology", "fundamentals-of-nursing", "pharmacology"].includes(q.subject)).length);
    const all = await as(driver, ADMIN, (sql) => sql.query("select count(*)::int as n from public.question_keys"));
    expect((all[0] as { n: number }).n).toBe(sampleQuestions.length);
  });
});

describe("starting practice exams", () => {
  it("builds an attempt from a sample exam with shuffled option order recorded", async () => {
    const attemptId = await as(driver, student, (sql) => startExamination(sql, exam("fn-timed")));
    const attempt = (await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
    expect(attempt.status).toBe("in_progress");
    expect(attempt.questions).toHaveLength(8);
    expect(attempt.timeLimitSeconds).toBe(600);
    expect(attempt.remainingSeconds).toBeGreaterThan(590);
    expect(attempt.isSample).toBe(true);
    expect(new Set(attempt.questions.map((q) => q.id)).size).toBe(8);
    for (const q of attempt.questions) {
      if (q.type !== "short_answer") expect(q.options.length).toBeGreaterThanOrEqual(2);
      if (q.type === "true_false") expect(q.options.map((o) => o.label)).toEqual(["True", "False"]);
    }
  });

  it("keeps Pro exams and Pro questions from free students", async () => {
    await expect(as(driver, student, (sql) => startExamination(sql, exam("ph-practice")))).rejects.toThrow(/Student Pro/);
    const attemptId = await as(driver, student, (sql) =>
      startCustomExam(sql, { subjectId: null, difficulty: null, questionCount: 100, timeLimitMinutes: null, randomiseOptions: true, types: null }),
    );
    const attempt = (await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
    const free = sampleQuestions.filter(isFreeSampleQuestion).length;
    expect(attempt.questions).toHaveLength(free);
    await expect(
      as(driver, student, (sql) =>
        startCustomExam(sql, { subjectId: seedId("subject:pharmacology"), difficulty: null, questionCount: 5, timeLimitMinutes: null, randomiseOptions: true, types: null }),
      ),
    ).rejects.toThrow(/No practice questions match/);
  });

  it("gives Pro students every published question and the Pro exams", async () => {
    const attemptId = await as(driver, pro, (sql) => startExamination(sql, exam("ph-practice")));
    expect(attemptId).toBeTruthy();
    const custom = await as(driver, pro, (sql) =>
      startCustomExam(sql, { subjectId: null, difficulty: "hard", questionCount: 100, timeLimitMinutes: 30, randomiseOptions: false, types: null }),
    );
    const attempt = (await as(driver, pro, (sql) => loadAttemptForPlayer(sql, custom)))!;
    expect(attempt.questions).toHaveLength(sampleQuestions.filter((q) => q.difficulty === "hard").length);
    expect(attempt.questions.every((q) => q.difficulty === "hard")).toBe(true);
  });

  it("filters by question type and rejects invalid settings", async () => {
    const id = await as(driver, pro, (sql) =>
      startCustomExam(sql, { subjectId: null, difficulty: null, questionCount: 50, timeLimitMinutes: null, randomiseOptions: true, types: ["true_false", "short_answer"] }),
    );
    const a = (await as(driver, pro, (sql) => loadAttemptForPlayer(sql, id)))!;
    expect(a.questions.every((q) => q.type === "true_false" || q.type === "short_answer")).toBe(true);
    await expect(
      as(driver, pro, (sql) =>
        startCustomExam(sql, { subjectId: null, difficulty: null, questionCount: 0, timeLimitMinutes: null, randomiseOptions: true, types: null }),
      ),
    ).rejects.toThrow(/between 1 and 100/);
    await expect(
      as(driver, pro, (sql) =>
        startCustomExam(sql, { subjectId: null, difficulty: null, questionCount: 5, timeLimitMinutes: 999, randomiseOptions: true, types: null }),
      ),
    ).rejects.toThrow(/time limit/);
  });

  it("does not let anyone create attempts directly", async () => {
    await expect(
      as(driver, student, (sql) =>
        sql.query("insert into public.examination_attempts (user_id, title, question_ids) values ($1, 'x', '{}')", [student]),
      ),
    ).rejects.toThrow();
  });
});

describe("answering, marking and review", () => {
  it("marks every question type on the server, including short answers with different case and punctuation", async () => {
    const attemptId = await as(driver, pro, (sql) =>
      startCustomExam(sql, { subjectId: seedId("subject:pharmacology"), difficulty: null, questionCount: 8, timeLimitMinutes: null, randomiseOptions: true, types: null }),
    );
    const attempt = await answerAll(pro, attemptId, new Set());
    await as(driver, pro, (sql) => submitAttempt(sql, attemptId));
    const result = (await as(driver, pro, (sql) => loadAttemptResult(sql, pro, attemptId)))!;
    expect(result.status).toBe("submitted");
    expect(result.score).toBe(8);
    expect(result.maxScore).toBe(8);
    expect(result.percentage).toBe(100);
    expect(result.questions.every((q) => q.isCorrect)).toBe(true);
    expect(result.questions.every((q) => q.explanation.length > 0)).toBe(true);
    expect(attempt.questions.some((q) => q.type === "short_answer")).toBe(true);
    expect(attempt.questions.some((q) => q.type === "multiple")).toBe(true);
  });

  it("scores wrong and unanswered questions as zero and builds a topic breakdown", async () => {
    const attemptId = await as(driver, student, (sql) => startExamination(sql, exam("ap-practice")));
    const a = (await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
    const wrong = new Set(a.questions.slice(0, 2).map((q) => q.id));
    await answerAll(student, attemptId, wrong);
    // Clear one more answer so it counts as unanswered.
    const blank = a.questions[2];
    await as(driver, student, (sql) =>
      saveAnswer(sql, student, { attemptId, questionId: blank.id, selectedOptionIds: [], textAnswer: "", flagged: true }),
    );
    await as(driver, student, (sql) => submitAttempt(sql, attemptId));
    const r = (await as(driver, student, (sql) => loadAttemptResult(sql, student, attemptId)))!;
    expect(r.score).toBe(5);
    expect(r.maxScore).toBe(8);
    expect(r.percentage).toBe(62.5);
    expect(r.questions.find((q) => q.id === blank.id)!.answered).toBe(false);
    expect(r.questions.find((q) => q.id === blank.id)!.isCorrect).toBe(false);
    expect(r.topics.reduce((n, t) => n + t.total, 0)).toBe(8);
    expect(r.topics.reduce((n, t) => n + t.correct, 0)).toBe(5);

    // Submitting again changes nothing, and answers can no longer be changed.
    await as(driver, student, (sql) => submitAttempt(sql, attemptId));
    const res = await as(driver, student, (sql) =>
      saveAnswer(sql, student, { attemptId, questionId: blank.id, selectedOptionIds: [], textAnswer: "", flagged: false }),
    );
    expect(res).toBe("closed");
    await expect(
      as(driver, student, (sql) =>
        sql.query("update public.examination_answers set selected_option_ids = '{}' where attempt_id = $1 returning 1", [attemptId]),
      ),
    ).resolves.toHaveLength(0);

    const notes = await as(driver, student, (sql) =>
      sql.query<{ title: string; link: string }>("select title, link from public.notifications where kind = 'exam_results'"),
    );
    expect(notes.some((n) => n.link === `/exams/attempts/${attemptId}`)).toBe(true);
  });

  it("drops options from other questions and keeps one option on single-answer questions", async () => {
    const attemptId = await as(driver, student, (sql) => startExamination(sql, exam("ap-practice")));
    const a = (await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
    const single = a.questions.find((q) => q.type === "single")!;
    const otherQ = a.questions.find((q) => q.id !== single.id && q.options.length)!;
    await as(driver, student, (sql) =>
      saveAnswer(sql, student, {
        attemptId, questionId: single.id, flagged: false, textAnswer: "",
        selectedOptionIds: [...single.options.map((o) => o.id), otherQ.options[0].id],
      }),
    );
    const again = (await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
    const saved = again.questions.find((q) => q.id === single.id)!.answer!.selectedOptionIds;
    expect(saved).toHaveLength(1);
    expect(single.options.map((o) => o.id)).toContain(saved[0]);
  });

  it("marks an attempt submitted after its time limit as expired, counting only answers saved in time", async () => {
    const attemptId = await as(driver, student, (sql) => startExamination(sql, exam("fn-timed")));
    await answerAll(student, attemptId);
    await driver.transaction((sql) =>
      sql.query("update public.examination_attempts set started_at = now() - interval '20 minutes' where id = $1", [attemptId]),
    );
    const a = (await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
    expect(a.timeUp).toBe(true);
    expect(a.remainingSeconds).toBe(0);
    const q = a.questions[0];
    expect(
      await as(driver, student, (sql) =>
        saveAnswer(sql, student, { attemptId, questionId: q.id, selectedOptionIds: [], textAnswer: "", flagged: false }),
      ),
    ).toBe("closed");
    await as(driver, student, (sql) => submitAttempt(sql, attemptId));
    const r = (await as(driver, student, (sql) => loadAttemptResult(sql, student, attemptId)))!;
    expect(r.status).toBe("expired");
    expect(r.timeTakenSeconds).toBe(600);
    expect(r.percentage).toBe(100);
  });

  it("keeps attempts private: other students cannot read, answer or submit them", async () => {
    const attemptId = await as(driver, student, (sql) => startExamination(sql, exam("ethics-quick")));
    const a = (await as(driver, student, (sql) => loadAttemptForPlayer(sql, attemptId)))!;
    expect(await as(driver, other, (sql) => loadAttemptForPlayer(sql, attemptId))).toBeNull();
    expect(
      await as(driver, other, (sql) =>
        saveAnswer(sql, other, { attemptId, questionId: a.questions[0].id, selectedOptionIds: [], textAnswer: "", flagged: false }),
      ),
    ).toBe("not_found");
    await expect(
      as(driver, other, (sql) =>
        sql.query(
          "insert into public.examination_answers (attempt_id, question_id) values ($1, $2)",
          [attemptId, a.questions[0].id],
        ),
      ),
    ).rejects.toThrow();
    await expect(as(driver, other, (sql) => submitAttempt(sql, attemptId))).rejects.toThrow(/not found/);
    const seen = await as(driver, other, (sql) =>
      sql.query("select id from public.examination_attempts where id = $1", [attemptId]),
    );
    expect(seen).toHaveLength(0);
  });

  it("summarises history, averages and weak topics from real attempts only", async () => {
    const fresh = await createStudent(driver, "Kwame New");
    const empty = await as(driver, fresh, (sql) => loadExamHome(sql, fresh));
    expect(empty.attempts).toHaveLength(0);
    expect(empty.stats.average).toBeNull();
    expect(empty.weakTopics).toHaveLength(0);
    expect(empty.exams.find((e) => e.title.startsWith("Pharmacology"))!.locked).toBe(true);
    expect(empty.subjects.every((s) => s.available > 0)).toBe(true);
    expect(empty.totalAvailable).toBe(sampleQuestions.filter(isFreeSampleQuestion).length);

    const home = await as(driver, student, (sql) => loadExamHome(sql, student));
    expect(home.stats.marked).toBe(2);
    expect(home.stats.best).toBe(100);
    expect(home.attempts.some((a) => a.status === "in_progress")).toBe(true);
  });
});

export type { Sql };
