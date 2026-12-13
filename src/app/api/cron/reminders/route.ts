import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { asSystem } from "@/server/db";
import { env } from "@/server/env";
import { sendReminders } from "@/server/services/reminders";

export const dynamic = "force-dynamic";

function authorised(header: string | null): boolean {
  if (!env.cronSecret || !header) return false;
  const expected = Buffer.from(`Bearer ${env.cronSecret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/**
 * Sends the day's study, revision and goal reminders. Called by a scheduler
 * (vercel.json runs it daily) with "Authorization: Bearer <CRON_SECRET>".
 * Safe to call more than once a day: nobody gets the same reminder twice.
 */
export async function GET(request: Request) {
  if (!env.cronSecret) return NextResponse.json({ error: "Scheduled jobs are not set up (CRON_SECRET is empty)." }, { status: 503 });
  if (!authorised(request.headers.get("authorization"))) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  const sent = await asSystem((sql) => sendReminders(sql, env.appTimezone));
  return NextResponse.json({ ok: true, sent });
}
