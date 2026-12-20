import { z } from "zod";
import { asUser } from "@/server/db";
import { apiUser, json } from "@/server/security/api";
import { offlineReference } from "@/server/services/offline";

export const dynamic = "force-dynamic";
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120);

/** A copy of one reference table for reading offline. Only tables the person can read now. */
export async function GET(request: Request) {
  const user = await apiUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  const parsed = slug.safeParse(new URL(request.url).searchParams.get("slug"));
  if (!parsed.success) return json({ error: "That reference table was not found." }, 404);
  const reference = await asUser({ id: user.id, email: user.email }, (sql) => offlineReference(sql, parsed.data));
  if (!reference) return json({ error: "That reference table was not found." }, 404);
  if (reference === "locked") return json({ error: "This table is part of Student Pro." }, 403);
  return json({ reference });
}
