import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver, Sql } from "@/server/db/types";
import { sendReminders } from "@/server/services/reminders";
import { createStudent, freshDb } from "../support/db";

let driver: Driver;
const system = <T,>(fn: (sql: Sql) => Promise<T>) => driver.transaction(fn);
const TZ = "Africa/Accra";

async function notes(userId: string) {
  return system((sql) => sql.query<{ kind: string; title: string; body: string }>("select kind, title, body from public.notifications where user_id = $1 and kind in ('study_reminders','revision_reminders','learning_goals') order by kind", [userId]));
}

let busy: string;
let quiet: string;
let optedOut: string;

beforeAll(async () => {
  driver = await freshDb();
  busy = await createStudent(driver, "Busy Student");
  quiet = await createStudent(driver, "Quiet Student");
  optedOut = await createStudent(driver, "Opted Out Student");
  await system(async (sql) => {
    const [card] = await sql.query<{ id: string }>("select id from public.flashcards limit 1");
    for (const u of [busy, optedOut]) {
      await sql.query("insert into public.study_tasks (user_id, title, due_on) values ($1, 'Revise the cardiac cycle', current_date - 1), ($1, 'Read about asepsis', current_date + 5)", [u]);
      await sql.query("insert into public.flashcard_reviews (user_id, flashcard_id, due_at) values ($1, $2, now() - interval '1 hour')", [u, card.id]);
      await sql.query("insert into public.activity_log (user_id, kind, seconds, occurred_at) values ($1, 'lesson_view', 300, now() - interval '3 days'), ($1, 'lesson_view', 120, now())", [u]);
    }
    await sql.query(
      `update public.profiles set notification_prefs = notification_prefs || '{"study_reminders": false, "revision_reminders": false, "learning_goals": false}'::jsonb where id = $1`,
      [optedOut],
    );
  });
});
afterAll(async () => {
  await driver.close();
});

describe("scheduled reminders", () => {
  it("sends study, revision and goal reminders to those who need them", async () => {
    await system((sql) => sendReminders(sql, TZ));
    const got = await notes(busy);
    expect(got.map((n) => n.kind)).toEqual(["learning_goals", "revision_reminders", "study_reminders"]);
    expect(got.find((n) => n.kind === "study_reminders")!.title).toBe("1 study task is due");
    expect(got.find((n) => n.kind === "study_reminders")!.body).toContain("cardiac cycle");
    expect(got.find((n) => n.kind === "learning_goals")!.body).toMatch(/studied \d+ of your 30 minutes/);
    // No tasks, no cards, no recent study: nothing to remind about.
    expect(await notes(quiet)).toHaveLength(0);
  });

  it("honours notification preferences", async () => {
    expect(await notes(optedOut)).toHaveLength(0);
  });

  it("never sends the same reminder twice in a day", async () => {
    const second = await system((sql) => sendReminders(sql, TZ));
    expect(second).toEqual({ study: 0, revision: 0, goals: 0 });
    expect(await notes(busy)).toHaveLength(3);
  });

  it("skips the goal reminder once today's goal is met", async () => {
    const met = await createStudent(driver, "Goal Met Student");
    await system((sql) => sql.query("insert into public.activity_log (user_id, kind, seconds) values ($1, 'lesson_view', 1900)", [met]));
    await system((sql) => sendReminders(sql, TZ));
    expect((await notes(met)).filter((n) => n.kind === "learning_goals")).toHaveLength(0);
  });
});
