import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver } from "@/server/db/types";
import { seedId } from "@/server/db/ids";
import { ADMIN, EDUCATOR, STUDENT, as, createStudent, freshDb } from "../support/db";

let db: Driver;
let otherStudent: string;

beforeAll(async () => {
  db = await freshDb();
  otherStudent = await createStudent(db, "Kofi Asante");
});
afterAll(async () => db.close());

const expectDenied = async (p: Promise<unknown>) => {
  await expect(p).rejects.toThrow(/permission denied|row-level security|Only administrators/i);
};

describe("profiles and roles", () => {
  it("gives new sign-ups the student role even if sign-up data asks for admin", async () => {
    const rows = await as(db, otherStudent, (sql) =>
      sql.query<{ role: string; full_name: string }>("select role, full_name from public.profiles where id = $1", [otherStudent]),
    );
    expect(rows[0]).toEqual({ role: "student", full_name: "Kofi Asante" });
  });

  it("does not let a student read another student's profile", async () => {
    const rows = await as(db, otherStudent, (sql) => sql.query("select id from public.profiles where id = $1", [STUDENT]));
    expect(rows).toHaveLength(0);
  });

  it("does not let a student change their own role", async () => {
    await expectDenied(as(db, STUDENT, (sql) => sql.query("update public.profiles set role = 'admin' where id = $1", [STUDENT])));
  });

  it("lets a student edit their own name", async () => {
    await as(db, otherStudent, (sql) => sql.query("update public.profiles set full_name = 'Kofi A.' where id = $1", [otherStudent]));
    const rows = await as(db, otherStudent, (sql) => sql.query<{ full_name: string }>("select full_name from public.profiles where id = $1", [otherStudent]));
    expect(rows[0].full_name).toBe("Kofi A.");
  });

  it("silently ignores a student's attempt to edit someone else's profile", async () => {
    await as(db, otherStudent, (sql) => sql.query("update public.profiles set full_name = 'Hacked' where id = $1", [STUDENT]));
    const rows = await as(db, STUDENT, (sql) => sql.query<{ full_name: string }>("select full_name from public.profiles where id = $1", [STUDENT]));
    expect(rows[0].full_name).toBe("Ama Mensah");
  });

  it("lets only admins change roles, and audits it", async () => {
    await expect(as(db, STUDENT, (sql) => sql.query("select public.admin_set_user_role($1, 'admin')", [otherStudent]))).rejects.toThrow(/Only administrators/);
    await as(db, ADMIN, (sql) => sql.query("select public.admin_set_user_role($1, 'educator')", [otherStudent]));
    const audit = await as(db, ADMIN, (sql) =>
      sql.query<{ action: string }>("select action from public.audit_logs where entity_id = $1", [otherStudent]),
    );
    expect(audit.map((a) => a.action)).toContain("set_role");
    await as(db, ADMIN, (sql) => sql.query("select public.admin_set_user_role($1, 'student')", [otherStudent]));
  });

  it("hides the audit log from students and educators", async () => {
    expect(await as(db, STUDENT, (sql) => sql.query("select * from public.audit_logs"))).toHaveLength(0);
    expect(await as(db, EDUCATOR, (sql) => sql.query("select * from public.audit_logs"))).toHaveLength(0);
  });
});

describe("personal records", () => {
  it("keeps lesson progress private between students", async () => {
    const own = await as(db, STUDENT, (sql) => sql.query("select * from public.lesson_progress where user_id = $1", [STUDENT]));
    expect(own.length).toBeGreaterThan(0);
    const others = await as(db, otherStudent, (sql) => sql.query("select * from public.lesson_progress where user_id = $1", [STUDENT]));
    expect(others).toHaveLength(0);
  });

  it("lets an assigned educator see an enrolled student's progress", async () => {
    const rows = await as(db, EDUCATOR, (sql) => sql.query("select * from public.lesson_progress where user_id = $1", [STUDENT]));
    expect(rows.length).toBeGreaterThan(0);
  });

  it("does not let an educator see students outside their subjects", async () => {
    const rows = await as(db, EDUCATOR, (sql) => sql.query("select * from public.profiles where id = $1", [otherStudent]));
    expect(rows).toHaveLength(0);
  });

  it("stops a student writing activity for someone else", async () => {
    await expectDenied(
      as(db, otherStudent, (sql) =>
        sql.query("insert into public.activity_log (user_id, kind, seconds) values ($1, 'lesson_view', 60)", [STUDENT]),
      ),
    );
  });

  it("keeps notes and tasks private", async () => {
    await as(db, STUDENT, (sql) =>
      sql.query("insert into public.study_notes (user_id, title, body) values ($1, 'Private', 'secret')", [STUDENT]),
    );
    const seen = await as(db, otherStudent, (sql) => sql.query("select * from public.study_notes"));
    expect(seen).toHaveLength(0);
    const tasks = await as(db, otherStudent, (sql) => sql.query("select * from public.study_tasks"));
    expect(tasks).toHaveLength(0);
  });
});

