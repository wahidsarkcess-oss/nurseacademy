import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedId } from "@/server/db/ids";
import type { Driver, Sql } from "@/server/db/types";
import { questionSchema, lessonSchema } from "@/lib/validation/studio";
import { startCustomExam } from "@/server/services/exams";
import {
  addMaterial,
  createLesson,
  createModule,
  createSubject,
  deleteLesson,
  deleteModule,
  deleteQuestion,
  deleteSubject,
  findMaterial,
  listManagedSubjects,
  listQuestions,
  loadLessonForEdit,
  loadQuestionForEdit,
  loadSubjectForEdit,
  notifyNewLesson,
  saveLesson,
  saveQuestion,
  setLessonStatus,
  setModuleStatus,
  setSubjectStatus,
  StudioError,
  toStudioError,
} from "@/server/services/studio";
import { ADMIN, as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
let outsider: string;
const PHARM = seedId("subject:pharmacology");
const ETHICS = seedId("subject:nursing-ethics");
const STARTED_LESSON = seedId("lesson:anatomy-and-physiology:levels-of-structural-organisation");

async function studio<T>(userId: string, fn: (sql: Sql) => Promise<T>): Promise<T> {
  try {
    return await as(driver, userId, fn);
  } catch (err) {
    throw toStudioError(err) ?? err;
  }
}

function lessonInput(overrides: Partial<Record<string, unknown>> = {}) {
  return lessonSchema.parse({
    title: "Oral medicine rounds",
    slug: "oral-medicine-rounds",
    summary: "Checking and giving oral medicines safely.",
    estimatedMinutes: 15,
    moduleId: "00000000-0000-4000-8000-000000000000",
    isFree: true,
    contentHtml: '<h2>Before you start</h2><p>Check the chart.</p><script>alert(1)</script><p onclick="x()">Then wash hands.</p>',
    keyDefinitions: [{ term: "PRN", definition: "Given when needed." }],
    ...overrides,
  });
}

beforeAll(async () => {
  driver = await freshDb();
  outsider = await createStudent(driver, "Kofi Outsider");
}, 120_000);

afterAll(async () => {
  await driver?.close();
});

describe("subjects", () => {
  it("shows educators only their assigned subjects, and administrators all of them", async () => {
    const mine = await studio(EDUCATOR, (sql) => listManagedSubjects(sql));
    expect(mine.map((s) => s.id).sort()).toEqual(
      [seedId("subject:anatomy-and-physiology"), seedId("subject:fundamentals-of-nursing"), PHARM].sort(),
    );
    const all = await studio(ADMIN, (sql) => listManagedSubjects(sql));
    expect(all.length).toBeGreaterThanOrEqual(30);
    expect(await studio(STUDENT, (sql) => listManagedSubjects(sql))).toEqual([]);
    expect(await studio(EDUCATOR, (sql) => loadSubjectForEdit(sql, ETHICS))).toBeNull();
  });

  it("lets only administrators create, publish, archive and delete subjects", async () => {
    const input = { title: "Tropical Nursing", slug: "tropical-nursing", code: "", category: "Specialty", summary: "", overview: "", objectives: ["Know malaria care"], isFree: false, references: [] };
    await expect(studio(EDUCATOR, (sql) => createSubject(sql, EDUCATOR, input))).rejects.toBeTruthy();
    const id = await studio(ADMIN, (sql) => createSubject(sql, ADMIN, input));
    const loaded = await studio(ADMIN, (sql) => loadSubjectForEdit(sql, id));
    expect(loaded).toMatchObject({ title: "Tropical Nursing", status: "draft", objectives: ["Know malaria care"] });
    await expect(studio(ADMIN, (sql) => createSubject(sql, ADMIN, input))).rejects.toMatchObject({ code: "conflict" });
    await studio(ADMIN, (sql) => setSubjectStatus(sql, id, "published"));
    await studio(ADMIN, (sql) => deleteSubject(sql, id));
    expect(await studio(ADMIN, (sql) => loadSubjectForEdit(sql, id))).toBeNull();
  });

  it("refuses to delete a subject that has lessons", async () => {
    await expect(studio(ADMIN, (sql) => deleteSubject(sql, PHARM))).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("modules and lessons", () => {
  let moduleId: string;
  let lessonId: string;

  it("lets an assigned educator add a module and a lesson, but not in other subjects", async () => {
    moduleId = await studio(EDUCATOR, (sql) => createModule(sql, PHARM, { title: "Ward medicines", description: "" }));
    lessonId = await studio(EDUCATOR, (sql) => createLesson(sql, EDUCATOR, moduleId, "Oral medicine rounds", "oral-medicine-rounds"));
    await expect(studio(EDUCATOR, (sql) => createModule(sql, ETHICS, { title: "Not mine", description: "" }))).rejects.toBeTruthy();
    // A second lesson with the same title gets its own web address.
    const second = await studio(EDUCATOR, (sql) => createLesson(sql, EDUCATOR, moduleId, "Oral medicine rounds", "oral-medicine-rounds"));
    const detail = await studio(EDUCATOR, (sql) => loadLessonForEdit(sql, second));
    expect(detail?.slug).toBe("oral-medicine-rounds-2");
    await studio(EDUCATOR, (sql) => deleteLesson(sql, second));
  });

  it("cleans lesson HTML on the server and stops two people overwriting each other", async () => {
    const before = await studio(EDUCATOR, (sql) => loadLessonForEdit(sql, lessonId));
    const { version } = await studio(EDUCATOR, (sql) => saveLesson(sql, lessonId, lessonInput({ moduleId }), before!.version, false));
    const after = await studio(EDUCATOR, (sql) => loadLessonForEdit(sql, lessonId));
    expect(after?.contentHtml).toContain('<h2 id="before-you-start">Before you start</h2>');
    expect(after?.contentHtml).not.toContain("script");
    expect(after?.contentHtml).not.toContain("onclick");
    expect(after?.keyDefinitions).toEqual([{ term: "PRN", definition: "Given when needed." }]);
    expect(version).toBe(before!.version + 1);
    // Which plan a lesson belongs to is an administrator's decision.
    expect(after?.isFree).toBe(false);
    await expect(studio(EDUCATOR, (sql) => saveLesson(sql, lessonId, lessonInput({ moduleId }), before!.version, false))).rejects.toMatchObject({ code: "conflict" });
  });

  it("lets educators send a lesson for review but only administrators publish", async () => {
    await studio(EDUCATOR, (sql) => setLessonStatus(sql, lessonId, "review"));
    await expect(studio(EDUCATOR, (sql) => setLessonStatus(sql, lessonId, "published"))).rejects.toMatchObject({ code: "forbidden" });
    await studio(ADMIN, (sql) => setModuleStatus(sql, moduleId, "published"));
    await studio(ADMIN, (sql) => setLessonStatus(sql, lessonId, "published"));
    const subject = await studio(EDUCATOR, (sql) => loadSubjectForEdit(sql, PHARM));
    expect(subject?.modules.find((m) => m.id === moduleId)?.lessons[0]).toMatchObject({ status: "published" });
  });

  it("notifies enrolled students who want new-lesson news", async () => {
    await driver.transaction((sql) =>
      sql.query(`update public.profiles set notification_prefs = notification_prefs || '{"new_lessons": false}'::jsonb where id = $1`, [outsider]),
    );
    await driver.transaction((sql) => sql.query("insert into public.enrolments (user_id, subject_id) values ($1, $2)", [outsider, PHARM]));
    const sent = await driver.transaction((sql) => notifyNewLesson(sql, lessonId));
    expect(sent).toBe(1);
    const [n] = await as(driver, STUDENT, (sql) =>
      sql.query<{ title: string; link: string }>("select title, link from public.notifications where kind = 'new_lessons' order by created_at desc limit 1"),
    );
    expect(n).toEqual({ title: "New lesson: Oral medicine rounds", link: "/learn/pharmacology/oral-medicine-rounds" });
  });

  it("writes lesson changes to the audit log", async () => {
    const rows = await driver.transaction((sql) =>
      sql.query<{ action: string; actor_id: string }>(
        "select action, actor_id from public.audit_logs where entity_type = 'lessons' and entity_id = $1 order by id",
        [lessonId],
      ),
    );
    expect(rows.map((r) => r.action)).toContain("insert");
    expect(rows.some((r) => r.actor_id === ADMIN)).toBe(true);
  });

  it("keeps lessons that students have started and modules that still hold lessons", async () => {
    await expect(studio(ADMIN, (sql) => deleteLesson(sql, STARTED_LESSON))).rejects.toMatchObject({ code: "conflict" });
    await expect(studio(EDUCATOR, (sql) => deleteModule(sql, moduleId))).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("lesson files", () => {
  it("lets students download files only from lessons they can read", async () => {
    const free = seedId("lesson:pharmacology:rights-of-medication-administration");
    const lesson = await as(driver, ADMIN, (sql) => sql.query<{ is_free: boolean }>("select is_free from public.lessons where id = $1", [free]));
    expect(lesson[0]?.is_free).toBe(true);
    const id = crypto.randomUUID();
    await studio(EDUCATOR, (sql) =>
      addMaterial(sql, EDUCATOR, {
        id, lessonId: free, subjectId: PHARM, title: "Drug chart", fileName: "drug-chart.pdf", mimeType: "application/pdf",
        sizeBytes: 1200, storageKey: `${PHARM}/${id}`,
      }),
    );
    expect(await as(driver, outsider, (sql) => findMaterial(sql, id))).toMatchObject({ file_name: "drug-chart.pdf" });
    // Files on lessons that need a paid plan stay hidden from free students.
    const [paid] = await as(driver, ADMIN, (sql) =>
      sql.query<{ id: string; subject_id: string }>("select id, subject_id from public.lessons where status = 'published' and not is_free order by id limit 1"),
    );
    const hidden = crypto.randomUUID();
    await studio(ADMIN, (sql) =>
      addMaterial(sql, ADMIN, {
        id: hidden, lessonId: paid.id, subjectId: paid.subject_id, title: "Pro only", fileName: "pro.pdf", mimeType: "application/pdf",
        sizeBytes: 10, storageKey: `${paid.subject_id}/${hidden}`,
      }),
    );
    expect(await as(driver, outsider, (sql) => findMaterial(sql, hidden))).toBeNull();
  });

  it("refuses files added in someone else's name or to another subject", async () => {
    const id = crypto.randomUUID();
    await expect(
      as(driver, EDUCATOR, (sql) =>
        addMaterial(sql, ADMIN, {
          id, lessonId: STARTED_LESSON, subjectId: seedId("subject:anatomy-and-physiology"), title: "x", fileName: "x.pdf",
          mimeType: "application/pdf", sizeBytes: 1, storageKey: `${PHARM}/${id}`,
        }),
      ),
    ).rejects.toBeTruthy();
    await expect(
      as(driver, EDUCATOR, (sql) =>
        addMaterial(sql, EDUCATOR, {
          id, lessonId: seedId("lesson:nursing-ethics:four-principles-of-health-care-ethics"), subjectId: ETHICS, title: "x",
          fileName: "x.pdf", mimeType: "application/pdf", sizeBytes: 1, storageKey: `${ETHICS}/${id}`,
        }),
      ),
    ).rejects.toBeTruthy();
  });
});

describe("question bank", () => {
  let questionId: string;

  it("checks questions before saving them", () => {
    const base = { subjectId: PHARM, type: "single", difficulty: "easy", stem: "Which route is fastest?" };
    expect(questionSchema.safeParse({ ...base, options: [{ label: "IV", correct: true }] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...base, options: [{ label: "IV", correct: true }, { label: "Oral", correct: true }] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...base, type: "short_answer", options: [] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...base, type: "scenario", options: [{ label: "A", correct: true }, { label: "B", correct: false }] }).success).toBe(false);
    expect(questionSchema.safeParse({ ...base, options: [{ label: "IV", correct: true }, { label: "Oral", correct: false }] }).success).toBe(true);
  });

  it("saves options and the answer key together, keeping option ids on edit", async () => {
    const input = questionSchema.parse({
      subjectId: PHARM, topic: "Routes", type: "single", difficulty: "easy", stem: "Which route acts fastest?",
      options: [{ label: "Intravenous", correct: true }, { label: "Oral", correct: false }, { label: "Topical", correct: false }],
      explanation: "IV bypasses absorption.",
    });
    questionId = await studio(EDUCATOR, (sql) => saveQuestion(sql, EDUCATOR, null, input, false));
    const first = await studio(EDUCATOR, (sql) => loadQuestionForEdit(sql, questionId));
    expect(first?.options.filter((o) => o.correct).map((o) => o.label)).toEqual(["Intravenous"]);
    const ivId = first!.options[0].id;
    const edited = questionSchema.parse({
      ...input,
      options: [{ id: ivId, label: "Intravenous (IV)", correct: true }, { id: first!.options[1].id, label: "Oral", correct: false }],
    });
    await studio(EDUCATOR, (sql) => saveQuestion(sql, EDUCATOR, questionId, edited, false));
    const second = await studio(EDUCATOR, (sql) => loadQuestionForEdit(sql, questionId));
    expect(second?.options.map((o) => o.label)).toEqual(["Intravenous (IV)", "Oral"]);
    expect(second?.options[0]).toMatchObject({ id: ivId, correct: true });
  });

  it("never shows answer keys or draft questions to students", async () => {
    const keys = await as(driver, STUDENT, (sql) => sql.query("select * from public.question_keys where question_id = $1", [questionId]));
    expect(keys).toEqual([]);
    expect(await as(driver, STUDENT, (sql) => loadQuestionForEdit(sql, questionId))).toBeNull();
    const listed = await as(driver, STUDENT, (sql) => listQuestions(sql, {}));
    expect(listed.total).toBe(0);
  });

  it("lists and filters the bank for staff", async () => {
    const drafts = await studio(EDUCATOR, (sql) => listQuestions(sql, { status: "draft" }));
    expect(drafts.questions.map((q) => q.id)).toContain(questionId);
    const searched = await studio(EDUCATOR, (sql) => listQuestions(sql, { query: "acts fastest" }));
    expect(searched.questions.map((q) => q.id)).toEqual([questionId]);
    const ethics = await studio(EDUCATOR, (sql) => listQuestions(sql, { subjectId: ETHICS }));
    expect(ethics.total).toBe(0);
  });

  it("keeps questions students have answered", async () => {
    const attempt = await as(driver, STUDENT, (sql) =>
      startCustomExam(sql, { subjectId: null, questionCount: 5, difficulty: null, timeLimitMinutes: null, randomiseOptions: false, types: null }),
    );
    const [used] = await driver.transaction((sql) =>
      sql.query<{ question_id: string }>(
        `insert into public.examination_answers (attempt_id, question_id, selected_option_ids)
         select a.id, a.question_ids[1], '{}' from public.examination_attempts a where a.id = $1
         returning question_id`,
        [attempt],
      ),
    );
    const detail = await studio(ADMIN, (sql) => loadQuestionForEdit(sql, used.question_id));
    expect(detail?.usedInAttempts).toBeGreaterThan(0);
    await expect(studio(ADMIN, (sql) => deleteQuestion(sql, used.question_id))).rejects.toMatchObject({ code: "conflict" });
    await studio(EDUCATOR, (sql) => deleteQuestion(sql, questionId));
    expect(await studio(EDUCATOR, (sql) => loadQuestionForEdit(sql, questionId))).toBeNull();
  });

  it("reports refusals as studio errors", () => {
    expect(toStudioError({ code: "42501", message: "Only administrators can publish or archive content" })).toBeInstanceOf(StudioError);
  });
});
