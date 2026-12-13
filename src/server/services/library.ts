import "server-only";
import { randomUUID } from "node:crypto";
import type { Sql } from "@/server/db";
import type { ContentStatus, CollectionInput, ReferenceTableInput, SkillInput } from "@/lib/validation/studio";
import { normaliseReferences, StudioError } from "./studio";

/**
 * The content studio's library: clinical skills, reference tables and the
 * platform's own flashcard collections. Queries run as the signed-in person
 * under Row Level Security: educators edit skills in their subjects and any
 * platform collection; only administrators edit reference tables, publish,
 * archive, or delete collections.
 */

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

// ---------------------------------------------------------------------------
// Clinical skills

export type LibrarySkillRow = {
  id: string; title: string; category: string; subject: string | null; status: ContentStatus;
  isFree: boolean; isSample: boolean; canEdit: boolean; updatedAt: string;
};

export async function listSkillsForStudio(sql: Sql): Promise<LibrarySkillRow[]> {
  const rows = await sql.query<{
    id: string; title: string; category: string; subject: string | null; status: ContentStatus; is_free: boolean; is_sample: boolean;
    can_edit: boolean; updated_at: string;
  }>(
    `select k.id, k.title, k.category, s.title as subject, k.status, k.is_free, k.is_sample, k.updated_at::text as updated_at,
            (public.is_admin() or (k.subject_id is not null and public.can_manage_subject(k.subject_id))) as can_edit
     from public.clinical_skills k left join public.subjects s on s.id = k.subject_id
     order by k.category, k.title`,
  );
  return rows.map((r) => ({
    id: r.id, title: r.title, category: r.category, subject: r.subject, status: r.status, isFree: r.is_free,
    isSample: r.is_sample, canEdit: r.can_edit, updatedAt: r.updated_at,
  }));
}

export type LibrarySkillDetail = SkillInput & { id: string; status: ContentStatus; isSample: boolean; usedBy: number };

export async function loadSkillForEdit(sql: Sql, skillId: string): Promise<LibrarySkillDetail | null> {
  const [k] = await sql.query<{
    id: string; slug: string; title: string; category: string; subject_id: string | null; definition: string; purpose: string;
    indications: string[]; contraindications: string[]; equipment: string[]; preparation: string[]; steps: unknown;
    infection_prevention: string[]; complications: string[]; documentation: string; evaluation: string; references: unknown;
    status: ContentStatus; is_free: boolean; is_sample: boolean; used: number;
  }>(
    `select k.*, public.content_usage('skill', k.id) as used from public.clinical_skills k
     where k.id = $1 and (public.is_admin() or (k.subject_id is not null and public.can_manage_subject(k.subject_id)))`,
    [skillId],
  );
  if (!k) return null;
  const lists = await sql.query<{ items: unknown }>("select items from public.skill_checklists where skill_id = $1 order by created_at, id", [skillId]);
  const checklist = lists.flatMap((l) =>
    (Array.isArray(l.items) ? l.items : [])
      .filter((i: { id?: unknown; text?: unknown }) => typeof i?.id === "string" && typeof i?.text === "string")
      .map((i: { id: string; text: string; critical?: unknown }) => ({ id: i.id, text: i.text, critical: i.critical === true })),
  );
  const steps = (Array.isArray(k.steps) ? k.steps : [])
    .filter((s: { step?: unknown }) => typeof s?.step === "string")
    .map((s: { step: string; rationale?: unknown }) => ({ step: s.step, rationale: typeof s.rationale === "string" ? s.rationale : "" }));
  return {
    id: k.id, slug: k.slug, title: k.title, category: k.category, subjectId: k.subject_id ?? "", definition: k.definition,
    purpose: k.purpose, indications: strings(k.indications), contraindications: strings(k.contraindications),
    equipment: strings(k.equipment), preparation: strings(k.preparation), steps,
    infectionPrevention: strings(k.infection_prevention), complications: strings(k.complications),
    documentation: k.documentation, evaluation: k.evaluation, references: normaliseReferences(k.references),
    isFree: k.is_free, checklist, status: k.status, isSample: k.is_sample, usedBy: k.used,
  };
}

