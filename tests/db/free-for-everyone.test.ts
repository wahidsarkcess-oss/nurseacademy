import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver } from "@/server/db/types";
import { seedId } from "@/server/db/ids";
import { isFreeForEveryone, setFreeForEveryone } from "@/server/services/billing";
import { PaymentError } from "@/server/payments/types";
import { ADMIN, EDUCATOR, as, createStudent, freshDb } from "../support/db";

let db: Driver;
let student: string;
let institutionStudent: string;
const proLesson = seedId("lesson:anatomy-and-physiology:homeostasis-and-feedback");

const canReadProLesson = async (userId: string) =>
  (await as(db, userId, (sql) => sql.query("select lesson_id from public.lesson_bodies where lesson_id = $1", [proLesson]))).length === 1;
const planOf = async (userId: string) =>
  (await as(db, userId, (sql) => sql.query<{ plan: string }>("select public.current_plan()::text as plan")))[0].plan;

beforeAll(async () => {
  db = await freshDb();
  student = await createStudent(db, "Abena Free");
  institutionStudent = await createStudent(db, "Yaw Institution");
  await db.transaction((sql) =>
    sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'institution', 'active', 'test')", [institutionStudent]),
  );
}, 120_000);
afterAll(async () => db.close());

describe("free for everyone", () => {
  it("is off to begin with, so plans apply", async () => {
    expect(await as(db, student, isFreeForEveryone)).toBe(false);
    expect(await planOf(student)).toBe("free");
    expect(await canReadProLesson(student)).toBe(false);
  });

  it("can't be switched by students or educators, directly or through the function", async () => {
    await expect(as(db, student, (sql) => setFreeForEveryone(sql, true))).rejects.toBeInstanceOf(PaymentError);
    await expect(as(db, EDUCATOR, (sql) => setFreeForEveryone(sql, true))).rejects.toBeInstanceOf(PaymentError);
    await as(db, student, (sql) => sql.query("update public.app_settings set value = 'true' where key = 'free_for_everyone'"));
    expect(await as(db, student, isFreeForEveryone)).toBe(false);
  });

  it("can't be changed by an administrator editing the row directly, which would skip the audit log", async () => {
    await as(db, ADMIN, (sql) => sql.query("update public.app_settings set value = 'true' where key = 'free_for_everyone'"));
    expect(await as(db, ADMIN, isFreeForEveryone)).toBe(false);
  });

  it("gives every signed-in account Student Pro access when an administrator turns it on, and audits it", async () => {
    expect(await as(db, ADMIN, (sql) => setFreeForEveryone(sql, true))).toBe(true);
    expect(await as(db, student, isFreeForEveryone)).toBe(true);
    expect(await planOf(student)).toBe("pro");
    expect(await canReadProLesson(student)).toBe(true);
    // Institution accounts keep their extra tools.
    expect(await planOf(institutionStudent)).toBe("institution");

    const logs = await db.transaction((sql) =>
      sql.query<{ action: string; actor_id: string }>(
        "select action, actor_id from public.audit_logs where action like 'settings.%' order by id",
      ),
    );
    expect(logs).toEqual([{ action: "settings.free_for_everyone_on", actor_id: ADMIN }]);

    // Switching to the value it already has changes nothing and adds no log line.
    await as(db, ADMIN, (sql) => setFreeForEveryone(sql, true));
    const again = await db.transaction((sql) => sql.query("select 1 from public.audit_logs where action like 'settings.%'"));
    expect(again).toHaveLength(1);
  });

  it("goes back to people's own plans when turned off", async () => {
    await as(db, ADMIN, (sql) => setFreeForEveryone(sql, false));
    expect(await planOf(student)).toBe("free");
    expect(await canReadProLesson(student)).toBe(false);
    const logs = await db.transaction((sql) =>
      sql.query<{ action: string }>("select action from public.audit_logs where action like 'settings.%' order by id"),
    );
    expect(logs.map((l) => l.action)).toEqual(["settings.free_for_everyone_on", "settings.free_for_everyone_off"]);
  });
});
