-- Practice exams: starting, marking and reviewing attempts.
--
-- Students never read answer keys. An attempt is created by
-- start_practice_exam, answers are saved through the examination_answers
-- policies while the attempt is open, and submit_practice_exam marks the
-- attempt on the server. Keys and explanations are returned only by
-- practice_exam_review, and only once the attempt has been submitted.

create or replace function public.exam_normalise_answer(p text) returns text
language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9 ]+', ' ', 'g'), '\s+', ' ', 'g'))
$$;

create or replace function public.start_practice_exam(
  p_examination uuid default null,
  p_subject uuid default null,
  p_difficulty public.difficulty_level default null,
  p_question_count int default 10,
  p_time_limit_minutes int default null,
  p_randomise_options boolean default true,
  p_types public.question_type[] default null
) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_exam public.examinations%rowtype;
  v_full boolean;
  v_free_only boolean;
  v_title text;
  v_subject uuid := p_subject;
  v_difficulty public.difficulty_level := p_difficulty;
  v_count int := p_question_count;
  v_minutes int := p_time_limit_minutes;
  v_random_q boolean := true;
  v_random_o boolean := coalesce(p_randomise_options, true);
  v_types public.question_type[] := p_types;
  v_pass int := 50;
  v_sample boolean := false;
  v_ids uuid[];
  v_order jsonb;
  v_attempt uuid;
begin
  if v_user is null or not exists (select 1 from profiles where id = v_user and is_active) then
    raise exception 'NA_AUTH: sign in to take a practice exam' using errcode = '42501';
  end if;
  v_full := public.has_entitlement('full_exams');

  if p_examination is not null then
    select * into v_exam from examinations where id = p_examination;
    if not found or not (v_exam.status = 'published' or public.is_admin()
        or (v_exam.subject_id is not null and public.can_manage_subject(v_exam.subject_id))) then
      raise exception 'NA_NOT_FOUND: that practice exam is not available' using errcode = 'P0002';
    end if;
    if not v_exam.is_free and not v_full then
      raise exception 'NA_PLAN: this practice exam is part of Student Pro' using errcode = '42501';
    end if;
    v_title := v_exam.title;
    v_subject := v_exam.subject_id;
    v_difficulty := v_exam.difficulty;
    v_count := v_exam.question_count;
    v_minutes := v_exam.time_limit_minutes;
    v_random_q := v_exam.randomise_questions;
    v_random_o := v_exam.randomise_options;
    v_types := null;
    v_pass := v_exam.pass_mark;
    v_sample := v_exam.is_sample;
    -- A free exam draws only free questions, for every plan.
    v_free_only := v_exam.is_free;
  else
    if v_count is null or v_count < 1 or v_count > 100 then
      raise exception 'NA_INVALID: choose between 1 and 100 questions' using errcode = '22023';
    end if;
    if v_minutes is not null and (v_minutes < 1 or v_minutes > 300) then
      raise exception 'NA_INVALID: choose a time limit between 1 and 300 minutes' using errcode = '22023';
    end if;
    if v_subject is not null and not exists (
        select 1 from subjects s where s.id = v_subject and (s.status = 'published' or public.can_manage_subject(s.id))) then
      raise exception 'NA_NOT_FOUND: that subject is not available' using errcode = 'P0002';
    end if;
    v_free_only := not v_full;
    v_title := case when v_subject is null then 'Custom mixed practice'
                    else 'Custom practice: ' || (select title from subjects where id = v_subject) end;
  end if;

  if (select count(*) from examination_attempts where user_id = v_user and status = 'in_progress') >= 10 then
    raise exception 'NA_TOO_MANY: you have 10 unfinished practice exams. Submit one before starting another'
      using errcode = '54000';
  end if;

  v_ids := array(
    select q.id
    from questions q join subjects s on s.id = q.subject_id
    where q.status = 'published'
      and s.status = 'published'
      and (q.is_free or (v_full and not v_free_only))
      and (v_subject is null or q.subject_id = v_subject)
      and (v_difficulty is null or q.difficulty = v_difficulty)
      and (v_types is null or q.type = any (v_types))
      and exists (select 1 from question_keys k where k.question_id = q.id)
    order by case when v_random_q then random() else 0 end, s.sort_order, q.created_at, q.id
    limit v_count
  );
  if coalesce(cardinality(v_ids), 0) = 0 then
    raise exception 'NA_NO_QUESTIONS: no practice questions match those choices yet' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_object_agg(x.qid, x.opts), '{}'::jsonb) into v_order
  from (
    select o.question_id::text as qid,
           jsonb_agg(o.id order by case when v_random_o and q.type <> 'true_false' then random() else 0 end,
                     o.sort_order, o.id) as opts
    from question_options o join questions q on q.id = o.question_id
    where o.question_id = any (v_ids)
    group by o.question_id
  ) x;

  insert into examination_attempts (user_id, examination_id, title, config, question_ids, option_order, time_limit_seconds)
  values (
    v_user, p_examination, v_title,
    jsonb_build_object(
      'subject_id', v_subject, 'difficulty', v_difficulty, 'requested_count', v_count,
      'types', to_jsonb(v_types), 'randomise_questions', v_random_q, 'randomise_options', v_random_o,
      'pass_mark', v_pass, 'is_sample', v_sample, 'free_questions_only', v_free_only
    ),
    v_ids, v_order, case when v_minutes is null then null else v_minutes * 60 end
  )
  returning id into v_attempt;
  return v_attempt;
end
$$;

