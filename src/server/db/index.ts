import "server-only";
import { appMode, env } from "@/server/env";
import type { DbUser, Driver, Sql } from "./types";

export type { DbUser, Sql } from "./types";

type GlobalWithDb = typeof globalThis & { __nurseacademyDriver?: Promise<Driver> };
const g = globalThis as GlobalWithDb;

async function createDriver(): Promise<Driver> {
  if (appMode() === "production") {
    const { PostgresDriver } = await import("./postgres-driver");
    return new PostgresDriver(env.databaseUrl!);
  }
  const { createDemoDatabase } = await import("./demo-database");
  return createDemoDatabase();
}

/** One shared driver per server process (kept across hot reloads in development). */
export function getDriver(): Promise<Driver> {
  if (!g.__nurseacademyDriver) {
    g.__nurseacademyDriver = createDriver().catch((err) => {
      g.__nurseacademyDriver = undefined;
      throw err;
    });
  }
  return g.__nurseacademyDriver;
}

/**
 * Runs queries as a signed-in person. The transaction switches to the
 * "authenticated" role with their id in request.jwt.claims, exactly as
 * Supabase does, so Row Level Security decides what they can see and change.
 */
export async function asUser<T>(user: DbUser, fn: (sql: Sql) => Promise<T>): Promise<T> {
  const driver = await getDriver();
  return runAsUser(driver, user, fn);
}

export async function runAsUser<T>(driver: Driver, user: DbUser, fn: (sql: Sql) => Promise<T>): Promise<T> {
  return driver.transaction(async (sql) => {
    const claims = JSON.stringify({ sub: user.id, email: user.email ?? "", role: "authenticated" });
    await sql.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await sql.query("set local role authenticated");
    return fn(sql);
  });
}

/**
 * Runs queries with the server's own database rights, bypassing Row Level
 * Security. Use only for work no person does directly: seeding, verified
 * payments, rate limits and system notifications.
 */
export async function asSystem<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
  const driver = await getDriver();
  return driver.transaction(fn);
}
