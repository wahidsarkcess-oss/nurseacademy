import { sampleLessons } from "@/content/sample/lessons";
import { hashPassword } from "@/server/auth/password";
import { seedId } from "./ids";
import type { Sql } from "./types";

/** The three demo accounts shown on the sign-in page in demo mode. */
import { DEMO_ACCOUNTS, demoUserId } from "./demo-accounts";

export { DEMO_ACCOUNTS, demoUserId };

/** Small deterministic random generator so demo records look the same each start. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * Creates the demo accounts and DEMO records for the demo student (progress,
 * study activity, tasks, notifications). Every figure on the demo student's
 * dashboard comes from these rows, and the dashboard labels them as demo records.
 */
export async function seedDemoAccounts(sql: Sql): Promise<void> {
  for (const a of DEMO_ACCOUNTS) {
    const id = demoUserId(a.role);
    await sql.query(
      `insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
       values ($1, $2, $3, now(), $4::text::jsonb) on conflict (id) do nothing`,
      [id, a.email, await hashPassword(a.password), JSON.stringify({ full_name: a.name })],
    );
    await sql.query(
      `update public.profiles set role = $2, is_demo = true, full_name = $3,
         institution_name = 'Demo Nursing Training College', programme_id = $4, academic_level_id = $5
       where id = $1`,
      [id, a.role, a.name, seedId("programme:BSC-NUR"), seedId("level:BSC-NUR:2")],
    );
  }

  const student = demoUserId("student");
  const educator = demoUserId("educator");

  // The demo educator manages three subjects.
  for (const slug of ["anatomy-and-physiology", "fundamentals-of-nursing", "pharmacology"]) {
    await sql.query(
      `insert into public.subject_educators (subject_id, educator_id) values ($1, $2) on conflict do nothing`,
      [seedId(`subject:${slug}`), educator],
    );
  }

  const enrolled = ["anatomy-and-physiology", "fundamentals-of-nursing", "pharmacology", "community-health-nursing", "nursing-ethics"];
  for (const slug of enrolled) {
    await sql.query(
      `insert into public.enrolments (user_id, subject_id, enrolled_at) values ($1, $2, now() - interval '21 days')
       on conflict do nothing`,
      [student, seedId(`subject:${slug}`)],
    );
  }

  // Lesson progress: some completed, one in progress.
  const progress: { subject: string; slug: string; status: "completed" | "in_progress"; daysAgo: number; pct: number }[] = [
    { subject: "anatomy-and-physiology", slug: "levels-of-structural-organisation", status: "completed", daysAgo: 12, pct: 100 },
    { subject: "fundamentals-of-nursing", slug: "the-nursing-process-overview", status: "completed", daysAgo: 6, pct: 100 },
    { subject: "fundamentals-of-nursing", slug: "hand-hygiene-and-standard-precautions", status: "completed", daysAgo: 3, pct: 100 },
    { subject: "nursing-ethics", slug: "four-principles-of-health-care-ethics", status: "in_progress", daysAgo: 1, pct: 45 },
  ];
  for (const p of progress) {
    const lesson = sampleLessons.find((l) => l.slug === p.slug)!;
    await sql.query(
      `insert into public.lesson_progress (user_id, lesson_id, subject_id, status, progress_pct, time_spent_seconds,
         last_viewed_at, completed_at)
       values ($1, $2, $3, $4::public.progress_status, $5, $6, now() - make_interval(days => $7::int),
               case when $4::text = 'completed' then now() - make_interval(days => $7::int) end)
       on conflict do nothing`,
      [student, seedId(`lesson:${p.subject}:${p.slug}`), seedId(`subject:${p.subject}`), p.status, p.pct, lesson.minutes * 60, p.daysAgo],
    );
  }

  // Study activity over the last three weeks, with a current streak of five days.
  const rand = rng(2026);
  const subjects = enrolled.map((s) => seedId(`subject:${s}`));
  for (let day = 20; day >= 0; day--) {
    const active = day <= 4 || rand() > 0.45;
    if (!active) continue;
    const sessions = 1 + Math.floor(rand() * 3);
    for (let i = 0; i < sessions; i++) {
      const minutes = 8 + Math.floor(rand() * 30);
      const subject = subjects[Math.floor(rand() * subjects.length)];
      await sql.query(
        `insert into public.activity_log (user_id, kind, subject_id, seconds, occurred_at)
         values ($1, 'lesson_view', $2, $3, date_trunc('day', now()) - make_interval(days => $4::int) + make_interval(hours => $5::int))`,
        [student, subject, minutes * 60, day, 8 + i * 4],
      );
    }
  }

  const tasks = [
    { title: "Revise the cardiac cycle before Thursday's quiz", subject: "anatomy-and-physiology", due: 2 },
    { title: "Read the lesson on homeostasis", subject: "anatomy-and-physiology", due: 4 },
    { title: "Write one SMART goal for a care plan", subject: "fundamentals-of-nursing", due: 6 },
  ];
  for (const [i, t] of tasks.entries()) {
    await sql.query(
      `insert into public.study_tasks (id, user_id, title, subject_id, due_on)
       values ($1, $2, $3, $4, current_date + $5::int) on conflict (id) do nothing`,
      [seedId(`demo-task:${i}`), student, t.title, seedId(`subject:${t.subject}`), t.due],
    );
  }

  const notifications = [
    { kind: "new_lessons", title: "New sample lesson: The rights of medication administration", link: "/learn/pharmacology/rights-of-medication-administration" },
    { kind: "study_reminders", title: "You planned 30 minutes of study today", link: "/dashboard" },
    { kind: "announcements", title: "Welcome to NurseAcademy", link: "/notifications" },
  ];
  for (const [i, n] of notifications.entries()) {
    await sql.query(
      `insert into public.notifications (id, user_id, kind, title, link, created_at)
       values ($1, $2, $3, $4, $5, now() - make_interval(hours => $6::int)) on conflict (id) do nothing`,
      [seedId(`demo-notification:${i}`), student, n.kind, n.title, n.link, i * 5 + 1],
    );
  }
}