create or replace function public.submit_practice_exam(p_attempt uuid) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  a public.examination_attempts%rowtype;
  v_status public.attempt_status;
  v_elapsed int;
  v_taken int;
  v_score numeric;
  v_max numeric;
  v_pct numeric;
  v_breakdown jsonb;
  v_subjects uuid[];
  v_wants_note boolean;
begin
  select * into a from examination_attempts where id = p_attempt and user_id = v_user for update;
  if not found then
    raise exception 'NA_NOT_FOUND: that practice exam attempt was not found' using errcode = 'P0002';
  end if;
  if a.status <> 'in_progress' then
    return a.id;  -- already marked
  end if;

  v_elapsed := greatest(0, floor(extract(epoch from (now() - a.started_at)))::int);
  v_status := case when a.time_limit_seconds is not null and v_elapsed > a.time_limit_seconds + 30
                   then 'expired' else 'submitted' end;
  v_taken := case when a.time_limit_seconds is null then v_elapsed else least(v_elapsed, a.time_limit_seconds) end;

  -- Every question gets an answer row so unanswered questions are marked wrong.
  insert into examination_answers (attempt_id, question_id)
  select a.id, qid from unnest(a.question_ids) as qid
  on conflict (attempt_id, question_id) do nothing;

  update examination_answers ea
  set is_correct = m.is_correct,
      score = case when m.is_correct then 1 when m.is_correct = false then 0 end
  from (
    select ea2.question_id,
      case
        when k.question_id is null then null
        when cardinality(k.correct_option_ids) > 0 then
          ea2.selected_option_ids <@ k.correct_option_ids and k.correct_option_ids <@ ea2.selected_option_ids
        when cardinality(k.accepted_answers) > 0 then
          exists (select 1 from unnest(k.accepted_answers) acc
                  where public.exam_normalise_answer(acc) <> ''
                    and public.exam_normalise_answer(acc) = public.exam_normalise_answer(ea2.text_answer))
        else null
      end as is_correct
    from examination_answers ea2
    left join question_keys k on k.question_id = ea2.question_id
    where ea2.attempt_id = a.id
  ) m
  where ea.attempt_id = a.id and ea.question_id = m.question_id;

  select coalesce(sum(score), 0), count(score) into v_score, v_max
  from examination_answers where attempt_id = a.id;
  v_pct := case when v_max > 0 then round(v_score * 100 / v_max, 2) end;

  select coalesce(jsonb_agg(jsonb_build_object(
           'subject_id', t.subject_id, 'subject', t.subject_title, 'topic', t.topic,
           'correct', t.correct, 'total', t.total) order by t.subject_title, t.topic), '[]'::jsonb)
  into v_breakdown
  from (
    select q.subject_id, s.title as subject_title, coalesce(nullif(q.topic, ''), 'General') as topic,
           count(*) filter (where ea.is_correct) as correct, count(ea.score) as total
    from examination_answers ea
    join questions q on q.id = ea.question_id
    join subjects s on s.id = q.subject_id
    where ea.attempt_id = a.id
    group by q.subject_id, s.title, coalesce(nullif(q.topic, ''), 'General')
    having count(ea.score) > 0
  ) t;

  update examination_attempts
  set status = v_status, submitted_at = now(), time_taken_seconds = v_taken,
      score = v_score, max_score = v_max, percentage = v_pct, topic_breakdown = v_breakdown
  where id = a.id;

  select array_agg(distinct q.subject_id) into v_subjects from questions q where q.id = any (a.question_ids);
  insert into activity_log (user_id, kind, subject_id, ref_id, seconds)
  values (v_user, 'exam_submit', case when cardinality(v_subjects) = 1 then v_subjects[1] end, a.id,
          least(v_taken, coalesce(a.time_limit_seconds, 7200), 14400));

  select coalesce((notification_prefs ->> 'exam_results')::boolean, true) into v_wants_note
  from profiles where id = v_user;
  if v_wants_note then
    insert into notifications (user_id, kind, title, body, link)
    values (
      v_user, 'exam_results',
      left('Practice exam marked: ' || a.title, 200),
      case when v_pct is null then 'Your answers were saved. No questions in this attempt could be marked automatically.'
           else 'You scored ' || trim_scale(v_pct)::text || '% (' || v_score::int::text || ' of '
                || v_max::int::text || '). Open the review to see explanations.' end,
      '/exams/attempts/' || a.id
    );
  end if;
  return a.id;
end
$$;

-- Answer keys for a finished attempt, for its owner and the staff allowed to see that student.
create or replace function public.practice_exam_review(p_attempt uuid)
returns table (question_id uuid, correct_option_ids uuid[], accepted_answers text[], explanation text)
language sql stable security definer set search_path = public as $$
  select k.question_id, k.correct_option_ids, k.accepted_answers, k.explanation
  from examination_attempts a
  join question_keys k on k.question_id = any (a.question_ids)
  where a.id = p_attempt
    and a.status in ('submitted', 'expired')
    and public.can_view_student(a.user_id)
$$;

revoke all on function public.start_practice_exam(uuid, uuid, public.difficulty_level, int, int, boolean, public.question_type[]) from public;
revoke all on function public.submit_practice_exam(uuid) from public;
revoke all on function public.practice_exam_review(uuid) from public;
grant execute on function public.start_practice_exam(uuid, uuid, public.difficulty_level, int, int, boolean, public.question_type[]) to authenticated;
grant execute on function public.submit_practice_exam(uuid) to authenticated;
grant execute on function public.practice_exam_review(uuid) to authenticated;
grant execute on function public.exam_normalise_answer(text) to authenticated;

create index if not exists examination_answers_attempt_idx on public.examination_answers (attempt_id);
