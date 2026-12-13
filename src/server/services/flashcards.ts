import "server-only";
import { GRADE_QUALITY, schedule, type CardState, type Grade } from "@/lib/srs";
import type { Sql } from "@/server/db";

/**
 * Flashcards with spaced repetition. Every query runs as the signed-in
 * person, so Row Level Security decides which decks they can open: their own
 * decks, free platform decks, and Pro decks only with Student Pro. Review
 * scheduling is stored per person and per card.
 */

export class FlashcardError extends Error {
  constructor(
    public readonly code: "not_found" | "locked" | "invalid" | "limit",
    message: string,
  ) {
    super(message);
    this.name = "FlashcardError";
  }
}

/** New cards introduced per study session, so a big deck doesn't arrive all at once. */
export const NEW_CARDS_PER_SESSION = 20;
const SESSION_SIZE = 50;

export type DeckStats = { total: number; due: number; fresh: number; known: number; reviewed: number };

export type DeckListItem = {
  id: string;
  title: string;
  description: string;
  subjectTitle: string | null;
  isFree: boolean;
  isSample: boolean;
  isOwn: boolean;
  locked: boolean;
  stats: DeckStats;
};

type StatsRow = { deck_id: string; total: number; due: number; fresh: number; known: number; reviewed: number };

async function statsFor(sql: Sql, userId: string, deckIds: string[]): Promise<Map<string, DeckStats>> {
  if (deckIds.length === 0) return new Map();
  const rows = await sql.query<StatsRow>(
    `select f.deck_id,
            count(*)::int as total,
            count(*) filter (where r.flashcard_id is not null and r.due_at <= now())::int as due,
            count(*) filter (where r.flashcard_id is null)::int as fresh,
            count(*) filter (where r.known)::int as known,
            count(*) filter (where r.flashcard_id is not null)::int as reviewed
     from public.flashcards f
     left join public.flashcard_reviews r on r.flashcard_id = f.id and r.user_id = $1
     where f.deck_id = any($2::uuid[])
     group by f.deck_id`,
    [userId, deckIds],
  );
  return new Map(rows.map((r) => [r.deck_id, { total: r.total, due: r.due, fresh: r.fresh, known: r.known, reviewed: r.reviewed }]));
}

const EMPTY_STATS: DeckStats = { total: 0, due: 0, fresh: 0, known: 0, reviewed: 0 };

/** The caller's own decks first, then the platform collection. */
export async function listDecks(sql: Sql, userId: string): Promise<DeckListItem[]> {
  const own = await sql.query<{ id: string; title: string; description: string; subject_title: string | null }>(
    `select d.id, d.title, d.description, s.title as subject_title
     from public.flashcard_decks d left join public.subjects s on s.id = d.subject_id
     where d.owner_id = $1 order by d.updated_at desc`,
    [userId],
  );
  const platform = await sql.query<{
    id: string; title: string; description: string; subject_title: string | null;
    is_free: boolean; is_sample: boolean; card_count: number; locked: boolean;
  }>("select id, title, description, subject_title, is_free, is_sample, card_count, locked from public.deck_catalogue()");

  const openIds = [...own.map((d) => d.id), ...platform.filter((d) => !d.locked).map((d) => d.id)];
  const stats = await statsFor(sql, userId, openIds);

  return [
    ...own.map((d) => ({
      id: d.id, title: d.title, description: d.description, subjectTitle: d.subject_title,
      isFree: true, isSample: false, isOwn: true, locked: false,
      stats: stats.get(d.id) ?? EMPTY_STATS,
    })),
    ...platform.map((d) => ({
      id: d.id, title: d.title, description: d.description, subjectTitle: d.subject_title,
      isFree: d.is_free, isSample: d.is_sample, isOwn: false, locked: d.locked,
      stats: d.locked ? { ...EMPTY_STATS, total: d.card_count } : (stats.get(d.id) ?? EMPTY_STATS),
    })),
  ];
}

