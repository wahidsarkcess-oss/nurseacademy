import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedId } from "@/server/db/ids";
import type { Driver } from "@/server/db/types";
import { loadProgress, parseRange } from "@/server/services/progress";
import { as, createStudent, freshDb } from "../support/db";

let driver: Driver;
let student: string;
let other: string;
const FUND = seedId("subject:fundamentals-of-nursing");

beforeAll(async () => {
  driver = await freshDb();
  student = await createStudent(driver, "Kofi Progress");
  other = await createStudent(driver, "Adwoa Other");
}, 120_000);

afterAll(async () => {
  await driver?.close();
});

describe("progress analytics", () => {
  it("shows zeros and empty lists when there are no records", async () => {
    const p = await as(driver, student, (sql) => loadProgress(sql, student, 30));
    expect(p.study.totalMinutes).toBe(0);
    expect(p.study.daily).toHaveLength(30);
    expect(p.study.daily.every((d) => d.minutes === 0)).toBe(true);
    expect(p.study.streak).toBe(0);
    expect(p.exams.average).toBeNull();
    expect(p.exams.trend).toHaveLength(0);
    expect(p.exams.weakTopics).toHaveLength(0);
    expect(p.flashcards.cardsStudied).toBe(0);
    expect(p.skills.tracked).toBe(0);
    expect(p.lessons.completedAllTime).toBe(0);
  });

  it("adds up only the student's own records", async () => {
    const questions = await driver.transaction((sql) =>
      sql.query<{ id: string }>(
        "select id from public.questions where subject_id = $1 and status = 'published' order by id limit 3",
        [FUND],
      ),
    );
    expect(questions.length).toBe(3);
    await driver.transaction(async (sql) => {
      for (const who of [student, other]) {
        await sql.query(
          "insert into public.activity_log (user_id, kind, subject_id, seconds) values ($1, 'lesson_view', $2, 600), ($1, 'flashcard_review', $2, 60)",
          [who, FUND],
        );
      }
      // Ten days ago: inside 30 days, outside 7.
      await sql.query(
        "insert into public.activity_log (user_id, kind, subject_id, seconds, occurred_at) values ($1, 'lesson_view', $2, 1200, now() - interval '10 days')",
        [student, FUND],
      );
      const [attempt] = await sql.query<{ id: string }>(
        `insert into public.examination_attempts (user_id, title, question_ids, status, submitted_at, score, max_score, percentage)
         values ($1, 'Test attempt', $2::uuid[], 'submitted', now(), 1, 3, 33.33) returning id`,
        [student, questions.map((q) => q.id)],
      );
      for (const [i, q] of questions.entries()) {
        await sql.query(
          "insert into public.examination_answers (attempt_id, question_id, is_correct, score) values ($1, $2, $3, $4)",
          [attempt!.id, q.id, i === 0, i === 0 ? 1 : 0],
        );
      }
      await sql.query(
        "insert into public.examination_attempts (user_id, title, question_ids, status, submitted_at, percentage) values ($1, 'Other', '{}', 'submitted', now(), 90)",
        [other],
      );
    });

    const week = await as(driver, student, (sql) => loadProgress(sql, student, 7));
    expect(week.study.totalMinutes).toBe(11);
    expect(week.study.activeDays).toBe(1);
    expect(week.study.streak).toBe(1);
    expect(week.study.bySubject).toEqual([{ title: "Fundamentals of Nursing", minutes: 11 }]);
    expect(week.flashcards.reviewsInRange).toBe(1);
    expect(week.exams.markedInRange).toBe(1);
    expect(week.exams.average).toBe(33.3);
    expect(week.exams.trend.map((t) => t.percentage)).toEqual([33]);
    expect(week.exams.bySubject[0]).toMatchObject({ topic: "Fundamentals of Nursing", correct: 1, total: 3 });

    const month = await as(driver, student, (sql) => loadProgress(sql, student, 30));
    expect(month.study.totalMinutes).toBe(31);
    expect(month.study.activeDays).toBe(2);
  });

  it("does not let one student read another's progress", async () => {
    // Asking for the other student's figures under the first student's session returns nothing of theirs.
    const leaked = await as(driver, student, (sql) => loadProgress(sql, other, 7));
    expect(leaked.study.totalMinutes).toBe(0);
    expect(leaked.exams.markedInRange).toBe(0);
  });

  it("accepts only the offered ranges", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("365")).toBe(30);
    expect(parseRange(undefined)).toBe(30);
  });
});
