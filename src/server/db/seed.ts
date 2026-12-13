import { allSampleLessons as sampleLessons } from "@/content/sample";
import { htmlToText, sanitizeLessonHtml } from "@/server/content/sanitize";
import { isFreeSampleQuestion, sampleExaminations, sampleQuestions } from "@/content/sample/questions";
import { sampleDecks } from "@/content/sample/flashcards";
import { sampleReferences } from "@/content/sample/references";
import { sampleSkills } from "@/content/sample/skills";
import { sampleSubjects } from "@/content/sample/subjects";
import { seedId } from "./ids";
import type { Sql } from "./types";

const PROGRAMMES = [
  {
    code: "BSC-NUR",
    name: "BSc Nursing (sample structure)",
    description: "A four-year degree structure used to organise sample content. Not an official programme outline.",
    levels: 4,
    levelName: (n: number) => `Level ${n}00`,
  },
  {
    code: "DIP-RGN",
    name: "Diploma in General Nursing (sample structure)",
    description: "A three-year diploma structure used to organise sample content. Not an official programme outline.",
    levels: 3,
    levelName: (n: number) => `Year ${n}`,
  },
];


/**
 * Loads the clearly labelled SAMPLE content: programme structures, 30 subjects,
 * their modules and sample lessons. Safe to run more than once.
 */
export async function seedSampleContent(sql: Sql): Promise<void> {
  for (const [pi, p] of PROGRAMMES.entries()) {
    const programmeId = seedId(`programme:${p.code}`);
    await sql.query(
      `insert into public.programmes (id, code, name, description, curriculum_source, curriculum_verified, is_sample, sort_order)
       values ($1, $2, $3, $4, 'NurseAcademy sample mapping', false, true, $5)
       on conflict (id) do nothing`,
      [programmeId, p.code, p.name, p.description, pi],
    );
    for (let level = 1; level <= p.levels; level++) {
      const levelId = seedId(`level:${p.code}:${level}`);
      await sql.query(
        `insert into public.academic_levels (id, programme_id, name, ordinal) values ($1, $2, $3, $4)
         on conflict (id) do nothing`,
        [levelId, programmeId, p.levelName(level), level],
      );
      for (let sem = 1; sem <= 2; sem++) {
        await sql.query(
          `insert into public.semesters (id, academic_level_id, name, ordinal) values ($1, $2, $3, $4)
           on conflict (id) do nothing`,
          [seedId(`semester:${p.code}:${level}:${sem}`), levelId, `Semester ${sem}`, sem],
        );
      }
    }
  }

  for (const [si, s] of sampleSubjects.entries()) {
    const subjectId = seedId(`subject:${s.slug}`);
    const level = Math.min(s.level, 4);
    await sql.query(
      `insert into public.subjects (id, slug, title, code, category, summary, overview, objectives, icon, semester_id,
         related_slugs, "references", status, is_free, is_sample, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::text::jsonb, 'published', $13, true, $14)
       on conflict (id) do nothing`,
      [
        subjectId, s.slug, s.title, s.code, s.category, s.summary, s.overview, s.objectives, s.icon,
        seedId(`semester:BSC-NUR:${level}:${s.semester}`), s.related, JSON.stringify(s.references), s.isFree, si,
      ],
    );
    for (const [mi, m] of s.modules.entries()) {
      await sql.query(
        `insert into public.modules (id, subject_id, title, description, sort_order, status)
         values ($1, $2, $3, $4, $5, 'published') on conflict (id) do nothing`,
        [seedId(`module:${s.slug}:${mi}`), subjectId, m.title, m.description, mi],
      );
    }
  }

  const order = new Map<string, number>();
  for (const l of sampleLessons) {
    const subjectId = seedId(`subject:${l.subject}`);
    const moduleId = seedId(`module:${l.subject}:${l.module}`);
    const lessonId = seedId(`lesson:${l.subject}:${l.slug}`);
    const key = `${l.subject}:${l.module}`;
    const sortOrder = order.get(key) ?? 0;
    order.set(key, sortOrder + 1);
    await sql.query(
      `insert into public.lessons (id, module_id, subject_id, slug, title, summary, estimated_minutes, sort_order,
         status, is_free, is_sample, published_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'published', $9, true, now()) on conflict (id) do nothing`,
      [lessonId, moduleId, subjectId, l.slug, l.title, l.summary, l.minutes, sortOrder, l.isFree],
    );
    await sql.query(
      `insert into public.lesson_bodies (lesson_id, content_html, key_definitions, concepts, nursing_theories,
         clinical_applications, revision_notes, "references", search_text)
       values ($1, $2, $3::text::jsonb, $4::text::jsonb, $5::text::jsonb, $6, $7, $8::text::jsonb, $9) on conflict (lesson_id) do nothing`,
      [
        lessonId, sanitizeLessonHtml(l.html.trim()), JSON.stringify(l.keyDefinitions), JSON.stringify(l.concepts), JSON.stringify(l.theories),
        l.clinicalApplications, l.revisionNotes, JSON.stringify(l.references),
        [l.title, l.summary, htmlToText(l.html), l.revisionNotes].join(" "),
      ],
    );
    for (const [ai, a] of l.activities.entries()) {
      await sql.query(
        `insert into public.learning_activities (id, lesson_id, kind, title, body, sort_order)
         values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing`,
        [seedId(`activity:${l.subject}:${l.slug}:${ai}`), lessonId, a.kind, a.title, a.body, ai],
      );
    }
  }

  await seedSampleQuestions(sql);
  await seedSampleSkillsAndReferences(sql);
  await seedSampleFlashcards(sql);

  await sql.query(
    `insert into public.announcements (id, title, body, audience, status, published_at)
     values ($1, $2, $3, 'all', 'published', now()) on conflict (id) do nothing`,
    [
      seedId("announcement:welcome"),
      "Welcome to NurseAcademy",
      "All lessons and questions marked SAMPLE are practice material written for this app. They are not official Nursing and Midwifery Council of Ghana content. Always check against your course notes and current local protocols.",
    ],
  );
}

