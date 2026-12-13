import "server-only";
import type { Sql } from "@/server/db";

/**
 * Clinical skills centre. Every query runs as the signed-in person, so Row
 * Level Security decides which guides they can read and whose competency
 * records they can see. Writes go through the same rules: a student can only
 * track their own progress on skills they can read, and cannot touch the
 * educator note.
 */

export type CompetencyStatus = "learning" | "practising" | "self_assessed_competent";

export const COMPETENCY_LABELS: Record<CompetencyStatus, string> = {
  learning: "Learning",
  practising: "Practising",
  self_assessed_competent: "Self-assessed competent",
};

export class SkillError extends Error {
  constructor(
    public readonly code: "not_found" | "locked" | "invalid" | "incomplete",
    message: string,
  ) {
    super(message);
    this.name = "SkillError";
  }
}

export type SkillListItem = {
  id: string;
  slug: string;
  title: string;
  category: string;
  purpose: string;
  isFree: boolean;
  isSample: boolean;
  locked: boolean;
  status: CompetencyStatus | null;
  checked: number;
  total: number;
  practiceCount: number;
};

export async function listSkills(sql: Sql, userId: string): Promise<SkillListItem[]> {
  const rows = await sql.query<{
    id: string; slug: string; title: string; category: string; purpose: string; is_free: boolean; is_sample: boolean;
    locked: boolean; status: CompetencyStatus | null; checked: number | null; total: number | null; practice_count: number | null;
  }>(
    `select c.id, c.slug, c.title, c.category, c.purpose, c.is_free, c.is_sample, c.locked,
            sc.status, cardinality(sc.checked_items) as checked, sc.practice_count,
            (select coalesce(sum(jsonb_array_length(k.items)), 0)::int from public.skill_checklists k where k.skill_id = c.id) as total
     from public.skill_catalogue() c
     left join public.skill_competencies sc on sc.skill_id = c.id and sc.user_id = $1`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    category: r.category,
    purpose: r.purpose,
    isFree: r.is_free,
    isSample: r.is_sample,
    locked: r.locked,
    status: r.status,
    checked: r.checked ?? 0,
    total: r.total ?? 0,
    practiceCount: r.practice_count ?? 0,
  }));
}

export type ChecklistItem = { id: string; text: string; critical: boolean };
export type SkillStep = { step: string; rationale: string };
export type SkillQuizItem = { question: string; options: string[]; answer: number; explanation: string };
export type SkillReference = { title: string; note?: string; url?: string };

export type SkillDetail = {
  id: string;
  slug: string;
  title: string;
  category: string;
  isFree: boolean;
  isSample: boolean;
  definition: string;
  purpose: string;
  indications: string[];
  contraindications: string[];
  equipment: string[];
  preparation: string[];
  steps: SkillStep[];
  infectionPrevention: string[];
  complications: string[];
  documentation: string;
  evaluation: string;
  references: SkillReference[];
  quiz: SkillQuizItem[];
  checklist: ChecklistItem[];
  competency: {
    status: CompetencyStatus;
    checkedItems: string[];
    practiceCount: number;
    lastPractisedAt: string | null;
    educatorNote: string;
    updatedAt: string;
  } | null;
  updatedAt: string;
};

export type SkillPage =
  | { kind: "locked"; id: string; slug: string; title: string; category: string; purpose: string; isSample: boolean }
  | { kind: "open"; skill: SkillDetail };

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

