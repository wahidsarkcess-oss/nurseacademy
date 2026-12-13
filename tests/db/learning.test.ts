import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allSampleLessons } from "@/content/sample";
import { sampleSubjects } from "@/content/sample/subjects";
import type { Driver } from "@/server/db/types";
import { loadCatalogue, loadLesson, loadSubject, search } from "@/server/services/learning";
import { as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
const PRO_LESSON = allSampleLessons.find((l) => !l.isFree && l.subject === "anatomy-and-physiology")!;

beforeAll(async () => {
  driver = await freshDb();
});
afterAll(async () => driver.close());

describe("sample content", () => {
  it("has at least one lesson for every one of the 30 subjects, all with unique slugs", () => {
    expect(sampleSubjects.length).toBeGreaterThanOrEqual(30);
    for (const s of sampleSubjects) expect(allSampleLessons.some((l) => l.subject === s.slug), s.slug).toBe(true);
    const keys = allSampleLessons.map((l) => `${l.subject}/${l.slug}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of allSampleLessons) {
      const subject = sampleSubjects.find((s) => s.slug === l.subject)!;
      expect(l.module, `${l.slug} module`).toBeLessThan(subject.modules.length);
    }
  });
});

describe("learning centre reads", () => {
  it("lists all published subjects with lesson counts and the student's own progress", async () => {
    const list = await as(driver, STUDENT, (sql) => loadCatalogue(sql, STUDENT));
    expect(list.length).toBe(sampleSubjects.length);
    expect(list.every((s) => s.lessons >= 1)).toBe(true);
    expect(list.filter((s) => s.enrolled)).toHaveLength(5);
    expect(list.reduce((n, s) => n + s.completed, 0)).toBe(3);
  });

  it("shows a new student no progress", async () => {
    const id = await createStudent(driver, "Kofi Fresh");
    const list = await as(driver, id, (sql) => loadCatalogue(sql, id));
    expect(list.every((s) => s.completed === 0 && !s.enrolled)).toBe(true);
  });

  it("loads a subject with modules, lessons and lock state", async () => {
    const s = await as(driver, STUDENT, (sql) => loadSubject(sql, STUDENT, "anatomy-and-physiology"));
    expect(s).not.toBeNull();
    expect(s!.isSample).toBe(true);
    expect(s!.curriculumVerified).toBe(false);
    const lessons = s!.modules.flatMap((m) => m.lessons);
    expect(lessons.find((l) => l.slug === PRO_LESSON.slug)?.locked).toBe(true);
    expect(lessons.filter((l) => l.isFree).every((l) => !l.locked)).toBe(true);
  });

  it("returns null for an unknown subject or lesson", async () => {
    expect(await as(driver, STUDENT, (sql) => loadSubject(sql, STUDENT, "no-such-subject"))).toBeNull();
    expect(await as(driver, STUDENT, (sql) => loadLesson(sql, STUDENT, "anatomy-and-physiology", "nope"))).toBeNull();
  });

  it("gives a free student the full text of a free lesson, cleaned, with a table of contents", async () => {
    const free = allSampleLessons.find((l) => l.isFree && l.subject === "anatomy-and-physiology")!;
    const l = await as(driver, STUDENT, (sql) => loadLesson(sql, STUDENT, free.subject, free.slug));
    expect(l?.locked).toBe(false);
    expect(l?.body?.toc.length).toBeGreaterThan(0);
    expect(l?.body?.html).not.toMatch(/<script/i);
    expect(l?.next).not.toBeNull();
  });

  it("keeps Student Pro lesson text and activities from a free student", async () => {
    const l = await as(driver, STUDENT, (sql) => loadLesson(sql, STUDENT, PRO_LESSON.subject, PRO_LESSON.slug));
    expect(l?.locked).toBe(true);
    expect(l?.body).toBeNull();
    expect(l?.activities).toEqual([]);
    expect(l?.title).toBe(PRO_LESSON.title);
  });

  it("opens Student Pro lessons once the student has an active Pro plan", async () => {
    const id = await createStudent(driver, "Abena Pro");
    await driver.transaction((sql) =>
      sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'test')", [id]),
    );
    const l = await as(driver, id, (sql) => loadLesson(sql, id, PRO_LESSON.subject, PRO_LESSON.slug));
    expect(l?.locked).toBe(false);
    expect(l?.body?.html.length).toBeGreaterThan(100);
  });

  it("lets educators read lesson text in subjects they manage", async () => {
    const s = await as(driver, EDUCATOR, (sql) => loadSubject(sql, EDUCATOR, PRO_LESSON.subject));
    expect(s).not.toBeNull();
  });
});

describe("personal learning records", () => {
  it("keeps notes, bookmarks and progress private to their owner", async () => {
    const free = allSampleLessons.find((l) => l.isFree && l.subject === "fundamentals-of-nursing")!;
    const lesson = await as(driver, STUDENT, (sql) => loadLesson(sql, STUDENT, free.subject, free.slug));
    await as(driver, STUDENT, async (sql) => {
      await sql.query(
        "insert into public.study_notes (user_id, subject_id, lesson_id, title, body, highlight) values ($1, $2, $3, 'n', 'private note', 'nursing')",
        [STUDENT, lesson!.subject.id, lesson!.id],
      );
      await sql.query("insert into public.bookmarks (user_id, kind, ref_id, title, href) values ($1, 'lesson', $2, 't', '/learn/x')", [STUDENT, lesson!.id]);
    });
    const mine = await as(driver, STUDENT, (sql) => loadLesson(sql, STUDENT, free.subject, free.slug));
    expect(mine?.notes.map((n) => n.body)).toContain("private note");
    expect(mine?.bookmarked).toBe(true);

    const other = await createStudent(driver, "Yaw Other");
    const theirs = await as(driver, other, (sql) => loadLesson(sql, other, free.subject, free.slug));
    expect(theirs?.notes).toEqual([]);
    expect(theirs?.bookmarked).toBe(false);
    const peek = await as(driver, other, (sql) => sql.query("select id from public.study_notes where user_id = $1", [STUDENT]));
    expect(peek).toHaveLength(0);
  });

  it("refuses progress written for someone else", async () => {
    const other = await createStudent(driver, "Akua Mallory");
    const free = allSampleLessons.find((l) => l.isFree)!;
    const lesson = await as(driver, STUDENT, (sql) => loadLesson(sql, STUDENT, free.subject, free.slug));
    await expect(
      as(driver, other, (sql) =>
        sql.query(
          "insert into public.lesson_progress (user_id, lesson_id, subject_id, status, progress_pct) values ($1, $2, $3, 'completed', 100)",
          [STUDENT, lesson!.id, lesson!.subject.id],
        ),
      ),
    ).rejects.toThrow();
  });

  it("refuses a bookmark link that points off the site", async () => {
    await expect(
      as(driver, STUDENT, (sql) =>
        sql.query("insert into public.bookmarks (user_id, kind, ref_id, title, href) values ($1, 'subject', gen_random_uuid(), 't', 'https://evil.example')", [STUDENT]),
      ),
    ).rejects.toThrow();
  });
});

describe("search", () => {
  it("finds subjects and lesson text", async () => {
    const r = await as(driver, STUDENT, (sql) => search(sql, "hand hygiene"));
    expect(r.lessons.some((l) => l.slug === "hand-hygiene-technique")).toBe(true);
    const s = await as(driver, STUDENT, (sql) => search(sql, "Pharmacology"));
    expect(s.subjects.some((x) => x.slug === "pharmacology")).toBe(true);
  });

  it("does not match the hidden text of locked lessons", async () => {
    // These words all appear in the body of the Student Pro lesson "Early warning scores", but not in its title.
    const query = "observe total guides senior review";
    const free = await createStudent(driver, "Search Free");
    const r = await as(driver, free, (sql) => search(sql, query));
    expect(r.lessons.find((l) => l.slug === "early-warning-scores")).toBeUndefined();

    const pro = await createStudent(driver, "Search Pro");
    await driver.transaction((sql) =>
      sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'test')", [pro]),
    );
    const p = await as(driver, pro, (sql) => search(sql, query));
    expect(p.lessons.find((l) => l.slug === "early-warning-scores")?.snippet).toMatch(/<<.+>>/);
  });

  it("ignores very short queries and treats wildcards literally", async () => {
    expect(await as(driver, STUDENT, (sql) => search(sql, "a"))).toEqual({ subjects: [], lessons: [], skills: [], references: [] });
    const r = await as(driver, STUDENT, (sql) => search(sql, "%%"));
    expect(r.subjects).toHaveLength(0);
  });
});