/** Stable ids for a sample question and its options, so seeding twice changes nothing. */
export function sampleQuestionIds(subject: string, index: number, optionCount: number) {
  return {
    id: seedId(`question:${subject}:${index}`),
    options: Array.from({ length: optionCount }, (_, j) => seedId(`question-option:${subject}:${index}:${j}`)),
  };
}

/** Loads the SAMPLE practice questions, their hidden answer keys and the sample practice exams. */
async function seedSampleQuestions(sql: Sql): Promise<void> {
  const perSubject = new Map<string, number>();
  for (const q of sampleQuestions) {
    const index = perSubject.get(q.subject) ?? 0;
    perSubject.set(q.subject, index + 1);
    const ids = sampleQuestionIds(q.subject, index, q.options.length);
    await sql.query(
      `insert into public.questions (id, subject_id, topic, type, difficulty, stem, scenario, status, is_free, is_sample)
       values ($1, $2, $3, $4::public.question_type, $5::public.difficulty_level, $6, $7, 'published', $8, true)
       on conflict (id) do nothing`,
      [ids.id, seedId(`subject:${q.subject}`), q.topic, q.type, q.difficulty, q.stem, q.scenario, isFreeSampleQuestion(q)],
    );
    for (const [j, label] of q.options.entries()) {
      await sql.query(
        `insert into public.question_options (id, question_id, label, sort_order) values ($1, $2, $3, $4)
         on conflict (id) do nothing`,
        [ids.options[j], ids.id, label, j],
      );
    }
    await sql.query(
      `insert into public.question_keys (question_id, correct_option_ids, accepted_answers, explanation)
       values ($1, $2::uuid[], $3::text[], $4) on conflict (question_id) do nothing`,
      [ids.id, q.correct.map((c) => ids.options[c]), q.accepted, q.explanation],
    );
  }

  for (const e of sampleExaminations) {
    await sql.query(
      `insert into public.examinations (id, title, description, subject_id, question_count, time_limit_minutes, difficulty,
         pass_mark, status, is_free, is_sample)
       values ($1, $2, $3, $4, $5, $6, $7::public.difficulty_level, $8, 'published', $9, true)
       on conflict (id) do nothing`,
      [
        seedId(`examination:${e.key}`), e.title, e.description, e.subject ? seedId(`subject:${e.subject}`) : null,
        e.questionCount, e.timeLimitMinutes, e.difficulty, e.passMark, e.isFree,
      ],
    );
  }
}

