import "server-only";
import type { Sql } from "@/server/db";

/**
 * Study, revision and goal reminders, sent by the scheduled job
 * (app/api/cron/reminders). Each reminder has a key with the date, so running
 * the job more than once a day never repeats one. Everyone's notification
 * preferences are honoured. Run with system rights.
 */
export type ReminderCounts = { study: number; revision: number; goals: number };

const wants = (key: string) => `coalesce((p.notification_prefs ->> '${key}')::boolean, true)`;

export async function sendReminders(sql: Sql, timeZone: string): Promise<ReminderCounts> {
  const [{ today }] = await sql.query<{ today: string }>("select ((now() at time zone $1)::date)::text as today", [timeZone]);

  const study = await sql.query(
    `insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
     select t.user_id, 'study_reminders',
            case when count(*) = 1 then '1 study task is due' else count(*) || ' study tasks are due' end,
            left(string_agg(t.title, '; ' order by t.due_on, t.created_at), 300),
            '/dashboard', 'study:' || $1
     from public.study_tasks t
     join public.profiles p on p.id = t.user_id
     where t.done_at is null and t.due_on is not null and t.due_on <= $1::date
       and p.is_active and ${wants("study_reminders")}
     group by t.user_id
     on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
     returning id`,
    [today],
  );

  const revision = await sql.query(
    `insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
     select r.user_id, 'revision_reminders',
            case when count(*) = 1 then '1 flashcard is ready to review' else count(*) || ' flashcards are ready to review' end,
            'Reviewing cards when they are due helps you remember them for longer.',
            '/flashcards', 'revision:' || $1
     from public.flashcard_reviews r
     join public.profiles p on p.id = r.user_id
     where r.due_at <= now() and p.is_active and ${wants("revision_reminders")}
     group by r.user_id
     on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
     returning id`,
    [today],
  );

  // Only for students who studied in the last two weeks and haven't met today's goal yet.
  const goals = await sql.query(
    `with today_time as (
       select a.user_id, sum(a.seconds)::int as seconds
       from public.activity_log a
       where (a.occurred_at at time zone $2)::date = $1::date
       group by a.user_id
     )
     insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
     select p.id, 'learning_goals', 'Your study goal for today',
            'You have studied ' || (coalesce(tt.seconds, 0) / 60) || ' of your ' || p.daily_goal_minutes || ' minutes today.',
            '/progress', 'goal:' || $1
     from public.profiles p
     left join today_time tt on tt.user_id = p.id
     where p.role = 'student' and p.is_active and ${wants("learning_goals")}
       and coalesce(tt.seconds, 0) < p.daily_goal_minutes * 60
       and exists (select 1 from public.activity_log a where a.user_id = p.id and a.occurred_at > now() - interval '14 days')
     on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
     returning id`,
    [today, timeZone],
  );

  return { study: study.length, revision: revision.length, goals: goals.length };
}