/** Returns null when no published skill has this slug. */
export async function loadSkill(sql: Sql, userId: string, slug: string): Promise<SkillPage | null> {
  const [entry] = await sql.query<{
    id: string; slug: string; title: string; category: string; purpose: string; is_sample: boolean; locked: boolean;
  }>(`select id, slug, title, category, purpose, is_sample, locked from public.skill_catalogue() where slug = $1`, [slug]);

  // Staff can preview drafts, which the catalogue leaves out.
  const [row] = await sql.query<{
    id: string; slug: string; title: string; category: string; is_free: boolean; is_sample: boolean; definition: string;
    purpose: string; indications: string[]; contraindications: string[]; equipment: string[]; preparation: string[];
    steps: unknown; infection_prevention: string[]; complications: string[]; documentation: string; evaluation: string;
    references: unknown; quiz: unknown; updated_at: string;
  }>(
    `select id, slug, title, category, is_free, is_sample, definition, purpose, indications, contraindications, equipment,
            preparation, steps, infection_prevention, complications, documentation, evaluation, "references", quiz,
            updated_at::text
     from public.clinical_skills where slug = $1`,
    [slug],
  );

  if (!row) {
    if (!entry) return null;
    return { kind: "locked", id: entry.id, slug: entry.slug, title: entry.title, category: entry.category, purpose: entry.purpose, isSample: entry.is_sample };
  }

  const checklists = await sql.query<{ items: unknown }>(
    `select items from public.skill_checklists where skill_id = $1 order by created_at, id`,
    [row.id],
  );
  const checklist = checklists.flatMap((c) =>
    asArray<{ id?: unknown; text?: unknown; critical?: unknown }>(c.items)
      .filter((i) => typeof i.id === "string" && typeof i.text === "string")
      .map((i) => ({ id: i.id as string, text: i.text as string, critical: i.critical === true })),
  );

  const [comp] = await sql.query<{
    status: CompetencyStatus; checked_items: string[]; practice_count: number; last_practised_at: string | null;
    educator_note: string; updated_at: string;
  }>(
    `select status, checked_items, practice_count, last_practised_at::text, educator_note, updated_at::text
     from public.skill_competencies where user_id = $1 and skill_id = $2`,
    [userId, row.id],
  );

  return {
    kind: "open",
    skill: {
      id: row.id,
      slug: row.slug,
      title: row.title,
      category: row.category,
      isFree: row.is_free,
      isSample: row.is_sample,
      definition: row.definition,
      purpose: row.purpose,
      indications: row.indications,
      contraindications: row.contraindications,
      equipment: row.equipment,
      preparation: row.preparation,
      steps: asArray<SkillStep>(row.steps).filter((s) => typeof s?.step === "string"),
      infectionPrevention: row.infection_prevention,
      complications: row.complications,
      documentation: row.documentation,
      evaluation: row.evaluation,
      references: asArray<SkillReference>(row.references).filter((r) => typeof r?.title === "string"),
      quiz: asArray<SkillQuizItem>(row.quiz).filter(
        (q) => typeof q?.question === "string" && Array.isArray(q.options) && Number.isInteger(q.answer),
      ),
      checklist,
      competency: comp
        ? {
            status: comp.status,
            checkedItems: comp.checked_items.filter((id) => checklist.some((c) => c.id === id)),
            practiceCount: comp.practice_count,
            lastPractisedAt: comp.last_practised_at,
            educatorNote: comp.educator_note,
            updatedAt: comp.updated_at,
          }
        : null,
      updatedAt: row.updated_at,
    },
  };
}

async function readableChecklist(sql: Sql, skillId: string): Promise<ChecklistItem[]> {
  const skills = await sql.query<{ id: string }>(`select id from public.clinical_skills where id = $1`, [skillId]);
  if (!skills[0]) {
    const [entry] = await sql.query<{ locked: boolean }>(`select locked from public.skill_catalogue() where id = $1`, [skillId]);
    if (entry?.locked) throw new SkillError("locked", "This skill guide is part of Student Pro.");
    throw new SkillError("not_found", "That skill guide could not be found.");
  }
  const rows = await sql.query<{ items: unknown }>(`select items from public.skill_checklists where skill_id = $1`, [skillId]);
  return rows.flatMap((r) =>
    asArray<{ id?: unknown; text?: unknown; critical?: unknown }>(r.items)
      .filter((i) => typeof i.id === "string" && typeof i.text === "string")
      .map((i) => ({ id: i.id as string, text: i.text as string, critical: i.critical === true })),
  );
}

