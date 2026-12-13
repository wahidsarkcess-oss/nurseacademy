import { sampleLessons } from "@/content/sample/lessons";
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

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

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
        lessonId, l.html.trim(), JSON.stringify(l.keyDefinitions), JSON.stringify(l.concepts), JSON.stringify(l.theories),
        l.clinicalApplications, l.revisionNotes, JSON.stringify(l.references),
        [l.title, l.summary, stripHtml(l.html), l.revisionNotes].join(" "),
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
