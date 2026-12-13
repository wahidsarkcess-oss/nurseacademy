import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sampleDecks } from "@/content/sample/flashcards";
import { seedId } from "@/server/db/ids";
import type { Driver } from "@/server/db/types";
import {
  addCards,
  createDeck,
  deleteCard,
  deleteDeck,
  dueCardCount,
  FlashcardError,
  gradeCard,
  listDecks,
  loadDeck,
  parseCardText,
  resetDeckProgress,
  studyQueue,
  updateCard,
} from "@/server/services/flashcards";
import { ADMIN, as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
let pro: string;
let other: string;
const deck = (slug: string) => seedId(`deck:${slug}`);
const card = (slug: string, n: number) => seedId(`card:${slug}:${n}`);
const FREE = "nursing-process";
const PRO = "maternal-health-basics";

beforeAll(async () => {
  driver = await freshDb();
  pro = await createStudent(driver, "Ama Pro");
  other = await createStudent(driver, "Yaw Other");
  await driver.transaction((sql) =>
    sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'test')", [pro]),
  );
}, 120_000);

afterAll(async () => {
  await driver?.close();
});

describe("sample decks", () => {
  it("are labelled as sample, have answers on every card and include both free and Pro decks", () => {
    expect(sampleDecks.length).toBeGreaterThanOrEqual(10);
    expect(sampleDecks.some((d) => d.isFree)).toBe(true);
    expect(sampleDecks.some((d) => !d.isFree)).toBe(true);
    for (const d of sampleDecks) {
      expect(d.cards.length).toBeGreaterThanOrEqual(10);
      for (const c of d.cards) {
        expect(c.front.length).toBeGreaterThan(5);
        expect(c.back.length).toBeGreaterThan(2);
      }
    }
  });
});

describe("deck access", () => {
  it("lists every platform deck, locking Pro decks for free accounts without showing their cards", async () => {
    const list = await as(driver, STUDENT, (sql) => listDecks(sql, STUDENT));
    expect(list.filter((d) => !d.isOwn)).toHaveLength(sampleDecks.length);
    const maternal = list.find((d) => d.id === deck(PRO))!;
    expect(maternal.locked).toBe(true);
    expect(maternal.stats.total).toBe(10);
    expect((await as(driver, STUDENT, (sql) => loadDeck(sql, STUDENT, deck(PRO))))?.kind).toBe("locked");
    const raw = await as(driver, STUDENT, (sql) => sql.query("select front from public.flashcards where deck_id = $1", [deck(PRO)]));
    expect(raw).toHaveLength(0);
    expect((await as(driver, pro, (sql) => loadDeck(sql, pro, deck(PRO))))?.kind).toBe("open");
  });

  it("refuses to study or grade a locked deck", async () => {
    await expect(as(driver, STUDENT, (sql) => studyQueue(sql, STUDENT, deck(PRO)))).rejects.toMatchObject({ code: "locked" });
    await expect(as(driver, STUDENT, (sql) => gradeCard(sql, STUDENT, card(PRO, 1), "good"))).rejects.toBeInstanceOf(FlashcardError);
    await expect(
      as(driver, STUDENT, (sql) =>
        sql.query("insert into public.flashcard_reviews (user_id, flashcard_id) values ($1, $2)", [STUDENT, card(PRO, 1)]),
      ),
    ).rejects.toThrow();
  });

  it("does not let students edit platform decks", async () => {
    await expect(as(driver, STUDENT, (sql) => updateCard(sql, STUDENT, card(FREE, 1), { front: "x", back: "y" }))).rejects.toMatchObject({ code: "not_found" });
    await as(driver, STUDENT, (sql) => sql.query("update public.flashcards set front = 'Changed' where id = $1", [card(FREE, 1)]));
    const [row] = await driver.transaction((sql) => sql.query<{ front: string }>("select front from public.flashcards where id = $1", [card(FREE, 1)]));
    expect(row?.front).not.toBe("Changed");
  });
});

