import { PGlite } from "@electric-sql/pglite";
import type { Driver, Sql } from "./types";

/** In-process Postgres used for demo mode and tests. Data lives in memory. */
export class PGliteDriver implements Driver {
  constructor(readonly db: PGlite) {}

  static async create(): Promise<PGliteDriver> {
    const db = await PGlite.create({
      parsers: {
        1700: (v: string) => Number(v), // numeric
        20: (v: string) => Number(v), // bigint
        1082: (v: string) => v, // date stays "YYYY-MM-DD"
      },
    });
    return new PGliteDriver(db);
  }

  async exec(sql: string): Promise<void> {
    await this.db.exec(sql);
  }

  async transaction<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      const sql: Sql = {
        async query<R>(text: string, params?: unknown[]) {
          const res = await tx.query<R>(text, params as unknown[] | undefined);
          return res.rows;
        },
      };
      return fn(sql);
    });
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}