export type DeckCard = { id: string; front: string; back: string };

export type DeckDetail = {
  id: string;
  title: string;
  description: string;
  subjectId: string | null;
  subjectTitle: string | null;
  isOwn: boolean;
  isSample: boolean;
  stats: DeckStats;
  cards: DeckCard[];
};

export type DeckPage =
  | { kind: "open"; deck: DeckDetail }
  | { kind: "locked"; id: string; title: string; description: string; cardCount: number };

export async function loadDeck(sql: Sql, userId: string, deckId: string): Promise<DeckPage | null> {
  const [deck] = await sql.query<{
    id: string; title: string; description: string; subject_id: string | null; subject_title: string | null;
    owner_id: string | null; is_sample: boolean;
  }>(
    `select d.id, d.title, d.description, d.subject_id, s.title as subject_title, d.owner_id, d.is_sample
     from public.flashcard_decks d left join public.subjects s on s.id = d.subject_id
     where d.id = $1 and (d.owner_id = $2 or (d.owner_id is null and d.status = 'published'))`,
    [deckId, userId],
  );
  if (!deck) {
    const [locked] = await sql.query<{ id: string; title: string; description: string; card_count: number; locked: boolean }>(
      "select id, title, description, card_count, locked from public.deck_catalogue() where id = $1",
      [deckId],
    );
    if (locked?.locked) {
      return { kind: "locked", id: locked.id, title: locked.title, description: locked.description, cardCount: locked.card_count };
    }
    return null;
  }
  const cards = await sql.query<DeckCard>(
    "select id, front, back from public.flashcards where deck_id = $1 order by sort_order, created_at",
    [deckId],
  );
  const stats = (await statsFor(sql, userId, [deckId])).get(deckId) ?? EMPTY_STATS;
  return {
    kind: "open",
    deck: {
      id: deck.id, title: deck.title, description: deck.description,
      subjectId: deck.subject_id, subjectTitle: deck.subject_title,
      isOwn: deck.owner_id === userId, isSample: deck.is_sample, stats, cards,
    },
  };
}

export type StudyCard = DeckCard & { isNew: boolean };

/** Cards that are due now, then up to the daily quota of new cards. */
export async function studyQueue(sql: Sql, userId: string, deckId: string): Promise<StudyCard[]> {
  const page = await loadDeck(sql, userId, deckId);
  if (!page) throw new FlashcardError("not_found", "That deck was not found.");
  if (page.kind === "locked") throw new FlashcardError("locked", "This deck is part of Student Pro.");
  const due = await sql.query<DeckCard>(
    `select f.id, f.front, f.back from public.flashcards f
     join public.flashcard_reviews r on r.flashcard_id = f.id and r.user_id = $1
     where f.deck_id = $2 and r.due_at <= now()
     order by r.due_at limit $3`,
    [userId, deckId, SESSION_SIZE],
  );
  const fresh = await sql.query<DeckCard>(
    `select f.id, f.front, f.back from public.flashcards f
     where f.deck_id = $2
       and not exists (select 1 from public.flashcard_reviews r where r.flashcard_id = f.id and r.user_id = $1)
     order by f.sort_order, f.created_at limit $3`,
    [userId, deckId, Math.min(NEW_CARDS_PER_SESSION, Math.max(0, SESSION_SIZE - due.length))],
  );
  return [...due.map((c) => ({ ...c, isNew: false })), ...fresh.map((c) => ({ ...c, isNew: true }))];
}

export type GradeOutcome = { intervalDays: number; dueAt: string; known: boolean };

/** Longest time one card can add to study time, so a tab left open does not count as hours of study. */
export const MAX_SECONDS_PER_CARD = 120;

/**
 * Records one answer and schedules the card's next review.
 * `reviewedAt` is set for answers given offline and sent later: when the
 * server already holds a newer review of the card, the older one is skipped
 * (returns null) so a stale device never overwrites newer progress.
 */
