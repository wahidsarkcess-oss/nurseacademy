import "server-only";
import { revalidatePath } from "next/cache";
import { allowedStatuses, type ContentStatus } from "@/lib/validation/studio";
import { requireRole } from "@/server/auth/current-user";
import { rateLimit } from "@/server/security/rate-limit";
import { StorageUnavailableError } from "@/server/storage";
import { toStudioError } from "@/server/services/studio";

/** Shared checks for content studio actions. The database checks again. */
export type Staff = Awaited<ReturnType<typeof requireRole>> & { role: "educator" | "admin" };
export type Fail = { ok: false; error: string; fieldErrors?: Record<string, string> };

export async function staff(): Promise<Staff | Fail> {
  const user = (await requireRole("educator", "admin")) as Staff;
  if (!(await rateLimit(`studio:${user.id}`, 240, 600))) return { ok: false, error: "Too many changes in a short time. Please wait a moment." };
  return user;
}

export function isFail(v: Staff | Fail): v is Fail {
  return "ok" in v;
}

export function failure(err: unknown, fallback: string): Fail {
  const known = toStudioError(err);
  if (known) return { ok: false, error: known.message };
  if (err instanceof StorageUnavailableError) return { ok: false, error: err.message };
  console.error(fallback, err);
  return { ok: false, error: fallback };
}

export function checkStatus(user: Staff, status: ContentStatus): Fail | null {
  return allowedStatuses(user.role).includes(status) ? null : { ok: false, error: "Only administrators can publish or archive content." };
}

export function refresh(...extra: string[]) {
  revalidatePath("/studio", "layout");
  revalidatePath("/learn", "layout");
  revalidatePath("/exams", "layout");
  for (const p of extra) revalidatePath(p, "layout");
}
