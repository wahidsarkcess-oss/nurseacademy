import "server-only";
import { headers } from "next/headers";
import { asSystem } from "@/server/db";

/**
 * Fixed-window rate limit stored in the database, so it works across server
 * instances. Returns true when the request may go ahead.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const windowStart = new Date(Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000);
  const rows = await asSystem((sql) =>
    sql.query<{ hits: number }>(
      `insert into public.rate_limits (key, window_start, hits) values ($1, $2, 1)
       on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
       returning hits`,
      [key.slice(0, 200), windowStart],
    ),
  );
  // Occasionally clear old windows.
  if (Math.random() < 0.02) {
    await asSystem((sql) => sql.query("delete from public.rate_limits where window_start < now() - interval '1 day'"));
  }
  return rows[0].hits <= limit;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || "unknown";
}

/** Limits by IP address and, when given, by account email as well. */
export async function allowAttempt(action: string, email?: string, limit = 10, windowSeconds = 600): Promise<boolean> {
  const ip = await clientIp();
  const byIp = await rateLimit(`${action}:ip:${ip}`, limit * 3, windowSeconds);
  const byEmail = email ? await rateLimit(`${action}:email:${email}`, limit, windowSeconds) : true;
  return byIp && byEmail;
}
