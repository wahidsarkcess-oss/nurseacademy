import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedId } from "@/server/db/ids";
import type { Driver, Sql } from "@/server/db/types";
import { saveChecklist } from "@/server/services/skills";
import { StudioError, toStudioError } from "@/server/services/studio";
import { listSubjectStudents, loadStudentInSubject, setSkillNote } from "@/server/services/teaching";
import { ADMIN, as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
const FUNDAMENTALS = seedId("subject:fundamentals-of-nursing");
const ETHICS = seedId("subject:nursing-ethics");

async function run<T>(userId: string, fn: (sql: Sql) => Promise<T>): Promise<T> {
  try {
    return await as(driver, userId, fn);
  } catch (err) {
    throw toStudioError(err) ?? err;
  }
}

beforeAll(async () => {
  driver = await freshDb();
});
afterAll(async () => {
  await driver.close();
});

describe("educator view of students", () => {
  it("lists students enrolled in a subject the educator manages, with real progress", async () => {
    const { students, lessonsTotal } = await run(EDUCATOR, (sql) => listSubjectStudents(sql, FUNDAMENTALS));
    const me = students.find((s) => s.id === STUDENT);
    expect(me).toBeDefined();
    expect(me!.lessonsCompleted).toBe(2);
    expect(lessonsTotal).toBeGreaterThanOrEqual(2);
    expect(students.every((s) => s.id !== EDUCATOR && s.id !== ADMIN)).toBe(true);
  });

  it("refuses subjects the educator doesn't manage, and students never get in", async () => {
    await expect(run(EDUCATOR, (sql) => listSubjectStudents(sql, ETHICS))).rejects.toBeInstanceOf(StudioError);
    await expect(run(STUDENT, (sql) => listSubjectStudents(sql, FUNDAMENTALS))).rejects.toBeInstanceOf(StudioError);
    await expect(run(STUDENT, (sql) => loadStudentInSubject(sql, FUNDAMENTALS, STUDENT))).rejects.toBeInstanceOf(StudioError);
  });

  it("shows one student's lessons, exams and skills in that subject only", async () => {
    const view = await run(EDUCATOR, (sql) => loadStudentInSubject(sql, FUNDAMENTALS, STUDENT));
    expect(view).not.toBeNull();
    expect(view!.lessons.filter((l) => l.status === "completed")).toHaveLength(2);
    // The student's in-progress ethics lesson is in another subject and must not show.
    expect(view!.lessons.some((l) => l.status === "in_progress")).toBe(false);
  });

  it("returns nothing for a student who isn't enrolled in the subject", async () => {
    const other = await createStudent(driver, "Not Enrolled");
    await driver.transaction((sql) => sql.query("update public.profiles set role = 'student' where id = $1", [other]));
    expect(await run(EDUCATOR, (sql) => loadStudentInSubject(sql, FUNDAMENTALS, other))).toBeNull();
    const { students } = await run(EDUCATOR, (sql) => listSubjectStudents(sql, FUNDAMENTALS));
    expect(students.some((s) => s.id === other)).toBe(false);
  });

  it("counts only checklist items that still exist and lets the educator leave a note", async () => {
    const skillId = seedId("skill:hand-hygiene");
    await run(ADMIN, (sql) => sql.query("update public.clinical_skills set subject_id = $1 where id = $2", [FUNDAMENTALS, skillId]));
    const [{ items }] = await run(ADMIN, (sql) =>
      sql.query<{ items: { id: string }[] }>("select items from public.skill_checklists where skill_id = $1 limit 1", [skillId]),
    );
    await run(STUDENT, (sql) => saveChecklist(sql, STUDENT, skillId, [items[0].id]));
    await run(ADMIN, (sql) =>
      sql.query("update public.skill_competencies set checked_items = checked_items || '{gone-item}' where user_id = $1 and skill_id = $2", [STUDENT, skillId]),
    );
    await run(EDUCATOR, (sql) => setSkillNote(sql, STUDENT, skillId, "Good technique."));
    const view = await run(EDUCATOR, (sql) => loadStudentInSubject(sql, FUNDAMENTALS, STUDENT));
    const row = view!.skills.find((k) => k.id === skillId);
    expect(row).toMatchObject({ checked: 1, note: "Good technique." });
    expect(row!.checklistItems).toBe(items.length);
  });
});

describe("educator notes and skill deletion", () => {
  it("doesn't count a note alone as practice, so an unused skill can still be deleted", async () => {
    const { saveSkill, deleteSkill, loadSkillForEdit } = await import("@/server/services/library");
    const { skillSchema } = await import("@/lib/validation/studio");
    const id = await run(EDUCATOR, (sql) =>
      saveSkill(sql, null, skillSchema.parse({ title: "Noted only", slug: "noted-only", category: "Test", subjectId: FUNDAMENTALS }), false),
    );
    await run(ADMIN, (sql) => sql.query("update public.clinical_skills set status = 'published' where id = $1", [id]));
    await run(EDUCATOR, (sql) => setSkillNote(sql, STUDENT, id, "Try this one next week."));
    const view = await run(EDUCATOR, (sql) => loadStudentInSubject(sql, FUNDAMENTALS, STUDENT));
    expect(view!.skills.find((k) => k.id === id)).toMatchObject({ status: null, note: "Try this one next week." });
    expect((await run(EDUCATOR, (sql) => loadSkillForEdit(sql, id)))?.usedBy).toBe(0);
    await run(EDUCATOR, (sql) => deleteSkill(sql, id));
  });
});
