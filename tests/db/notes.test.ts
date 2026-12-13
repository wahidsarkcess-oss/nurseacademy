import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { allSampleLessons } from "@/content/sample";
import { seedId } from "@/server/db/ids";
import type { Driver } from "@/server/db/types";
import { createNote, deleteNote, listNotes, NoteError, noteSubjects, notesToMarkdown, updateNote } from "@/server/services/notes";
import { as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
let other: string;
const subject = (slug: string) => seedId(`subject:${slug}`);
const FUND = subject("fundamentals-of-nursing");
const ANAT = subject("anatomy-and-physiology");

beforeAll(async () => {
  driver = await freshDb();
  other = await createStudent(driver, "Esi Other");
}, 120_000);

afterAll(async () => {
  await driver?.close();
});

describe("notes workspace", () => {
  it("creates, lists and searches a student's own notes", async () => {
    await as(driver, STUDENT, async (sql) => {
      await createNote(sql, STUDENT, { title: "Hand hygiene", body: "Five moments of hand hygiene.", subjectId: FUND });
      await createNote(sql, STUDENT, { title: "Heart", body: "Cardiac cycle: systole then diastole.", subjectId: ANAT });
      await createNote(sql, STUDENT, { title: "100% sure", body: "A note with a percent sign.", subjectId: null });
    });
    const all = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT));
    expect(all.map((n) => n.title)).toEqual(expect.arrayContaining(["Hand hygiene", "Heart", "100% sure"]));

    const found = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT, { query: "systole" }));
    expect(found.map((n) => n.title)).toEqual(["Heart"]);

    // % and _ are matched as characters, not wildcards.
    const percent = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT, { query: "%" }));
    expect(percent.map((n) => n.title)).toEqual(["100% sure"]);
    const underscore = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT, { query: "_" }));
    expect(underscore).toHaveLength(0);

    const bySubject = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT, { subjectId: FUND }));
    expect(bySubject.every((n) => n.subjectId === FUND)).toBe(true);
    const subjects = await as(driver, STUDENT, (sql) => noteSubjects(sql, STUDENT));
    expect(subjects.find((s) => s.id === ANAT)?.count).toBe(1);

    const [activity] = await as(driver, STUDENT, (sql) =>
      sql.query<{ n: number }>("select count(*)::int as n from public.activity_log where user_id = $1 and kind = 'note'", [STUDENT]),
    );
    expect(activity!.n).toBeGreaterThanOrEqual(3);
  });

  it("keeps notes private from other students and from educators", async () => {
    const id = await as(driver, STUDENT, (sql) => createNote(sql, STUDENT, { title: "Private", body: "Only mine", subjectId: null }));
    const seenByOther = await as(driver, other, (sql) => sql.query("select id from public.study_notes where id = $1", [id]));
    expect(seenByOther).toHaveLength(0);
    const seenByEducator = await as(driver, EDUCATOR, (sql) => sql.query("select id from public.study_notes where id = $1", [id]));
    expect(seenByEducator).toHaveLength(0);
    // Passing someone else's id as the owner finds nothing, because RLS limits rows to auth.uid().
    const listedForStudent = await as(driver, other, (sql) => listNotes(sql, STUDENT));
    expect(listedForStudent).toHaveLength(0);
    await expect(
      as(driver, other, (sql) => updateNote(sql, other, id, { title: "Hacked", body: "", subjectId: null })),
    ).rejects.toBeInstanceOf(NoteError);
    await expect(as(driver, other, (sql) => deleteNote(sql, other, id))).rejects.toBeInstanceOf(NoteError);
    await expect(
      as(driver, other, (sql) =>
        sql.query("insert into public.study_notes (user_id, title, body) values ($1, 'x', 'y')", [STUDENT]),
      ),
    ).rejects.toThrow();
  });

  it("refuses a save made from an out-of-date copy", async () => {
    const id = await as(driver, STUDENT, (sql) => createNote(sql, STUDENT, { title: "Draft", body: "v1", subjectId: null }));
    const r2 = await as(driver, STUDENT, (sql) => updateNote(sql, STUDENT, id, { title: "Draft", body: "v2", subjectId: null }, 1));
    expect(r2).toBe(2);
    await expect(
      as(driver, STUDENT, (sql) => updateNote(sql, STUDENT, id, { title: "Draft", body: "stale", subjectId: null }, 1)),
    ).rejects.toThrow(/changed somewhere else/);
    const [n] = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT, { query: "Draft" }));
    expect(n!.body).toBe("v2");
  });

  it("keeps a lesson note in its lesson's subject and links back to the lesson", async () => {
    const lesson = allSampleLessons.find((l) => l.isFree && l.subject === "fundamentals-of-nursing")!;
    const lessonId = seedId(`lesson:${lesson.subject}:${lesson.slug}`);
    const [row] = await as(driver, STUDENT, (sql) =>
      sql.query<{ id: string }>(
        "insert into public.study_notes (user_id, subject_id, lesson_id, title, body, highlight) values ($1, $2, $3, 'Lesson note', 'mine', 'quoted text') returning id",
        [STUDENT, FUND, lessonId],
      ),
    );
    await as(driver, STUDENT, (sql) => updateNote(sql, STUDENT, row!.id, { title: "Lesson note", body: "edited", subjectId: ANAT }));
    const [n] = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT, { query: "Lesson note" }));
    expect(n!.subjectId).toBe(FUND);
    expect(n!.lessonHref).toBe(`/learn/${lesson.subject}/${lesson.slug}`);
    expect(n!.highlight).toBe("quoted text");
  });

  it("rejects an unknown subject and deletes notes", async () => {
    await expect(
      as(driver, STUDENT, (sql) => createNote(sql, STUDENT, { title: "x", body: "y", subjectId: "00000000-0000-4000-8000-000000000000" })),
    ).rejects.toBeInstanceOf(NoteError);
    const id = await as(driver, STUDENT, (sql) => createNote(sql, STUDENT, { title: "Temp", body: "bye", subjectId: null }));
    await as(driver, STUDENT, (sql) => deleteNote(sql, STUDENT, id));
    const left = await as(driver, STUDENT, (sql) => listNotes(sql, STUDENT, { query: "Temp" }));
    expect(left).toHaveLength(0);
  });
});

describe("notesToMarkdown", () => {
  it("groups by subject and quotes highlights", () => {
    const md = notesToMarkdown(
      [
        { id: "1", title: "B note", body: "Body text", highlight: "line one\nline two", subjectId: "s", subjectTitle: "Zoology", lessonTitle: "Lesson Z", lessonHref: "/learn/z/z", revision: 1, createdAt: "2026-12-01 10:00:00+00", updatedAt: "2026-12-02 10:00:00+00" },
        { id: "2", title: "", body: "Loose", highlight: null, subjectId: null, subjectTitle: null, lessonTitle: null, lessonHref: null, revision: 1, createdAt: "2026-12-01 10:00:00+00", updatedAt: "2026-12-03 10:00:00+00" },
      ],
      new Date("2026-12-13T00:00:00Z"),
    );
    expect(md).toContain("Exported 2026-12-13. 2 notes.");
    expect(md.indexOf("## No subject")).toBeLessThan(md.indexOf("## Zoology"));
    expect(md).toContain("### Untitled note");
    expect(md).toContain("> line one\n> line two");
    expect(md).toContain("Lesson: Lesson Z");
    expect(md.endsWith("\n")).toBe(true);
  });
});
