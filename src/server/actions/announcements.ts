"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldErrorsFrom, type ActionResult } from "@/lib/action-result";
import { announcementSchema } from "@/lib/validation/announcements";
import { asCurrentUser, requireRole } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";
import { deleteAnnouncement, publishAnnouncement, saveAnnouncement, withdrawAnnouncement } from "@/server/services/announcements";
import { failure } from "@/server/studio-guard";

const id = z.uuid();

async function admin() {
  const user = await requireRole("admin");
  if (!(await rateLimit(`admin:${user.id}`, 120, 600))) return null;
  return user;
}
const TOO_MANY = { ok: false as const, error: "Too many changes in a short time. Please wait a moment." };

function refresh() {
  revalidatePath("/admin/announcements", "layout");
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

export async function saveAnnouncementAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await admin();
  if (!user) return TOO_MANY;
  const parsed = z.object({ announcementId: id.nullable(), announcement: announcementSchema }).safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: fieldErrorsFrom(parsed.error.issues.map((i) => ({ ...i, path: i.path[0] === "announcement" ? i.path.slice(1) : i.path }))),
    };
  }
  try {
    const saved = await asCurrentUser((sql) => saveAnnouncement(sql, parsed.data.announcementId, parsed.data.announcement, user.id));
    refresh();
    return { ok: true, message: parsed.data.announcementId ? "Announcement saved." : "Saved as a draft. Nobody has been notified yet.", data: { id: saved } };
  } catch (err) {
    return failure(err, "The announcement couldn't be saved. Please try again.");
  }
}

export async function publishAnnouncementAction(input: unknown): Promise<ActionResult> {
  const user = await admin();
  if (!user) return TOO_MANY;
  const parsed = z.object({ announcementId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That announcement wasn't found." };
  try {
    const sent = await asCurrentUser((sql) => publishAnnouncement(sql, parsed.data.announcementId));
    refresh();
    return {
      ok: true,
      message:
        sent > 0
          ? `Published. ${sent === 1 ? "1 person was" : `${sent} people were`} notified.`
          : "Published. No new notifications were sent, because it was published before or no one in its audience wants announcement notifications.",
    };
  } catch (err) {
    return failure(err, "The announcement couldn't be published. Please try again.");
  }
}

export async function withdrawAnnouncementAction(input: unknown): Promise<ActionResult> {
  const user = await admin();
  if (!user) return TOO_MANY;
  const parsed = z.object({ announcementId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That announcement wasn't found." };
  try {
    await asCurrentUser((sql) => withdrawAnnouncement(sql, parsed.data.announcementId));
    refresh();
    return { ok: true, message: "Withdrawn. It no longer shows on anyone's Notifications page." };
  } catch (err) {
    return failure(err, "The announcement couldn't be withdrawn. Please try again.");
  }
}

export async function deleteAnnouncementAction(input: unknown): Promise<ActionResult> {
  const user = await admin();
  if (!user) return TOO_MANY;
  const parsed = z.object({ announcementId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That announcement wasn't found." };
  try {
    await asCurrentUser((sql) => deleteAnnouncement(sql, parsed.data.announcementId));
    refresh();
    return { ok: true, message: "Announcement deleted." };
  } catch (err) {
    return failure(err, "The announcement couldn't be deleted. Please try again.");
  }
}