describe("spaced repetition study", () => {
  it("starts with new cards, then schedules each grade and logs the review", async () => {
    const queue = await as(driver, STUDENT, (sql) => studyQueue(sql, STUDENT, deck(FREE)));
    expect(queue).toHaveLength(10);
    expect(queue.every((c) => c.isNew)).toBe(true);

    const again = await as(driver, STUDENT, (sql) => gradeCard(sql, STUDENT, card(FREE, 1), "again"));
    expect(again!.intervalDays).toBe(0);
    const good = await as(driver, STUDENT, (sql) => gradeCard(sql, STUDENT, card(FREE, 2), "good"));
    expect(good!.intervalDays).toBe(1);

    const next = await as(driver, STUDENT, (sql) => studyQueue(sql, STUDENT, deck(FREE)));
    expect(next.map((c) => c.id)).not.toContain(card(FREE, 2));
    expect(next.filter((c) => c.isNew)).toHaveLength(8);

    const page = await as(driver, STUDENT, (sql) => loadDeck(sql, STUDENT, deck(FREE)));
    if (page?.kind !== "open") throw new Error("expected open");
    expect(page.deck.stats).toMatchObject({ total: 10, fresh: 8, reviewed: 2 });
    const log = await as(driver, STUDENT, (sql) =>
      sql.query("select 1 from public.activity_log where user_id = $1 and kind = 'flashcard_review'", [STUDENT]),
    );
    expect(log.length).toBeGreaterThanOrEqual(2);
  });

  it("shows due cards once their time comes, first in the queue", async () => {
    await driver.transaction((sql) =>
      sql.query("update public.flashcard_reviews set due_at = now() - interval '1 hour' where user_id = $1 and flashcard_id = $2", [STUDENT, card(FREE, 2)]),
    );
    const queue = await as(driver, STUDENT, (sql) => studyQueue(sql, STUDENT, deck(FREE)));
    expect(queue[0]).toMatchObject({ id: card(FREE, 2), isNew: false });
    expect(await as(driver, STUDENT, (sql) => dueCardCount(sql, STUDENT))).toBeGreaterThanOrEqual(1);
  });

  it("keeps review history private and can reset it", async () => {
    const theirs = await as(driver, other, (sql) => sql.query("select 1 from public.flashcard_reviews where user_id = $1", [STUDENT]));
    expect(theirs).toHaveLength(0);
    const educatorView = await as(driver, EDUCATOR, (sql) => sql.query("select 1 from public.flashcard_reviews where user_id = $1", [STUDENT]));
    expect(educatorView).toHaveLength(0);
    const cleared = await as(driver, STUDENT, (sql) => resetDeckProgress(sql, STUDENT, deck(FREE)));
    expect(cleared).toBeGreaterThanOrEqual(2);
    const page = await as(driver, STUDENT, (sql) => loadDeck(sql, STUDENT, deck(FREE)));
    expect(page?.kind === "open" && page.deck.stats.reviewed).toBe(0);
  });
});