export async function gradeCard(
  sql: Sql,
  userId: string,
  cardId: string,
  grade: Grade,
  secondsSpent = 0,
  reviewedAt?: Date,
): Promise<GradeOutcome | null> {
  const [card] = await sql.query<{ id: string; subject_id: string | null }>(
    `select f.id, d.subject_id from public.flashcards f join public.flashcard_decks d on d.id = f.deck_id
     where f.id = $1 and (d.owner_id = $2 or (d.owner_id is null and d.status = 'published'))`,
    [cardId, userId],
  );
  if (!card) throw new FlashcardError("not_found", "That card is not available to you.");
  const [prev] = await sql.query<{ ease: string; interval_days: number; repetitions: number; lapses: number; last_reviewed_at: Date | string | null }>(
    "select ease::text, interval_days, repetitions, lapses, last_reviewed_at from public.flashcard_reviews where user_id = $1 and flashcard_id = $2",
    [userId, cardId],
  );
  const at = reviewedAt ?? new Date();
  if (reviewedAt && prev?.last_reviewed_at && new Date(prev.last_reviewed_at).getTime() >= reviewedAt.getTime()) return null;
  const state: CardState = prev
    ? { ease: Number(prev.ease), intervalDays: prev.interval_days, repetitions: prev.repetitions, lapses: prev.lapses }
    : { ease: 2.5, intervalDays: 0, repetitions: 0, lapses: 0 };
  const next = schedule(state, grade, at);
  await sql.query(
    `insert into public.flashcard_reviews
       (user_id, flashcard_id, ease, interval_days, repetitions, lapses, last_grade, known, due_at, last_reviewed_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10::timestamptz)
     on conflict (user_id, flashcard_id) do update set
       ease = excluded.ease, interval_days = excluded.interval_days, repetitions = excluded.repetitions,
       lapses = excluded.lapses, last_grade = excluded.last_grade, known = excluded.known,
       due_at = excluded.due_at, last_reviewed_at = excluded.last_reviewed_at`,
    [userId, cardId, next.ease, next.intervalDays, next.repetitions, next.lapses, GRADE_QUALITY[grade], next.known, next.dueAt.toISOString(), at.toISOString()],
  );
  await sql.query(
    "insert into public.activity_log (user_id, kind, subject_id, ref_id, seconds, occurred_at) values ($1, 'flashcard_review', $2, $3, $4, $5::timestamptz)",
    [userId, card.subject_id, cardId, Math.min(Math.max(Math.round(secondsSpent), 0), MAX_SECONDS_PER_CARD), at.toISOString()],
  );
  return { intervalDays: next.intervalDays, dueAt: next.dueAt.toISOString(), known: next.known };
}

/** Cards due across every deck the caller can open, for the dashboard. */
export async function dueCardCount(sql: Sql, userId: string): Promise<number> {
  const [row] = await sql.query<{ n: number }>(
    `select count(*)::int as n from public.flashcard_reviews r
     join public.flashcards f on f.id = r.flashcard_id
     where r.user_id = $1 and r.due_at <= now()`,
    [userId],
  );
  return row?.n ?? 0;
}

// --- Personal decks --------------------------------------------------------

export type DeckInput = { title: string; description: string; subjectId: string | null };
export type CardInput = { front: string; back: string };

function limitError(err: unknown): never {
  const message = err instanceof Error ? err.message : "";
  if (/up to 100 personal decks|up to 500 cards/.test(message)) {
    throw new FlashcardError("limit", message.replace(/^.*?(You can|A deck)/, "$1"));
  }
  throw err;
}

async function ownDeck(sql: Sql, userId: string, deckId: string): Promise<void> {
  const [row] = await sql.query("select 1 from public.flashcard_decks where id = $1 and owner_id = $2", [deckId, userId]);
  if (!row) throw new FlashcardError("not_found", "You can only change your own decks.");
}