/**
 * Creates or updates a skill and its competency checklist. Checklist items
 * keep their ids, so the items students have already ticked stay ticked.
 */
export async function saveSkill(sql: Sql, skillId: string | null, input: SkillInput, canSetFree: boolean): Promise<string> {
  const checklist = input.checklist.map((c) => ({ id: c.id ?? randomUUID(), text: c.text, critical: c.critical }));
  const values = [
    input.slug, input.title, input.category, input.subjectId || null, input.definition, input.purpose, input.indications,
    input.contraindications, input.equipment, input.preparation, JSON.stringify(input.steps), input.infectionPrevention,
    input.complications, input.documentation, input.evaluation, JSON.stringify(input.references),
  ];
  let id = skillId;
  if (id) {
    const res = await sql.query<{ id: string }>(
      `update public.clinical_skills set slug = $2, title = $3, category = $4, subject_id = $5, definition = $6, purpose = $7,
              indications = $8, contraindications = $9, equipment = $10, preparation = $11, steps = $12::text::jsonb,
              infection_prevention = $13, complications = $14, documentation = $15, evaluation = $16, "references" = $17::text::jsonb,
              is_free = case when $18 then $19 else is_free end
       where id = $1 returning id`,
      [id, ...values, canSetFree, input.isFree],
    );
    if (!res.length) throw new StudioError("not_found", "That skill wasn't found, or you can't edit it.");
  } else {
    const [row] = await sql.query<{ id: string }>(
      `insert into public.clinical_skills (slug, title, category, subject_id, definition, purpose, indications, contraindications,
              equipment, preparation, steps, infection_prevention, complications, documentation, evaluation, "references", is_free, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text::jsonb, $12, $13, $14, $15, $16::text::jsonb, $17, 'draft') returning id`,
      [...values, canSetFree && input.isFree],
    );
    id = row.id;
  }
  const [existing] = await sql.query<{ id: string }>("select id from public.skill_checklists where skill_id = $1 order by created_at, id limit 1", [id]);
  if (existing) {
    await sql.query("update public.skill_checklists set items = $2::text::jsonb where id = $1", [existing.id, JSON.stringify(checklist)]);
    await sql.query("delete from public.skill_checklists where skill_id = $1 and id <> $2", [id, existing.id]);
  } else if (checklist.length) {
    await sql.query("insert into public.skill_checklists (skill_id, items) values ($1, $2::text::jsonb)", [id, JSON.stringify(checklist)]);
  }
  return id;
}

export async function setSkillStatus(sql: Sql, skillId: string, status: ContentStatus): Promise<void> {
  const res = await sql.query("update public.clinical_skills set status = $2::public.content_status where id = $1 returning id", [skillId, status]);
  if (!res.length) throw new StudioError("not_found", "That skill wasn't found, or you can't edit it.");
}

export async function deleteSkill(sql: Sql, skillId: string): Promise<void> {
  const res = await sql.query("delete from public.clinical_skills where id = $1 returning id", [skillId]);
  if (!res.length) throw new StudioError("not_found", "That skill wasn't found, or you can't delete it.");
}

// ---------------------------------------------------------------------------
// Reference tables (administrators edit; the database enforces it)

export type LibraryReferenceRow = { id: string; title: string; category: string; subcategory: string; status: ContentStatus; reviewedOn: string | null; isSample: boolean; isFree: boolean };

export async function listReferencesForStudio(sql: Sql): Promise<LibraryReferenceRow[]> {
  const rows = await sql.query<{ id: string; title: string; category: string; subcategory: string; status: ContentStatus; reviewed_on: string | null; is_sample: boolean; is_free: boolean }>(
    `select id, title, category, subcategory, status, reviewed_on::text as reviewed_on, is_sample, is_free
     from public.medical_references order by category, subcategory, title`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, category: r.category, subcategory: r.subcategory, status: r.status, reviewedOn: r.reviewed_on, isSample: r.is_sample, isFree: r.is_free }));
}

