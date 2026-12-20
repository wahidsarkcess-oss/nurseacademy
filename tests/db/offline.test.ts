import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Driver, Sql } from "@/server/db/types";
import { gradeCard } from "@/server/services/flashcards";
import { applySyncItem, offlineDeck, offlineLesson, offlineReference } from "@/server/services/offline";
import { as, createStudent, freshDb } from "../support/db";

let driver: Driver;
let student: string;
const system = <T,>(fn: (sql: Sql) => Promise<T>) => driver.transaction(fn);

type LessonRef = { id: string; slug: string; subject_slug: string };
let freeLesson: LessonRef;
let proLesson: LessonRef;
let freeDeck: string;
let proDeck: string;

beforeAll(async () => {
  driver = await freshDb();
  student = await createStudent(driver, "Offline Student");
  await system(async (sql) => {
    const pick = (free: boolean) =>
      sql.query<LessonRef>(
        `select l.id, l.slug, s.slug as subject_slug from public.lessons l join public.subjects s on s.id = l.subject_id
         where l.status = 'published' and l.is_free = $1 and exists (select 1 from public.lesson_bodies b where b.lesson_id = l.id)
         order by l.slug limit 1`,
        [free],
      );
    [freeLesson] = await pick(true);
    [proLesson] = await pick(false);
    [{ id: freeDeck }] = await sql.query<{ id: string }>("select id from public.flashcard_decks where owner_id is null and status = 'published' and is_free order by title limit 1");
    [{ id: proDeck }] = await sql.query<{ id: string }>("select id from public.flashcard_decks where owner_id is null and status = 'published' and not is_free order by title limit 1");
  });
});
afterAll(async () => {
  await driver.close();
});

describe("offline copies", () => {
  it("gives a free lesson's content and refuses a Pro lesson on a free account", async () => {
    const copy = await as(driver, student, (sql) => offlineLesson(sql, student, freeLesson.subject_slug, freeLesson.slug));
    expect(copy).not.toBe("locked");
    expect(copy && copy !== "locked" ? copy.html.length : 0).toBeGreaterThan(50);
    expect(Object.keys(copy as object)).not.toContain("notes");
    expect(await as(driver, student, (sql) => offlineLesson(sql, student, proLesson.subject_slug, proLesson.slug))).toBe("locked");
    expect(await as(driver, student, (sql) => offlineLesson(sql, student, "no-such-subject", "nothing"))).toBeNull();
  });

  it("gives a free deck with every card due and refuses a Pro deck", async () => {
    const deck = await as(driver, student, (sql) => offlineDeck(sql, student, freeDeck));
    expect(deck && deck !== "locked" && deck.cards.length).toBeGreaterThan(0);
    expect(deck && deck !== "locked" && deck.cards.every((c) => c.due)).toBe(true);
    expect(await as(driver, student, (sql) => offlineDeck(sql, student, proDeck))).toBe("locked");
  });
});

describe("offline reference tables", () => {
  it("gives a free table with its entries, source and review status, and refuses a Pro table on a free account", async () => {
    const copy = await as(driver, student, (sql) => offlineReference(sql, "adult-vital-signs"));
    expect(copy).not.toBe("locked");
    const table = copy && copy !== "locked" ? copy : null;
    expect(table?.entries.length).toBeGreaterThan(3);
    expect(table?.source).toMatch(/NurseAcademy/);
    expect(table?.reviewedOn).toBeNull();
    expect(await as(driver, student, (sql) => offlineReference(sql, "renal-function"))).toBe("locked");
    expect(await as(driver, student, (sql) => offlineReference(sql, "no-such-table"))).toBeNull();
  });
});

describe("applying offline work", () => {
  it("completes a lesson once, at the time it was done", async () => {
    const at = new Date(Date.now() - 2 * 3600_000).toISOString();
    const first = await as(driver, student, (sql) => applySyncItem(sql, student, { id: "a", kind: "lesson_complete", lessonId: freeLesson.id, at }));
    expect(first.status).toBe("applied");
    const again = await as(driver, student, (sql) => applySyncItem(sql, student, { id: "b", kind: "lesson_complete", lessonId: freeLesson.id, at }));
    expect(again.status).toBe("skipped");
    const [row] = await system((sql) => sql.query<{ completed_at: Date }>("select completed_at from public.lesson_progress where user_id = $1 and lesson_id = $2", [student, freeLesson.id]));
    expect(Math.abs(new Date(row.completed_at).getTime() - new Date(at).getTime())).toBeLessThan(1000);
    const locked = await as(driver, student, (sql) => applySyncItem(sql, student, { id: "c", kind: "lesson_complete", lessonId: proLesson.id, at }));
    expect(locked.status).toBe("rejected");
  });

  it("keeps the newer review when a device sends an older one", async () => {
    const deck = await as(driver, student, (sql) => offlineDeck(sql, student, freeDeck));
    const cardId = deck && deck !== "locked" ? deck.cards[0].id : "";
    // Reviewed online just now...
    await as(driver, student, (sql) => gradeCard(sql, student, cardId, "easy"));
    // ...then an older offline answer arrives.
    const older = new Date(Date.now() - 3600_000).toISOString();
    const stale = await as(driver, student, (sql) => applySyncItem(sql, student, { id: "d", kind: "card_grade", cardId, grade: "again", seconds: 5, at: older }));
    expect(stale.status).toBe("skipped");
    const [r] = await system((sql) => sql.query<{ last_grade: number }>("select last_grade from public.flashcard_reviews where user_id = $1 and flashcard_id = $2", [student, cardId]));
    expect(r.last_grade).toBe(5);
    // A card never reviewed online takes the offline answer.
    const other = deck && deck !== "locked" ? deck.cards[1].id : "";
    const ok = await as(driver, student, (sql) => applySyncItem(sql, student, { id: "e", kind: "card_grade", cardId: other, grade: "good", seconds: 5, at: older }));
    expect(ok.status).toBe("applied");
  });

  it("rejects work that is too old, dated in the future or for cards the person can't open", async () => {
    const tooOld = new Date(Date.now() - 40 * 86_400_000).toISOString();
    expect((await as(driver, student, (sql) => applySyncItem(sql, student, { id: "f", kind: "lesson_complete", lessonId: freeLesson.id, at: tooOld }))).status).toBe("rejected");
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect((await as(driver, student, (sql) => applySyncItem(sql, student, { id: "g", kind: "lesson_complete", lessonId: freeLesson.id, at: future }))).status).toBe("rejected");
    const [{ id: proCard }] = await system((sql) => sql.query<{ id: string }>("select id from public.flashcards where deck_id = $1 limit 1", [proDeck]));
    const res = await as(driver, student, (sql) => applySyncItem(sql, student, { id: "h", kind: "card_grade", cardId: proCard, grade: "good", seconds: 1, at: new Date().toISOString() }));
    expect(res.status).toBe("rejected");
  });
});
