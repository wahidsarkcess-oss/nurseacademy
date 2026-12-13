import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sampleReferences } from "@/content/sample/references";
import { sampleSkills } from "@/content/sample/skills";
import { seedId } from "@/server/db/ids";
import type { Driver } from "@/server/db/types";
import { search } from "@/server/services/learning";
import { listReferences, loadReference } from "@/server/services/references";
import {
  listSkills,
  loadSkill,
  markSelfAssessedCompetent,
  recordPractice,
  saveChecklist,
  SkillError,
} from "@/server/services/skills";
import { ADMIN, as, createStudent, EDUCATOR, freshDb, STUDENT } from "../support/db";

let driver: Driver;
let pro: string;
let other: string;

const skill = (slug: string) => seedId(`skill:${slug}`);
const FREE = "hand-hygiene";
const PRO = "adult-basic-life-support";

beforeAll(async () => {
  driver = await freshDb();
  pro = await createStudent(driver, "Efua Pro");
  other = await createStudent(driver, "Kojo Other");
  await driver.transaction((sql) =>
    sql.query("insert into public.subscriptions (user_id, plan, status, provider) values ($1, 'pro', 'active', 'test')", [pro]),
  );
}, 120_000);

afterAll(async () => {
  await driver?.close?.();
});

describe("sample content", () => {
  it("seeds one labelled sample guide for every skills category, with every section filled", () => {
    expect(new Set(sampleSkills.map((s) => s.category)).size).toBe(15);
    for (const s of sampleSkills) {
      for (const field of ["definition", "purpose", "documentation", "evaluation"] as const) expect(s[field].length).toBeGreaterThan(10);
      for (const field of ["indications", "contraindications", "equipment", "preparation", "steps", "infectionPrevention", "complications", "references", "checklist", "quiz"] as const) {
        expect(s[field].length, `${s.slug} ${field}`).toBeGreaterThan(0);
      }
      for (const q of s.quiz) expect(q.answer).toBeLessThan(q.options.length);
      expect(s.checklist.some((c) => c.critical)).toBe(true);
    }
  });

  it("gives every reference table a population, source and caution where values could be misread", () => {
    for (const r of sampleReferences) {
      expect(r.population, r.slug).not.toBe("");
      expect(r.source, r.slug).not.toBe("");
      if (r.category !== "terminology") expect(r.caution, r.slug).not.toBe("");
    }
    const meds = sampleReferences.filter((r) => r.category === "medication");
    for (const m of meds) expect(JSON.stringify(m.entries)).not.toMatch(/\b\d+\s?(mg|mcg|g)\b/);
  });
});

describe("clinical skills access", () => {
  it("lists every published skill, with Pro guides locked on a free account", async () => {
    const list = await as(driver, STUDENT, (sql) => listSkills(sql, STUDENT));
    expect(list).toHaveLength(sampleSkills.length);
    expect(list.find((s) => s.slug === FREE)?.locked).toBe(false);
    expect(list.find((s) => s.slug === PRO)?.locked).toBe(true);
    const proList = await as(driver, pro, (sql) => listSkills(sql, pro));
    expect(proList.every((s) => !s.locked)).toBe(true);
  });

  it("opens free guides in full and shows only the summary of a locked guide", async () => {
    const open = await as(driver, STUDENT, (sql) => loadSkill(sql, STUDENT, FREE));
    expect(open?.kind).toBe("open");
    if (open?.kind !== "open") throw new Error("expected open");
    expect(open.skill.steps.length).toBeGreaterThan(3);
    expect(open.skill.checklist[0]).toMatchObject({ id: "item-1" });
    expect(open.skill.quiz.length).toBe(2);

    const locked = await as(driver, STUDENT, (sql) => loadSkill(sql, STUDENT, PRO));
    expect(locked?.kind).toBe("locked");
    const raw = await as(driver, STUDENT, (sql) => sql.query("select steps from public.clinical_skills where slug = $1", [PRO]));
    expect(raw).toHaveLength(0);
    expect(await as(driver, STUDENT, (sql) => loadSkill(sql, STUDENT, "no-such-skill"))).toBeNull();
    const pro1 = await as(driver, pro, (sql) => loadSkill(sql, pro, PRO));
    expect(pro1?.kind).toBe("open");
  });

  it("does not let students edit or publish skill guides", async () => {
    await expect(
      as(driver, STUDENT, (sql) => sql.query("update public.clinical_skills set title = 'Changed' where slug = $1", [FREE])),
    ).resolves.toBeDefined();
    const [row] = await driver.transaction((sql) =>
      sql.query<{ title: string }>("select title from public.clinical_skills where slug = $1", [FREE]),
    );
    expect(row?.title).not.toBe("Changed");
  });
});

