import postgres from "postgres";
import type { Driver, Sql } from "./types";

/**
 * Connects to Supabase Postgres with DATABASE_URL. Use the transaction pooler
 * (port 6543) on serverless hosts; prepared statements are off for that reason.
 */
export class PostgresDriver implements Driver {
  private readonly client: postgres.Sql;

  constructor(url: string) {
    this.client = postgres(url, {
      prepare: false,
      max: Number(process.env.DATABASE_POOL_MAX ?? 5),
      idle_timeout: 20,
      connect_timeout: 15,
      types: {
        // Return numeric and bigint as numbers; values in this app are small.
        numeric: { to: 1700, from: [1700], serialize: String, parse: Number },
        bigint: { to: 20, from: [20], serialize: String, parse: Number },
        // Keep dates as "YYYY-MM-DD" strings, the same as the demo database.
        date: { to: 1082, from: [1082], serialize: String, parse: (v: string) => v },
      },
    });
  }

  async transaction<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
    const result = await this.client.begin(async (tx) => {
      const sql: Sql = {
        async query<R>(text: string, params: unknown[] = []) {
          const rows = await tx.unsafe(text, params as postgres.ParameterOrJSON<never>[]);
          return rows as unknown as R[];
        },
      };
      return fn(sql);
    });
    return result as T;
  }

  async close(): Promise<void> {
    await this.client.end({ timeout: 5 });
  }
}
