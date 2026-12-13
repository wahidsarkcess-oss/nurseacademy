import { z } from "zod";
import { asUser } from "@/server/db";
import { apiUser, json } from "@/server/security/api";
import { offlineDeck } from "@/server/services/offline";

export const dynamic = "force-dynamic";

/** A copy of one flashcard deck for reviewing offline. */
export async function GET(request: Request) {
  const user = await apiUser();
  if (!user) return json({ error: "Please sign in." }, 401);
  const parsed = z.uuid().safeParse(new URL(request.url).searchParams.get("id"));
  if (!parsed.success) return json({ error: "That deck was not found." }, 404);
  const deck = await asUser({ id: user.id, email: user.email }, (sql) => offlineDeck(sql, user.id, parsed.data));
  if (!deck) return json({ error: "That deck was not found." }, 404);
  if (deck === "locked") return json({ error: "This deck is part of Student Pro." }, 403);
  return json({ deck });
}
