import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver, Sql } from "@/server/db/types";
import { announcementSchema } from "@/lib/validation/announcements";
import {
  deleteAnnouncement,
  listAnnouncements,
  publishAnnouncement,
  saveAnnouncement,
  withdrawAnnouncement,
} from "@/server/services/announcements";
import { StudioError, toStudioError } from "@/server/services/studio";
import { ADMIN, as, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;

async function run<T>(userId: string, fn: (sql: Sql) => Promise<T>): Promise<T> {
  try {
    return await as(driver, userId, fn);
  } catch (err) {
    throw toStudioError(err) ?? err;
  }
}

const input = (over: Record<string, unknown> = {}) =>
  announcementSchema.parse({ title: "Library hours", body: "The skills lab is open on Saturday.", audience: "student", ...over });

async function notesFor(userId: string, title: string) {
  return as(driver, userId, (sql) =>
    sql.query<{ id: string }>("select id from public.notifications where user_id = $1 and kind = 'announcements' and title = $2", [userId, title]),
  );
}

beforeAll(async () => {
  driver = await freshDb();
});
afterAll(async () => {
  await driver.close();
});

describe("announcements", () => {
  it("only administrators write them", async () => {
    await expect(run(EDUCATOR, (sql) => saveAnnouncement(sql, null, input(), EDUCATOR))).rejects.toThrow();
    await expect(run(STUDENT, (sql) => saveAnnouncement(sql, null, input(), STUDENT))).rejects.toThrow();
    const id = await run(ADMIN, (sql) => saveAnnouncement(sql, null, input({ title: "Draft only" }), ADMIN));
    expect(await run(STUDENT, (sql) => sql.query("select id from public.announcements where id = $1", [id]))).toHaveLength(0);
    await expect(run(EDUCATOR, (sql) => publishAnnouncement(sql, id))).rejects.toBeInstanceOf(StudioError);
  });

  it("notifies its audience once, honouring the announcements preference", async () => {
    await driver.transaction((sql) =>
      sql.query("update public.profiles set notification_prefs = notification_prefs || '{\"announcements\": true}' where id = $1", [STUDENT]),
    );
    const id = await run(ADMIN, (sql) => saveAnnouncement(sql, null, input({ title: "Exam week" }), ADMIN));
    const sent = await run(ADMIN, (sql) => publishAnnouncement(sql, id));
    expect(sent).toBeGreaterThanOrEqual(1);
    expect(await notesFor(STUDENT, "Exam week")).toHaveLength(1);
    expect(await notesFor(EDUCATOR, "Exam week")).toHaveLength(0);
    // Withdraw and publish again: nobody is notified twice.
    await run(ADMIN, (sql) => withdrawAnnouncement(sql, id));
    expect(await run(STUDENT, (sql) => sql.query("select id from public.announcements where id = $1", [id]))).toHaveLength(0);
    expect(await run(ADMIN, (sql) => publishAnnouncement(sql, id))).toBe(0);
    expect(await notesFor(STUDENT, "Exam week")).toHaveLength(1);
  });

  it("skips people who turned announcement notifications off", async () => {
    await driver.transaction((sql) =>
      sql.query("update public.profiles set notification_prefs = notification_prefs || '{\"announcements\": false}' where id = $1", [STUDENT]),
    );
    const id = await run(ADMIN, (sql) => saveAnnouncement(sql, null, input({ title: "Quiet one", audience: "all" }), ADMIN));
    await run(ADMIN, (sql) => publishAnnouncement(sql, id));
    expect(await notesFor(STUDENT, "Quiet one")).toHaveLength(0);
    expect(await notesFor(EDUCATOR, "Quiet one")).toHaveLength(1);
    // It still shows to the student as an announcement.
    expect(await run(STUDENT, (sql) => sql.query("select id from public.announcements where id = $1", [id]))).toHaveLength(1);
  });

  it("lets an administrator edit and delete, and logs the changes", async () => {
    const id = await run(ADMIN, (sql) => saveAnnouncement(sql, null, input({ title: "Typo" }), ADMIN));
    await run(ADMIN, (sql) => saveAnnouncement(sql, id, input({ title: "Fixed" }), ADMIN));
    expect((await run(ADMIN, (sql) => listAnnouncements(sql))).find((a) => a.id === id)?.title).toBe("Fixed");
    await run(ADMIN, (sql) => deleteAnnouncement(sql, id));
    expect((await run(ADMIN, (sql) => listAnnouncements(sql))).some((a) => a.id === id)).toBe(false);
    const logged = await run(ADMIN, (sql) =>
      sql.query<{ action: string }>("select action from public.audit_logs where entity_id = $1 order by created_at", [id]),
    );
    expect(logged.length).toBeGreaterThanOrEqual(2);
  });
});