/** Stable id for a checklist item, so a student's ticks survive re-seeding. */
export function checklistItemId(index: number): string {
  return `item-${index + 1}`;
}

/** Loads the SAMPLE clinical skills guides, their checklists and the SAMPLE reference tables. */
async function seedSampleFlashcards(sql: Sql): Promise<void> {
  for (const deck of sampleDecks) {
    const deckId = seedId(`deck:${deck.slug}`);
    await sql.query(
      `insert into public.flashcard_decks (id, owner_id, subject_id, title, description, status, is_free, is_sample)
       values ($1, null, $2, $3, $4, 'published', $5, true)
       on conflict (id) do nothing`,
      [deckId, seedId(`subject:${deck.subject}`), deck.title, deck.description, deck.isFree],
    );
    for (const [i, card] of deck.cards.entries()) {
      await sql.query(
        `insert into public.flashcards (id, deck_id, front, back, sort_order) values ($1, $2, $3, $4, $5)
         on conflict (id) do nothing`,
        [seedId(`card:${deck.slug}:${i + 1}`), deckId, card.front, card.back, i + 1],
      );
    }
  }
}

async function seedSampleSkillsAndReferences(sql: Sql): Promise<void> {
  const subjectId = seedId("subject:clinical-nursing-skills");
  for (const s of sampleSkills) {
    const skillId = seedId(`skill:${s.slug}`);
    await sql.query(
      `insert into public.clinical_skills (id, slug, title, category, definition, purpose, indications, contraindications,
         equipment, preparation, steps, infection_prevention, complications, documentation, evaluation, "references",
         quiz, subject_id, status, is_free, is_sample)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::text::jsonb, $12, $13, $14, $15, $16::text::jsonb,
         $17::text::jsonb, $18, 'published', $19, true)
       on conflict (id) do nothing`,
      [
        skillId, s.slug, s.title, s.category, s.definition, s.purpose, s.indications, s.contraindications,
        s.equipment, s.preparation, JSON.stringify(s.steps), s.infectionPrevention, s.complications, s.documentation,
        s.evaluation, JSON.stringify(s.references), JSON.stringify(s.quiz), subjectId, s.isFree,
      ],
    );
    await sql.query(
      `insert into public.skill_checklists (id, skill_id, title, items) values ($1, $2, 'Competency checklist', $3::text::jsonb)
       on conflict (id) do nothing`,
      [
        seedId(`skill-checklist:${s.slug}`), skillId,
        JSON.stringify(s.checklist.map((c, i) => ({ id: checklistItemId(i), text: c.text, critical: Boolean(c.critical) }))),
      ],
    );
  }

  for (const r of sampleReferences) {
    await sql.query(
      `insert into public.medical_references (id, slug, category, subcategory, title, summary, entries, population, source,
         source_url, reviewed_on, caution, status, is_free, is_sample)
       values ($1, $2, $3, $4, $5, $6, $7::text::jsonb, $8, $9, null, null, $10, 'published', $11, true)
       on conflict (id) do nothing`,
      [seedId(`reference:${r.slug}`), r.slug, r.category, r.subcategory, r.title, r.summary, JSON.stringify(r.entries),
        r.population, r.source, r.caution, r.isFree],
    );
  }
}
