import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver } from "@/server/db/types";
import { freshDb } from "../support/db";

let driver: Driver;
beforeAll(async () => {
  driver = await freshDb();
});
afterAll(async () => driver.close());

// Guards against JSON being stored as a quoted string, which happened with
// one database client before parameters were cast through text.
describe("stored data shapes", () => {
  it("stores JSON fields as JSON arrays and objects", async () => {
    const rows = await driver.transaction((sql) =>
      sql.query<{ refs: string; defs: string; prefs: string; meta: string }>(
        `select (select jsonb_typeof("references") from public.lesson_bodies limit 1) as refs,
                (select jsonb_typeof(key_definitions) from public.lesson_bodies limit 1) as defs,
                (select jsonb_typeof(notification_prefs) from public.profiles limit 1) as prefs,
                (select jsonb_typeof(raw_user_meta_data) from auth.users limit 1) as meta`,
      ),
    );
    expect(rows[0]).toEqual({ refs: "array", defs: "array", prefs: "object", meta: "object" });
  });

  it("labels all seeded subjects and programmes as sample and unverified", async () => {
    const rows = await driver.transaction((sql) =>
      sql.query<{ subjects: number; sample: number; verified: number }>(
        `select (select count(*) from public.subjects)::int as subjects,
                (select count(*) from public.subjects where is_sample)::int as sample,
                (select count(*) from public.programmes where curriculum_verified)::int as verified`,
      ),
    );
    expect(rows[0]).toEqual({ subjects: 30, sample: 30, verified: 0 });
  });
});
