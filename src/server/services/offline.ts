import "server-only";
import type { Sql } from "@/server/db";
import { MAX_OFFLINE_AGE_DAYS, type OfflineDeck, type OfflineLesson, type OfflineReference, type SyncItem, type SyncResult } from "@/lib/offline/types";
import { FlashcardError, gradeCard, loadDeck } from "./flashcards";
import { loadLesson } from "./learning";
import { loadReference } from "./references";

/**
 * Offline copies of lessons and flashcard decks, and applying work done
 * offline once the device is back online. Everything runs as the signed-in
 * person, so Row Level Security decides what may be downloaded.
 * Personal notes and exam answer keys are never part of an offline copy.
 */
export async function offlineLesson(sql: Sql, userId: string, subjectSlug: string, lessonSlug: string): Promise<OfflineLesson | "locked" | null> {
  const lesson = await loadLesson(sql, userId, subjectSlug, lessonSlug);
  if (!lesson) return null;
  if (lesson.locked || !lesson.body) return "locked";
  const b = lesson.body;
  return {
    id: lesson.id,
    slug: lesson.slug,
    title: lesson.title,
    summary: lesson.summary,
    minutes: lesson.minutes,
    isSample: lesson.isSample,
    updatedAt: lesson.updatedAt,
    subject: { slug: lesson.subject.slug, title: lesson.subject.title },
    module: { title: lesson.module.title },
    html: b.html,
    keyDefinitions: b.keyDefinitions,
    concepts: b.concepts,
    theories: b.theories,
    clinicalApplications: b.clinicalApplications,
    revisionNotes: b.revisionNotes,
    references: b.references,
  };
}

/** A reference table the person can read now, for keeping on the device. */
export async function offlineReference(sql: Sql, slug: string): Promise<OfflineReference | "locked" | null> {
  const page = await loadReference(sql, slug);
  if (!page) return null;
  if (page.kind === "locked") return "locked";
  const r = page.reference;
  return {
    id: r.id,
    slug: r.slug,
    category: r.category,
    subcategory: r.subcategory,
    title: r.title,
    summary: r.summary,
    population: r.population,
    source: r.source,
    reviewedOn: r.reviewedOn,
    caution: r.caution,
    isSample: r.isSample,
    updatedAt: r.updatedAt,
    entries: r.entries,
  };
}

export async function offlineDeck(sql: Sql, userId: string, deckId: string): Promise<OfflineDeck | "locked" | null> {
  const page = await loadDeck(sql, userId, deckId);
  if (!page) return null;
  if (page.kind === "locked") return "locked";
  const due = await sql.query<{ flashcard_id: string; due: boolean }>(
    `select r.flashcard_id, r.due_at <= now() as due from public.flashcard_reviews r
     join public.flashcards f on f.id = r.flashcard_id
     where r.user_id = $1 and f.deck_id = $2`,
    [userId, deckId],
  );
  const dueById = new Map(due.map((d) => [d.flashcard_id, d.due]));
  const d = page.deck;
  return {
    id: d.id,
    title: d.title,
    description: d.description,
    subjectTitle: d.subjectTitle,
    isSample: d.isSample,
    // New cards (never reviewed) count as due.
    cards: d.cards.map((c) => ({ id: c.id, front: c.front, back: c.back, due: dueById.get(c.id) ?? true })),
  };
}

function checkTime(at: string, now: Date): Date | string {
  const t = new Date(at);
  if (Number.isNaN(t.getTime())) return "That record has no valid time.";
  if (t.getTime() > now.getTime() + 5 * 60_000) return "That record is dated in the future.";
  if (t.getTime() < now.getTime() - MAX_OFFLINE_AGE_DAYS * 86_400_000) return `Work saved more than ${MAX_OFFLINE_AGE_DAYS} days ago isn't applied.`;
  return t > now ? now : t;
}

/** Applies one piece of offline work. Call once per item, each in its own transaction. */
export async function applySyncItem(sql: Sql, userId: string, item: SyncItem, now = new Date()): Promise<SyncResult> {
  const at = checkTime(item.at, now);
  if (typeof at === "string") return { id: item.id, status: "rejected", message: at };

  if (item.kind === "card_grade") {
    try {
      const outcome = await gradeCard(sql, userId, item.cardId, item.grade, item.seconds, at);
      return outcome ? { id: item.id, status: "applied" } : { id: item.id, status: "skipped", message: "A newer review of this card was already saved." };
    } catch (err) {
      if (err instanceof FlashcardError) return { id: item.id, status: "rejected", message: err.message };
      throw err;
    }
  }

  const [lesson] = await sql.query<{ id: string; subject_id: string; readable: boolean }>(
    `select l.id, l.subject_id, exists (select 1 from public.lesson_bodies b where b.lesson_id = l.id) as readable
     from public.lessons l where l.id = $1 and l.status = 'published'`,
    [item.lessonId],
  );
  if (!lesson || !lesson.readable) return { id: item.id, status: "rejected", message: "That lesson is no longer available to you." };
  await sql.query("insert into public.enrolments (user_id, subject_id) values ($1, $2) on conflict do nothing", [userId, lesson.subject_id]);
  const [before] = await sql.query<{ status: string }>(
    "select status::text from public.lesson_progress where user_id = $1 and lesson_id = $2",
    [userId, lesson.id],
  );
  if (before?.status === "completed") return { id: item.id, status: "skipped", message: "This lesson was already complete." };
  await sql.query(
    `insert into public.lesson_progress (user_id, lesson_id, subject_id, status, progress_pct, completed_at, last_viewed_at)
     values ($1, $2, $3, 'completed', 100, $4::timestamptz, $4::timestamptz)
     on conflict (user_id, lesson_id) do update set
       status = 'completed', progress_pct = 100, completed_at = coalesce(public.lesson_progress.completed_at, excluded.completed_at),
       updated_at = now()`,
    [userId, lesson.id, lesson.subject_id, at.toISOString()],
  );
  await sql.query(
    "insert into public.activity_log (user_id, kind, subject_id, ref_id, occurred_at) values ($1, 'lesson_complete', $2, $3, $4::timestamptz)",
    [userId, lesson.subject_id, lesson.id, at.toISOString()],
  );
  return { id: item.id, status: "applied" };
}