export async function createDeck(sql: Sql, userId: string, input: DeckInput): Promise<string> {
  try {
    const [row] = await sql.query<{ id: string }>(
      `insert into public.flashcard_decks (owner_id, subject_id, title, description, status)
       values ($1, $2, $3, $4, 'published') returning id`,
      [userId, input.subjectId, input.title, input.description],
    );
    return row!.id;
  } catch (err) {
    limitError(err);
  }
}

export async function updateDeck(sql: Sql, userId: string, deckId: string, input: DeckInput): Promise<void> {
  const rows = await sql.query(
    `update public.flashcard_decks set title = $3, description = $4, subject_id = $5
     where id = $1 and owner_id = $2 returning id`,
    [deckId, userId, input.title, input.description, input.subjectId],
  );
  if (rows.length === 0) throw new FlashcardError("not_found", "You can only change your own decks.");
}

export async function deleteDeck(sql: Sql, userId: string, deckId: string): Promise<void> {
  const rows = await sql.query("delete from public.flashcard_decks where id = $1 and owner_id = $2 returning id", [deckId, userId]);
  if (rows.length === 0) throw new FlashcardError("not_found", "You can only delete your own decks.");
}

export async function addCards(sql: Sql, userId: string, deckId: string, cards: CardInput[]): Promise<number> {
  await ownDeck(sql, userId, deckId);
  const [order] = await sql.query<{ n: number }>(
    "select coalesce(max(sort_order), 0)::int as n from public.flashcards where deck_id = $1",
    [deckId],
  );
  let sort = order?.n ?? 0;
  try {
    for (const card of cards) {
      sort += 1;
      await sql.query("insert into public.flashcards (deck_id, front, back, sort_order) values ($1, $2, $3, $4)", [deckId, card.front, card.back, sort]);
    }
  } catch (err) {
    limitError(err);
  }
  await sql.query("update public.flashcard_decks set updated_at = now() where id = $1", [deckId]);
  return cards.length;
}

export async function updateCard(sql: Sql, userId: string, cardId: string, input: CardInput): Promise<void> {
  const rows = await sql.query(
    `update public.flashcards f set front = $3, back = $4
     from public.flashcard_decks d
     where f.id = $1 and d.id = f.deck_id and d.owner_id = $2 returning f.id`,
    [cardId, userId, input.front, input.back],
  );
  if (rows.length === 0) throw new FlashcardError("not_found", "You can only change cards in your own decks.");
}

export async function deleteCard(sql: Sql, userId: string, cardId: string): Promise<void> {
  const rows = await sql.query(
    `delete from public.flashcards f using public.flashcard_decks d
     where f.id = $1 and d.id = f.deck_id and d.owner_id = $2 returning f.id`,
    [cardId, userId],
  );
  if (rows.length === 0) throw new FlashcardError("not_found", "You can only delete cards in your own decks.");
}

/** Clears the caller's own review history for one deck, so it starts fresh. */
export async function resetDeckProgress(sql: Sql, userId: string, deckId: string): Promise<number> {
  const rows = await sql.query(
    `delete from public.flashcard_reviews r using public.flashcards f
     where r.user_id = $1 and f.id = r.flashcard_id and f.deck_id = $2 returning r.flashcard_id`,
    [userId, deckId],
  );
  return rows.length;
}

/**
 * Parses pasted cards: one card per line, front and back separated by a tab,
 * " | " or " :: ". Returns the cards and the line numbers that could not be read.
 */
export function parseCardText(text: string): { cards: CardInput[]; skipped: number[] } {
  const cards: CardInput[] = [];
  const skipped: number[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const parts = line.split(/\t| \| | :: /);
    if (parts.length < 2) {
      skipped.push(i + 1);
      return;
    }
    const front = parts[0]!.trim();
    const back = parts.slice(1).join(" ").trim();
    if (!front || !back || front.length > 2000 || back.length > 4000) {
      skipped.push(i + 1);
      return;
    }
    cards.push({ front, back });
  });
  return { cards, skipped };
}
