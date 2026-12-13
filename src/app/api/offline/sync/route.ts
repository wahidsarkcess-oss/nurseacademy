import { revalidatePath } from "next/cache";
import { z } from "zod";
import { OFFLINE_GRADES, type SyncResult } from "@/lib/offline/types";
import { asUser } from "@/server/db";
import { rateLimit } from "@/server/security/rate-limit";
import { apiUser, json, sameOrigin } from "@/server/security/api";
import { applySyncItem } from "@/server/services/offline";

export const dynamic = "force-dynamic";

const itemSchema = z.discriminatedUnion("kind", [
  z.object({ id: z.string().min(1).max(64), kind: z.literal("lesson_complete"), lessonId: z.uuid(), at: z.string().max(40) }),
  z.object({
    id: z.string().min(1).max(64),
    kind: z.literal("card_grade"),
    cardId: z.uuid(),
    grade: z.enum(OFFLINE_GRADES),
    seconds: z.number().int().min(0).max(86_400),
    at: z.string().max(40),
  }),
]);
const bodySchema = z.object({ items: z.array(itemSchema).min(1).max(200) });

/** Applies work done offline (lessons completed, flashcards reviewed), oldest first. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Not allowed." }, 403);
  const user = await apiUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  if (!(await rateLimit(`offline-sync:${user.id}`, 60, 600))) return json({ error: "Too many requests. Please wait a moment." }, 429);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Not JSON." }, 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json({ error: "That sync request was not valid." }, 400);

  const items = [...parsed.data.items].sort((a, b) => a.at.localeCompare(b.at));
  const results: SyncResult[] = [];
  for (const item of items) {
    try {
      results.push(await asUser({ id: user.id, email: user.email }, (sql) => applySyncItem(sql, user.id, item)));
    } catch (err) {
      console.error("offline sync item failed", err);
      results.push({ id: item.id, status: "retry", message: "This item couldn't be saved yet." });
    }
  }
  if (results.some((r) => r.status === "applied")) {
    revalidatePath("/dashboard");
    revalidatePath("/progress");
    revalidatePath("/flashcards", "layout");
    revalidatePath("/learn", "layout");
  }
  return json({ results });
}
