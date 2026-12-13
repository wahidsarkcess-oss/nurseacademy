import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { createDemoDatabase } from "@/server/db/demo-database";
import { migrationFiles } from "@/server/db/migrations";
import { PostgresDriver } from "@/server/db/postgres-driver";
import { seedSampleContent } from "@/server/db/seed";
import { seedDemoAccounts } from "@/server/db/seed-demo";
import { runAsUser } from "@/server/db";
import type { Driver, Sql } from "@/server/db/types";
import { demoUserId } from "@/server/db/demo-accounts";

export const STUDENT = demoUserId("student");
export const EDUCATOR = demoUserId("educator");
export const ADMIN = demoUserId("admin");

/**
 * A fresh database (migrations + sample content + demo accounts) for one test file.
 * By default this is the in-process demo database. When TEST_DATABASE_URL points
 * at a disposable PostgreSQL server, each test file gets its own new database
 * there instead, so the same tests prove the rules on real PostgreSQL.
 */
export async function freshDb(): Promise<Driver> {
  const serverUrl = process.env.TEST_DATABASE_URL;
  if (!serverUrl) return createDemoDatabase();
  const name = `na_test_${randomBytes(6).toString("hex")}`;
  const admin = postgres(serverUrl, { max: 1 });
  await admin.unsafe(`create database ${name}`);
  await admin.end();
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const setup = postgres(url.toString(), { max: 1 });
  for (const file of migrationFiles()) {
    // Roles are cluster-wide; the stand-in creates them only if missing.
    await setup.unsafe(file.sql);
  }
  await setup.end();
  const driver = new PostgresDriver(url.toString());
  await driver.transaction((sql) => seedSampleContent(sql));
  await driver.transaction((sql) => seedDemoAccounts(sql));
  return driver;
}

export function as<T>(driver: Driver, userId: string, fn: (sql: Sql) => Promise<T>): Promise<T> {
  return runAsUser(driver, { id: userId }, fn);
}

/** Creates an extra student account directly, as Supabase Auth would on sign-up. */
export async function createStudent(driver: Driver, name: string): Promise<string> {
  return driver.transaction(async (sql) => {
    const rows = await sql.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ($1, $2::text::jsonb, now()) returning id`,
      [`${name.toLowerCase().replace(/\W+/g, ".")}@example.com`, JSON.stringify({ full_name: name, role: "admin" })],
    );
    return rows[0].id;
  });
}