describe("competency tracking", () => {
  it("saves ticks, moves the status along and refuses unknown items", async () => {
    const id = skill(FREE);
    const first = await as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, ["item-2", "item-1", "item-2"]));
    expect(first).toEqual({ status: "practising", checkedItems: ["item-1", "item-2"] });
    await expect(as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, ["item-99"]))).rejects.toBeInstanceOf(SkillError);
    const none = await as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, []));
    expect(none.status).toBe("learning");
  });

  it("only allows a competent mark once every item is ticked, and unticking removes it", async () => {
    const id = skill("measuring-vital-signs");
    await as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, ["item-1"]));
    await expect(as(driver, STUDENT, (sql) => markSelfAssessedCompetent(sql, STUDENT, id))).rejects.toMatchObject({ code: "incomplete" });
    const all = sampleSkills.find((s) => s.slug === "measuring-vital-signs")!.checklist.map((_, i) => `item-${i + 1}`);
    await as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, all));
    const done = await as(driver, STUDENT, (sql) => markSelfAssessedCompetent(sql, STUDENT, id));
    expect(done.status).toBe("self_assessed_competent");
    const still = await as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, all));
    expect(still.status).toBe("self_assessed_competent");
    const dropped = await as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, all.slice(1)));
    expect(dropped.status).toBe("practising");
  });

  it("records practice runs and logs the activity", async () => {
    const id = skill("standard-precautions-and-ppe");
    expect((await as(driver, STUDENT, (sql) => recordPractice(sql, STUDENT, id))).practiceCount).toBe(1);
    expect((await as(driver, STUDENT, (sql) => recordPractice(sql, STUDENT, id))).practiceCount).toBe(2);
    const log = await as(driver, STUDENT, (sql) =>
      sql.query("select 1 from public.activity_log where user_id = $1 and kind = 'skill_practice' and ref_id = $2", [STUDENT, id]),
    );
    expect(log).toHaveLength(2);
  });

  it("will not track a locked Pro skill on a free account, even with a direct insert", async () => {
    await expect(as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, skill(PRO), []))).rejects.toMatchObject({ code: "locked" });
    await expect(
      as(driver, STUDENT, (sql) =>
        sql.query("insert into public.skill_competencies (user_id, skill_id) values ($1, $2)", [STUDENT, skill(PRO)]),
      ),
    ).rejects.toThrow();
  });

  it("keeps competency records private and stops students writing the educator note", async () => {
    const id = skill(FREE);
    await as(driver, STUDENT, (sql) => saveChecklist(sql, STUDENT, id, ["item-1"]));
    const seen = await as(driver, other, (sql) => sql.query("select * from public.skill_competencies where user_id = $1", [STUDENT]));
    expect(seen).toHaveLength(0);
    await as(driver, other, (sql) =>
      sql.query("update public.skill_competencies set checked_items = '{}' where user_id = $1", [STUDENT]),
    );
    await expect(
      as(driver, other, (sql) => sql.query("insert into public.skill_competencies (user_id, skill_id) values ($1, $2)", [STUDENT, id])),
    ).rejects.toThrow();
    await expect(
      as(driver, STUDENT, (sql) =>
        sql.query("update public.skill_competencies set educator_note = 'Excellent' where user_id = $1 and skill_id = $2", [STUDENT, id]),
      ),
    ).rejects.toThrow();
    await expect(
      as(driver, STUDENT, (sql) => sql.query("select public.set_skill_educator_note($1, $2, 'Self praise')", [STUDENT, id])),
    ).rejects.toThrow();
    const [mine] = await as(driver, STUDENT, (sql) =>
      sql.query<{ checked_items: string[]; educator_note: string }>(
        "select checked_items, educator_note from public.skill_competencies where user_id = $1 and skill_id = $2",
        [STUDENT, id],
      ),
    );
    expect(mine).toMatchObject({ checked_items: ["item-1"], educator_note: "" });
  });

  it("lets an educator note a student they teach on a skill in their subjects only", async () => {
    const id = skill(FREE);
    // The seeded skills belong to a subject the demo educator doesn't manage.
    await expect(
      as(driver, EDUCATOR, (sql) => sql.query("select public.set_skill_educator_note($1, $2, 'Outside my subjects')", [STUDENT, id])),
    ).rejects.toThrow(/skills in your subjects/);
    await as(driver, ADMIN, (sql) =>
      sql.query("update public.clinical_skills set subject_id = $1 where id = $2", [seedId("subject:fundamentals-of-nursing"), id]),
    );
    await as(driver, EDUCATOR, (sql) => sql.query("select public.set_skill_educator_note($1, $2, 'Good technique on the thumbs.')", [STUDENT, id]));
    const seen = await as(driver, EDUCATOR, (sql) =>
      sql.query<{ educator_note: string }>("select educator_note from public.skill_competencies where user_id = $1 and skill_id = $2", [STUDENT, id]),
    );
    expect(seen[0]?.educator_note).toBe("Good technique on the thumbs.");
    await expect(
      as(driver, EDUCATOR, (sql) => sql.query("select public.set_skill_educator_note($1, $2, 'Hello')", [other, id])),
    ).rejects.toThrow();
    await as(driver, ADMIN, (sql) => sql.query("select public.set_skill_educator_note($1, $2, 'Admin note')", [other, id]));
    const page = await as(driver, STUDENT, (sql) => loadSkill(sql, STUDENT, FREE));
    expect(page?.kind === "open" && page.skill.competency?.educatorNote).toBe("Good technique on the thumbs.");
  });
});