export type LibraryReferenceDetail = ReferenceTableInput & { id: string; status: ContentStatus; isSample: boolean };

export async function loadReferenceForEdit(sql: Sql, refId: string): Promise<LibraryReferenceDetail | null> {
  const [r] = await sql.query<{
    id: string; slug: string; title: string; category: ReferenceTableInput["category"]; subcategory: string; summary: string; entries: unknown;
    population: string; source: string; source_url: string | null; reviewed_on: string | null; caution: string; status: ContentStatus;
    is_free: boolean; is_sample: boolean;
  }>(
    `select id, slug, title, category, subcategory, summary, entries, population, source, source_url, reviewed_on::text as reviewed_on,
            caution, status, is_free, is_sample
     from public.medical_references where id = $1 and public.is_admin()`,
    [refId],
  );
  if (!r) return null;
  const entries = (Array.isArray(r.entries) ? r.entries : []).map((e: Record<string, unknown>) => ({
    name: String(e.name ?? e.term ?? ""),
    value: String(e.value ?? e.meaning ?? ""),
    unit: e.unit == null ? "" : String(e.unit),
    note: e.note == null ? "" : String(e.note),
  }));
  return {
    id: r.id, slug: r.slug, title: r.title, category: r.category, subcategory: r.subcategory, summary: r.summary, entries,
    population: r.population, source: r.source, sourceUrl: r.source_url ?? "", reviewedOn: r.reviewed_on ?? "", caution: r.caution,
    isFree: r.is_free, status: r.status, isSample: r.is_sample,
  };
}

export async function saveReference(sql: Sql, refId: string | null, input: ReferenceTableInput): Promise<string> {
  const entries = input.entries.map((e) => ({ name: e.name, value: e.value, ...(e.unit ? { unit: e.unit } : {}), ...(e.note ? { note: e.note } : {}) }));
  const values = [
    input.slug, input.title, input.category, input.subcategory, input.summary, JSON.stringify(entries), input.population, input.source,
    input.sourceUrl || null, input.reviewedOn || null, input.caution, input.isFree,
  ];
  if (refId) {
    const res = await sql.query<{ id: string }>(
      `update public.medical_references set slug = $2, title = $3, category = $4, subcategory = $5, summary = $6, entries = $7::text::jsonb,
              population = $8, source = $9, source_url = $10, reviewed_on = $11::date, caution = $12, is_free = $13
       where id = $1 returning id`,
      [refId, ...values],
    );
    if (!res.length) throw new StudioError("forbidden", "Only administrators can edit reference tables.");
    return refId;
  }
  const [row] = await sql.query<{ id: string }>(
    `insert into public.medical_references (slug, title, category, subcategory, summary, entries, population, source, source_url, reviewed_on, caution, is_free, status)
     values ($1, $2, $3, $4, $5, $6::text::jsonb, $7, $8, $9, $10::date, $11, $12, 'draft') returning id`,
    values,
  );
  return row.id;
}

export async function setReferenceStatus(sql: Sql, refId: string, status: ContentStatus): Promise<void> {
  const res = await sql.query("update public.medical_references set status = $2::public.content_status where id = $1 returning id", [refId, status]);
  if (!res.length) throw new StudioError("forbidden", "Only administrators can edit reference tables.");
}

export async function deleteReference(sql: Sql, refId: string): Promise<void> {
  const res = await sql.query("delete from public.medical_references where id = $1 returning id", [refId]);
  if (!res.length) throw new StudioError("forbidden", "Only administrators can delete reference tables.");
}

// ---------------------------------------------------------------------------
// Platform flashcard collections

export type LibraryCollectionRow = { id: string; title: string; subject: string | null; status: ContentStatus; cards: number; isFree: boolean; isSample: boolean };