export type CompetencyUpdate = { status: CompetencyStatus; checkedItems: string[] };

/**
 * Saves which checklist items the student has ticked. Unknown item ids are
 * rejected. Status follows the ticks: none is learning, some is practising.
 * Unticking an item takes away a self-assessed competent mark.
 */
export async function saveChecklist(sql: Sql, userId: string, skillId: string, checkedItems: string[]): Promise<CompetencyUpdate> {
  const checklist = await readableChecklist(sql, skillId);
  const valid = new Set(checklist.map((c) => c.id));
  const unique = [...new Set(checkedItems)];
  if (unique.some((id) => !valid.has(id))) throw new SkillError("invalid", "That checklist item is not part of this skill.");
  const ordered = checklist.map((c) => c.id).filter((id) => unique.includes(id));

  const [current] = await sql.query<{ status: CompetencyStatus }>(
    `select status from public.skill_competencies where user_id = $1 and skill_id = $2`,
    [userId, skillId],
  );
  const allDone = ordered.length === checklist.length && checklist.length > 0;
  const status: CompetencyStatus =
    current?.status === "self_assessed_competent" && allDone ? "self_assessed_competent" : ordered.length ? "practising" : "learning";

  await sql.query(
    `insert into public.skill_competencies (user_id, skill_id, checked_items, status, updated_at)
     values ($1, $2, $3::text[], $4, now())
     on conflict (user_id, skill_id) do update
       set checked_items = excluded.checked_items, status = excluded.status, updated_at = now()`,
    [userId, skillId, ordered, status],
  );
  return { status, checkedItems: ordered };
}

/** Marks the skill as self-assessed competent. Every checklist item must be ticked first. */
export async function markSelfAssessedCompetent(sql: Sql, userId: string, skillId: string): Promise<CompetencyUpdate> {
  const checklist = await readableChecklist(sql, skillId);
  const [current] = await sql.query<{ checked_items: string[] }>(
    `select checked_items from public.skill_competencies where user_id = $1 and skill_id = $2`,
    [userId, skillId],
  );
  const ticked = new Set(current?.checked_items ?? []);
  if (checklist.length === 0 || checklist.some((c) => !ticked.has(c.id))) {
    throw new SkillError("incomplete", "Tick every checklist item before marking yourself as competent.");
  }
  await sql.query(
    `update public.skill_competencies set status = 'self_assessed_competent', updated_at = now()
     where user_id = $1 and skill_id = $2`,
    [userId, skillId],
  );
  return { status: "self_assessed_competent", checkedItems: checklist.map((c) => c.id) };
}

/** Records one completed run through practice mode. */
export async function recordPractice(sql: Sql, userId: string, skillId: string): Promise<{ practiceCount: number }> {
  await readableChecklist(sql, skillId);
  const [row] = await sql.query<{ practice_count: number }>(
    `insert into public.skill_competencies (user_id, skill_id, practice_count, status, last_practised_at, updated_at)
     values ($1, $2, 1, 'practising', now(), now())
     on conflict (user_id, skill_id) do update
       set practice_count = public.skill_competencies.practice_count + 1,
           status = case when public.skill_competencies.status = 'learning' then 'practising' else public.skill_competencies.status end,
           last_practised_at = now(), updated_at = now()
     returning practice_count`,
    [userId, skillId],
  );
  const [skill] = await sql.query<{ subject_id: string | null }>(`select subject_id from public.clinical_skills where id = $1`, [skillId]);
  await sql.query(
    `insert into public.activity_log (user_id, kind, subject_id, ref_id, seconds) values ($1, 'skill_practice', $2, $3, 0)`,
    [userId, skill?.subject_id ?? null, skillId],
  );
  return { practiceCount: row?.practice_count ?? 1 };
}
