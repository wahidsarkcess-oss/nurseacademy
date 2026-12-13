import { z } from "zod";
import { asUser } from "@/server/db";
import { apiUser, json } from "@/server/security/api";
import { offlineLesson } from "@/server/services/offline";

export const dynamic = "force-dynamic";
const slug = z.string().regex(/^[a-z0-9-]{1,120}$/);

/** A copy of one lesson for reading offline. Only lessons the person can read now. */
export async function GET(request: Request) {
  const user = await apiUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  const url = new URL(request.url);
  const parsed = z.object({ subject: slug, lesson: slug }).safeParse({ subject: url.searchParams.get("subject"), lesson: url.searchParams.get("lesson") });
  if (!parsed.success) return json({ error: "That lesson was not found." }, 404);
  const lesson = await asUser({ id: user.id, email: user.email }, (sql) => offlineLesson(sql, user.id, parsed.data.subject, parsed.data.lesson));
  if (!lesson) return json({ error: "That lesson was not found." }, 404);
  if (lesson === "locked") return json({ error: "This lesson is part of Student Pro." }, 403);
  return json({ lesson });
}