describe("reference library", () => {
  it("lists every table and hides the values of Pro tables on a free account", async () => {
    const list = await as(driver, STUDENT, (sql) => listReferences(sql));
    expect(list).toHaveLength(sampleReferences.length);
    const renal = list.find((r) => r.slug === "renal-function")!;
    expect(renal.locked).toBe(true);
    expect(renal.searchText).toBe("");
    expect(list.find((r) => r.slug === "electrolytes")!.searchText).toContain("Potassium");
    expect((await as(driver, STUDENT, (sql) => loadReference(sql, "renal-function")))?.kind).toBe("locked");
    expect((await as(driver, pro, (sql) => loadReference(sql, "renal-function")))?.kind).toBe("open");
    expect(await as(driver, STUDENT, (sql) => loadReference(sql, "nope"))).toBeNull();
  });

  it("shows population, source and an honest review status", async () => {
    const page = await as(driver, STUDENT, (sql) => loadReference(sql, "full-blood-count"));
    if (page?.kind !== "open") throw new Error("expected open");
    expect(page.reference.population).toMatch(/Adults/);
    expect(page.reference.source).toMatch(/Sample/);
    expect(page.reference.reviewedOn).toBeNull();
    expect(page.reference.caution).toMatch(/vary/);
    expect(page.reference.entries.find((e) => e.name.startsWith("Platelets"))?.unit).toContain("10⁹/L");
  });

  it("only lets administrators change reference tables", async () => {
    await as(driver, EDUCATOR, (sql) => sql.query("update public.medical_references set title = 'Changed' where slug = 'electrolytes'"));
    const [row] = await driver.transaction((sql) =>
      sql.query<{ title: string }>("select title from public.medical_references where slug = 'electrolytes'"),
    );
    expect(row?.title).toBe("Serum electrolytes");
  });

  it("finds skills and tables from the main search without revealing locked values", async () => {
    const r = await as(driver, STUDENT, (sql) => search(sql, "hand hygiene"));
    expect(r.skills.map((s) => s.slug)).toContain(FREE);
    const pot = await as(driver, STUDENT, (sql) => search(sql, "potassium"));
    expect(pot.references.map((x) => x.slug)).toContain("electrolytes");
    // "triglycerides" appears only in the values of the Pro lipid table, not in its public summary.
    const tg = await as(driver, STUDENT, (sql) => search(sql, "triglycerides"));
    expect(tg.references.map((x) => x.slug)).not.toContain("lipid-profile");
    const tgPro = await as(driver, pro, (sql) => search(sql, "triglycerides"));
    expect(tgPro.references.map((x) => x.slug)).toContain("lipid-profile");
  });
});