describe("content and plans", () => {
  const freeLesson = seedId("lesson:fundamentals-of-nursing:the-nursing-process-overview");
  const proLesson = seedId("lesson:anatomy-and-physiology:homeostasis-and-feedback");

  it("shows locked lesson titles but not their content on the free plan", async () => {
    const meta = await as(db, otherStudent, (sql) => sql.query("select id from public.lessons where id = $1", [proLesson]));
    expect(meta).toHaveLength(1);
    const body = await as(db, otherStudent, (sql) => sql.query("select lesson_id from public.lesson_bodies where lesson_id = $1", [proLesson]));
    expect(body).toHaveLength(0);
    const free = await as(db, otherStudent, (sql) => sql.query("select lesson_id from public.lesson_bodies where lesson_id = $1", [freeLesson]));
    expect(free).toHaveLength(1);
  });

  it("unlocks full content with an active Student Pro subscription", async () => {
    await db.transaction((sql) =>
      sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'test')", [otherStudent]),
    );
    const body = await as(db, otherStudent, (sql) => sql.query("select lesson_id from public.lesson_bodies where lesson_id = $1", [proLesson]));
    expect(body).toHaveLength(1);
    await db.transaction((sql) => sql.query("delete from public.subscriptions where user_id = $1", [otherStudent]));
  });

  it("does not let students create subscriptions or payments themselves", async () => {
    await expectDenied(
      as(db, otherStudent, (sql) =>
        sql.query("insert into public.subscriptions (user_id, plan, status) values ($1, 'pro', 'active')", [otherStudent]),
      ),
    );
  });

  it("does not let students write content", async () => {
    await expectDenied(
      as(db, STUDENT, (sql) =>
        sql.query("insert into public.subjects (slug, title, status) values ('hack', 'Hack', 'draft')"),
      ),
    );
    const updated = await as(db, STUDENT, (sql) =>
      sql.query("update public.subjects set title = 'Changed' where slug = 'pharmacology' returning id"),
    );
    expect(updated).toHaveLength(0);
  });

  it("lets an educator edit an assigned subject but not publish", async () => {
    const subject = seedId("subject:pharmacology");
    const rows = await as(db, EDUCATOR, (sql) =>
      sql.query("insert into public.modules (subject_id, title, status) values ($1, 'Educator draft', 'draft') returning id", [subject]),
    );
    expect(rows).toHaveLength(1);
    await expect(
      as(db, EDUCATOR, (sql) => sql.query("update public.modules set status = 'published' where id = $1", [(rows[0] as { id: string }).id])),
    ).rejects.toThrow(/Only administrators can publish/);
  });

  it("does not let an educator edit a subject they are not assigned to", async () => {
    await expectDenied(
      as(db, EDUCATOR, (sql) =>
        sql.query("insert into public.modules (subject_id, title) values ($1, 'Nope')", [seedId("subject:midwifery")]),
      ),
    );
  });

  it("hides draft content from students", async () => {
    await as(db, ADMIN, (sql) => sql.query("update public.subjects set status = 'draft' where slug = 'biostatistics'"));
    const rows = await as(db, STUDENT, (sql) => sql.query("select id from public.subjects where slug = 'biostatistics'"));
    expect(rows).toHaveLength(0);
    await as(db, ADMIN, (sql) => sql.query("update public.subjects set status = 'published' where slug = 'biostatistics'"));
  });

  it("records admin content changes in the audit log", async () => {
    await as(db, ADMIN, (sql) => sql.query("update public.subjects set summary = summary where slug = 'epidemiology'"));
    const rows = await as(db, ADMIN, (sql) =>
      sql.query<{ entity_type: string }>("select entity_type from public.audit_logs where entity_type = 'subjects'"),
    );
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("answer keys", () => {
  it("never shows answer keys to students", async () => {
    const subject = seedId("subject:fundamentals-of-nursing");
    await db.transaction(async (sql) => {
      const q = await sql.query<{ id: string }>(
        `insert into public.questions (subject_id, type, stem, status, is_free) values ($1, 'true_false', 'Gloves replace hand hygiene.', 'published', true) returning id`,
        [subject],
      );
      await sql.query("insert into public.question_keys (question_id, explanation) values ($1, 'They do not.')", [q[0].id]);
    });
    const visible = await as(db, STUDENT, (sql) => sql.query("select id from public.questions where stem like 'Gloves%'"));
    expect(visible).toHaveLength(1);
    const keys = await as(db, STUDENT, (sql) => sql.query("select * from public.question_keys"));
    expect(keys).toHaveLength(0);
    const staffKeys = await as(db, EDUCATOR, (sql) => sql.query("select * from public.question_keys"));
    expect(staffKeys.length).toBeGreaterThan(0);
  });
});