describe("personal decks", () => {
  it("creates, fills, edits and deletes a private deck", async () => {
    const id = await as(driver, STUDENT, (sql) =>
      createDeck(sql, STUDENT, { title: "My renal notes", description: "", subjectId: seedId("subject:pathophysiology") }),
    );
    const { cards, skipped } = parseCardText("What is GFR?\tFiltration rate of the kidneys\nNo separator here\nNephron :: The kidney's working unit\n\n");
    expect(skipped).toEqual([2]);
    expect(await as(driver, STUDENT, (sql) => addCards(sql, STUDENT, id, cards))).toBe(2);

    const page = await as(driver, STUDENT, (sql) => loadDeck(sql, STUDENT, id));
    if (page?.kind !== "open") throw new Error("expected open");
    expect(page.deck.isOwn).toBe(true);
    expect(page.deck.isSample).toBe(false);
    expect(page.deck.cards.map((c) => c.front)).toEqual(["What is GFR?", "Nephron"]);

    expect(await as(driver, other, (sql) => loadDeck(sql, other, id))).toBeNull();
    expect(await as(driver, EDUCATOR, (sql) => loadDeck(sql, EDUCATOR, id))).toBeNull();
    await expect(as(driver, other, (sql) => addCards(sql, other, id, [{ front: "a", back: "b" }]))).rejects.toMatchObject({ code: "not_found" });

    await as(driver, STUDENT, (sql) => updateCard(sql, STUDENT, page.deck.cards[0]!.id, { front: "Define GFR", back: "Glomerular filtration rate" }));
    await as(driver, STUDENT, (sql) => deleteCard(sql, STUDENT, page.deck.cards[1]!.id));
    await expect(as(driver, other, (sql) => deleteDeck(sql, other, id))).rejects.toMatchObject({ code: "not_found" });
    await as(driver, STUDENT, (sql) => deleteDeck(sql, STUDENT, id));
    expect(await as(driver, STUDENT, (sql) => loadDeck(sql, STUDENT, id))).toBeNull();
  });

  it("will not let a personal deck pose as sample content or as another person's", async () => {
    await expect(
      as(driver, STUDENT, (sql) =>
        sql.query("insert into public.flashcard_decks (owner_id, title, is_sample) values ($1, 'Fake', true)", [STUDENT]),
      ),
    ).rejects.toThrow();
    await expect(
      as(driver, STUDENT, (sql) => sql.query("insert into public.flashcard_decks (owner_id, title) values ($1, 'Theirs')", [other])),
    ).rejects.toThrow();
    await expect(
      as(driver, STUDENT, (sql) => sql.query("insert into public.flashcard_decks (owner_id, title, status) values (null, 'Platform', 'published')")),
    ).rejects.toThrow();
  });

  it("lets staff draft platform decks but only administrators publish them", async () => {
    await as(driver, EDUCATOR, (sql) => sql.query("insert into public.flashcard_decks (owner_id, title) values (null, 'Educator draft')"));
    await expect(
      as(driver, EDUCATOR, (sql) => sql.query("insert into public.flashcard_decks (owner_id, title, status) values (null, 'Educator live', 'published')")),
    ).rejects.toThrow(/Only administrators/);
    await as(driver, ADMIN, (sql) => sql.query("insert into public.flashcard_decks (owner_id, title, status) values (null, 'Admin live', 'published')"));
    const drafts = await as(driver, STUDENT, (sql) => sql.query("select 1 from public.flashcard_decks where title = 'Educator draft'"));
    expect(drafts).toHaveLength(0);
  });

  it("caps a personal deck at 500 cards", async () => {
    const id = await as(driver, pro, (sql) => createDeck(sql, pro, { title: "Big deck", description: "", subjectId: null }));
    await driver.transaction((sql) =>
      sql.query("insert into public.flashcards (deck_id, front, back) select $1, 'f' || g, 'b' || g from generate_series(1, 500) g", [id]),
    );
    await expect(as(driver, pro, (sql) => addCards(sql, pro, id, [{ front: "one more", back: "x" }]))).rejects.toMatchObject({ code: "limit" });
  });
});

describe("study time from flashcards", () => {
  it("counts the time spent on a card, capped so an idle tab does not count", async () => {
    const student = await createStudent(driver, "Timed Reviewer");
    await as(driver, student, (sql) => gradeCard(sql, student, card(FREE, 1), "good", 45));
    await as(driver, student, (sql) => gradeCard(sql, student, card(FREE, 2), "good", 5000));
    const rows = await as(driver, student, (sql) =>
      sql.query<{ seconds: number }>("select seconds from public.activity_log where user_id = $1 and kind = 'flashcard_review' order by id", [student]),
    );
    expect(rows.map((r) => r.seconds)).toEqual([45, 120]);
  });
});
