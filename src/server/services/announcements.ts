import "server-only";
import type { Sql } from "@/server/db";
import type { AnnouncementInput } from "@/lib/validation/announcements";
import type { ContentStatus } from "@/lib/validation/studio";
import { StudioError } from "./studio";

/** Announcements are written and published by administrators only; Row Level Security enforces that too. */

export type AnnouncementRow = AnnouncementInput & { id: string; status: ContentStatus; publishedAt: string | null; updatedAt: string };

export async function listAnnouncements(sql: Sql): Promise<AnnouncementRow[]> {
  const rows = await sql.query<{ id: string; title: string; body: string; audience: AnnouncementInput["audience"]; status: ContentStatus; published_at: string | null; updated_at: string }>(
    `select id, title, body, audience, status, published_at::text as published_at, updated_at::text as updated_at
     from public.announcements where public.is_admin() order by coalesce(published_at, created_at) desc limit 200`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, body: r.body, audience: r.audience, status: r.status, publishedAt: r.published_at, updatedAt: r.updated_at }));
}

export async function loadAnnouncement(sql: Sql, id: string): Promise<AnnouncementRow | null> {
  return (await listAnnouncements(sql)).find((a) => a.id === id) ?? null;
}

export async function saveAnnouncement(sql: Sql, id: string | null, input: AnnouncementInput, userId: string): Promise<string> {
  if (id) {
    const rows = await sql.query<{ id: string }>(
      "update public.announcements set title = $2, body = $3, audience = $4 where id = $1 returning id",
      [id, input.title, input.body, input.audience],
    );
    if (!rows[0]) throw new StudioError("not_found", "That announcement wasn't found.");
    return rows[0].id;
  }
  const rows = await sql.query<{ id: string }>(
    "insert into public.announcements (title, body, audience, status, created_by) values ($1, $2, $3, 'draft', $4) returning id",
    [input.title, input.body, input.audience, userId],
  );
  return rows[0].id;
}

/** Publishes it and returns how many people were notified (zero when it was published before). */
export async function publishAnnouncement(sql: Sql, id: string): Promise<number> {
  const [r] = await sql.query<{ n: number }>("select public.publish_announcement($1) as n", [id]);
  return r?.n ?? 0;
}

export async function withdrawAnnouncement(sql: Sql, id: string): Promise<void> {
  const rows = await sql.query("update public.announcements set status = 'archived' where id = $1 returning id", [id]);
  if (!rows[0]) throw new StudioError("not_found", "That announcement wasn't found.");
}

export async function deleteAnnouncement(sql: Sql, id: string): Promise<void> {
  const rows = await sql.query("delete from public.announcements where id = $1 returning id", [id]);
  if (!rows[0]) throw new StudioError("not_found", "That announcement wasn't found.");
}
