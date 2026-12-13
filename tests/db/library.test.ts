import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedId } from "@/server/db/ids";
import type { Driver, Sql } from "@/server/db/types";
import { collectionSchema, referenceTableSchema, skillSchema } from "@/lib/validation/studio";
import { gradeCard } from "@/server/services/flashcards";
import {
  deleteCollection,
  deleteReference,
  deleteSkill,
  listCollections,
  listSkillsForStudio,
  loadCollectionForEdit,
  loadReferenceForEdit,
  loadSkillForEdit,
  saveCollection,
  saveReference,
  saveSkill,
  setCollectionStatus,
  setSkillStatus,
} from "@/server/services/library";
import { recordPractice } from "@/server/services/skills";
import { StudioError, toStudioError } from "@/server/services/studio";
import { ADMIN, as, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
const FUNDAMENTALS = seedId("subject:fundamentals-of-nursing");

async function run<T>(userId: string, fn: (sql: Sql) => Promise<T>): Promise<T> {
  try {
    return await as(driver, userId, fn);
  } catch (err) {
    throw toStudioError(err) ?? err;
  }
}

const skill = (over: Record<string, unknown> = {}) =>
  skillSchema.parse({
    title: "Oral suctioning",
    slug: "oral-suctioning",
    category: "Airway",
    subjectId: FUNDAMENTALS,
    steps: [{ step: "Explain the procedure", rationale: "Consent and cooperation." }],
    equipment: ["Suction unit"],
    checklist: [{ text: "Checks suction pressure", critical: true }],
    isFree: true,
    ...over,
  });

beforeAll(async () => {
  driver = await freshDb();
});
afterAll(async () => {
  await driver.close();
});

describe("clinical skills in the studio", () => {
  it("lets an educator write a skill in their subject but not publish it", async () => {
    const id = await run(EDUCATOR, (sql) => saveSkill(sql, null, skill(), false));
    const loaded = await run(EDUCATOR, (sql) => loadSkillForEdit(sql, id));
    expect(loaded?.status).toBe("draft");
    expect(loaded?.isFree).toBe(false); // only administrators choose the plan
    expect(loaded?.checklist).toHaveLength(1);
    await expect(run(EDUCATOR, (sql) => setSkillStatus(sql, id, "published"))).rejects.toMatchObject({ code: "forbidden" });
    await run(EDUCATOR, (sql) => setSkillStatus(sql, id, "review"));
    await run(ADMIN, (sql) => setSkillStatus(sql, id, "published"));
  });

  it("refuses a skill outside the educator's subjects and seed skills they don't manage", async () => {
    await expect(run(EDUCATOR, (sql) => saveSkill(sql, null, skill({ slug: "no-subject", subjectId: "" }), false))).rejects.toMatchObject({ code: "forbidden" });
    const seeded = seedId("skill:hand-hygiene");
    expect(await run(EDUCATOR, (sql) => loadSkillForEdit(sql, seeded))).toBeNull();
    const rows = await run(EDUCATOR, (sql) => listSkillsForStudio(sql));
    expect(rows.find((r) => r.id === seeded)?.canEdit).toBe(false);
    expect(rows.find((r) => r.title === "Oral suctioning")?.canEdit).toBe(true);
  });

  it("keeps checklist item ids so students' ticks survive an edit, and protects practised skills", async () => {
    const id = (await run(ADMIN, (sql) => listSkillsForStudio(sql))).find((r) => r.title === "Oral suctioning")!.id;
    const before = (await run(ADMIN, (sql) => loadSkillForEdit(sql, id)))!;
    const itemId = before.checklist[0].id;
    await run(ADMIN, (sql) =>
      saveSkill(sql, id, skill({ checklist: [{ id: itemId, text: "Checks suction pressure is 80 to 120 mmHg", critical: true }, { text: "Documents secretions" }] }), true),
    );
    const after = (await run(ADMIN, (sql) => loadSkillForEdit(sql, id)))!;
    expect(after.checklist.map((c) => c.id)).toContain(itemId);
    expect(after.checklist).toHaveLength(2);
    expect(after.isFree).toBe(true);

    await as(driver, STUDENT, (sql) => recordPractice(sql, STUDENT, id));
    expect((await run(ADMIN, (sql) => loadSkillForEdit(sql, id)))!.usedBy).toBe(1);
    await expect(run(ADMIN, (sql) => deleteSkill(sql, id))).rejects.toMatchObject({ code: "conflict" });
  });

  it("deletes an unused skill", async () => {
    const id = await run(ADMIN, (sql) => saveSkill(sql, null, skill({ slug: "to-delete", title: "To delete" }), true));
    await run(ADMIN, (sql) => deleteSkill(sql, id));
    expect(await run(ADMIN, (sql) => loadSkillForEdit(sql, id))).toBeNull();
  });
});

describe("reference tables in the studio", () => {
  const table = referenceTableSchema.parse({
    title: "Adult pulse rates",
    slug: "adult-pulse-rates-test",
    category: "vital_signs",
    entries: [{ name: "Resting pulse", value: "60-100", unit: "beats/min" }],
    source: "Sample source for testing",
  });

  it("allows administrators only", async () => {
    await expect(run(EDUCATOR, (sql) => saveReference(sql, null, table))).rejects.toMatchObject({ code: "forbidden" });
    const id = await run(ADMIN, (sql) => saveReference(sql, null, table));
    const loaded = await run(ADMIN, (sql) => loadReferenceForEdit(sql, id));
    expect(loaded?.entries[0]).toEqual({ name: "Resting pulse", value: "60-100", unit: "beats/min", note: "" });
    expect(loaded?.reviewedOn).toBe("");
    expect(await run(EDUCATOR, (sql) => loadReferenceForEdit(sql, id))).toBeNull();
    await expect(run(EDUCATOR, (sql) => deleteReference(sql, id))).rejects.toBeInstanceOf(StudioError);
    await run(ADMIN, (sql) => deleteReference(sql, id));
  });

  it("requires a source and an https link", () => {
    expect(referenceTableSchema.safeParse({ ...table, source: "" }).success).toBe(false);
    expect(referenceTableSchema.safeParse({ ...table, sourceUrl: "http://x.example" }).success).toBe(false);
  });
});

describe("platform flashcard collections", () => {
  const deck = collectionSchema.parse({
    title: "Cranial nerves",
    subjectId: FUNDAMENTALS,
    cards: [
      { front: "CN I", back: "Olfactory" },
      { front: "CN II", back: "Optic" },
    ],
  });

  it("lets staff build a collection, keeps card ids, and only admins publish or delete", async () => {
    const id = await run(EDUCATOR, (sql) => saveCollection(sql, null, deck, false));
    const loaded = (await run(EDUCATOR, (sql) => loadCollectionForEdit(sql, id)))!;
    expect(loaded.cards).toHaveLength(2);
    const keepId = loaded.cards[0].id!;
    await run(EDUCATOR, (sql) =>
      saveCollection(sql, id, { ...deck, cards: [{ id: keepId, front: "CN I", back: "Olfactory nerve (smell)" }, { front: "CN III", back: "Oculomotor" }] }, false),
    );
    const edited = (await run(EDUCATOR, (sql) => loadCollectionForEdit(sql, id)))!;
    expect(edited.cards.map((c) => c.front)).toEqual(["CN I", "CN III"]);
    expect(edited.cards[0].id).toBe(keepId);
    await expect(run(EDUCATOR, (sql) => setCollectionStatus(sql, id, "published"))).rejects.toMatchObject({ code: "forbidden" });
    await run(ADMIN, (sql) => setCollectionStatus(sql, id, "published"));
    await run(ADMIN, (sql) => saveCollection(sql, id, { ...deck, isFree: true, cards: edited.cards }, true));
    await expect(run(EDUCATOR, (sql) => deleteCollection(sql, id))).rejects.toMatchObject({ code: "forbidden" });

    // Students can't see the studio list, and studying the collection protects it.
    expect(await run(STUDENT, (sql) => listCollections(sql))).toEqual([]);
    await expect(as(driver, STUDENT, (sql) => gradeCard(sql, STUDENT, keepId, "good"))).resolves.toBeTruthy();
    await expect(run(ADMIN, (sql) => deleteCollection(sql, id))).rejects.toMatchObject({ code: "conflict" });
    expect((await run(ADMIN, (sql) => loadCollectionForEdit(sql, id)))!.studiedBy).toBe(1);
  });

  it("never touches students' own decks", async () => {
    const own = await as(driver, STUDENT, async (sql) => {
      const [r] = await sql.query<{ id: string }>("insert into public.flashcard_decks (owner_id, title) values ($1, 'Mine') returning id", [STUDENT]);
      return r.id;
    });
    expect(await run(ADMIN, (sql) => loadCollectionForEdit(sql, own))).toBeNull();
    await expect(run(ADMIN, (sql) => saveCollection(sql, own, deck, true))).rejects.toMatchObject({ code: "not_found" });
  });
});
