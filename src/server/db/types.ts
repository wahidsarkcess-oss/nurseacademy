/** A connection or transaction that can run parameterised SQL. */
export interface Sql {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Driver {
  /** Runs fn inside one transaction. Rolls back if fn throws. */
  transaction<T>(fn: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Who a query runs for. Every user query is checked by Row Level Security. */
export interface DbUser {
  id: string;
  email?: string;
}