export async function listCollections(sql: Sql): Promise<LibraryCollectionRow[]> {
  const rows = await sql.query<{ id: string; title: string; subject: string | null; status: ContentStatus; cards: number; is_free: boolean; is_sample: boolean }>(
    `select d.id, d.title, s.title as subject, d.status, d.is_free, d.is_sample,
            (select count(*)::int from public.flashcards f where f.deck_id = d.id) as cards
     from public.flashcard_decks d left join public.subjects s on s.id = d.subject_id
     where d.owner_id is null and public.is_staff()
     order by d.title`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, subject: r.subject, status: r.status, cards: r.cards, isFree: r.is_free, isSample: r.is_sample }));
}

export type LibraryCollectionDetail = CollectionInput & { id: string; status: ContentStatus; isSample: boolean; studiedBy: number };

export async function loadCollectionForEdit(sql: Sql, deckId: string): Promise<LibraryCollectionDetail | null> {
  const [d] = await sql.query<{ id: string; title: string; description: string; subject_id: string | null; status: ContentStatus; is_free: boolean; is_sample: boolean; used: number }>(
    `select id, title, description, subject_id, status, is_free, is_sample, public.content_usage('deck', id) as used
     from public.flashcard_decks where id = $1 and owner_id is null and public.is_staff()`,
    [deckId],
  );
  if (!d) return null;
  const cards = await sql.query<{ id: string; front: string; back: string }>(
    "select id, front, back from public.flashcards where deck_id = $1 order by sort_order, created_at, id",
    [deckId],
  );
  return {
    id: d.id, title: d.title, description: d.description, subjectId: d.subject_id ?? "", isFree: d.is_free, cards,
    status: d.status, isSample: d.is_sample, studiedBy: d.used,
  };
}

/**
 * Saves a collection and its cards. Cards keep their ids, so students'
 * review schedules carry over; removed cards are deleted.
 */
export async function saveCollection(sql: Sql, deckId: string | null, input: CollectionInput, canSetFree: boolean): Promise<string> {
  let id = deckId;
  if (id) {
    const res = await sql.query<{ id: string }>(
      `update public.flashcard_decks set title = $2, description = $3, subject_id = $4,
              is_free = case when $5 then $6 else is_free end
       where id = $1 and owner_id is null returning id`,
      [id, input.title, input.description, input.subjectId || null, canSetFree, input.isFree],
    );
    if (!res.length) throw new StudioError("not_found", "That collection wasn't found, or you can't edit it.");
  } else {
    const [row] = await sql.query<{ id: string }>(
      `insert into public.flashcard_decks (owner_id, title, description, subject_id, is_free, status)
       values (null, $1, $2, $3, $4, 'draft') returning id`,
      [input.title, input.description, input.subjectId || null, canSetFree && input.isFree],
    );
    id = row.id;
  }
  const keep = input.cards.map((c) => c.id).filter((x): x is string => Boolean(x));
  await sql.query("delete from public.flashcards where deck_id = $1 and not (id = any($2::uuid[]))", [id, keep]);
  for (const [i, c] of input.cards.entries()) {
    if (c.id) {
      const res = await sql.query("update public.flashcards set front = $3, back = $4, sort_order = $5 where id = $1 and deck_id = $2 returning id", [c.id, id, c.front, c.back, i]);
      if (res.length) continue;
    }
    await sql.query("insert into public.flashcards (deck_id, front, back, sort_order) values ($1, $2, $3, $4)", [id, c.front, c.back, i]);
  }
  return id;
}

export async function setCollectionStatus(sql: Sql, deckId: string, status: ContentStatus): Promise<void> {
  const res = await sql.query("update public.flashcard_decks set status = $2::public.content_status where id = $1 and owner_id is null returning id", [deckId, status]);
  if (!res.length) throw new StudioError("not_found", "That collection wasn't found, or you can't edit it.");
}

export async function deleteCollection(sql: Sql, deckId: string): Promise<void> {
  const res = await sql.query("delete from public.flashcard_decks where id = $1 and owner_id is null returning id", [deckId]);
  if (!res.length) throw new StudioError("forbidden", "Only administrators can delete collections.");
}
