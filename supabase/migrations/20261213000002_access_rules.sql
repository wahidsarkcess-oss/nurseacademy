-- NurseAcademy access rules: helper functions, Row Level Security and grants.
--
-- The app never relies on the browser for permissions. Every query a signed-in
-- person makes runs as the Postgres role "authenticated" with their user id in
-- request.jwt.claims, so the policies below decide what they can read or change.

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so they can read profiles without recursion)
-- ---------------------------------------------------------------------------
create or replace function public.current_app_role() returns text
language sql stable security definer set search_path = public as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.current_app_role() = 'admin', false)
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.current_app_role() in ('admin', 'educator'), false)
$$;

create or replace function public.can_manage_subject(p_subject uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
    or (public.current_app_role() = 'educator'
        and exists (select 1 from public.subject_educators se
                    where se.subject_id = p_subject and se.educator_id = auth.uid()))
$$;

-- An educator may see a student's records when the student is enrolled in a
-- subject the educator is assigned to. Admins may see everyone.
create or replace function public.can_view_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_student = auth.uid()
    or public.is_admin()
    or (public.current_app_role() = 'educator'
        and exists (select 1 from public.enrolments e
                    join public.subject_educators se on se.subject_id = e.subject_id
                    where e.user_id = p_student and se.educator_id = auth.uid()))
$$;

-- The caller's plan: the best active subscription, or free.
create or replace function public.current_plan() returns public.subscription_plan
language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.plan from public.subscriptions s
    where s.user_id = auth.uid()
      and s.status in ('active', 'trialing', 'demo')
      and (s.current_period_end is null or s.current_period_end > now())
    order by case s.plan when 'institution' then 3 when 'pro' then 2 else 1 end desc
    limit 1
  ), 'free'::public.subscription_plan)
$$;

-- Boolean entitlement check. Staff always have full access to content they manage.
create or replace function public.has_entitlement(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff() or coalesce((
    select (pe.entitlements ->> p_key)::boolean
    from public.plan_entitlements pe
    where pe.plan = public.current_plan()
  ), false)
$$;

-- Only administrators can publish or archive. Server-side jobs that run
-- without a signed-in user (seeding, migrations) are allowed.
create or replace function public.guard_publish() returns trigger
language plpgsql as $$
begin
  if auth.uid() is null and current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.status in ('published', 'archived')
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and not public.is_admin() then
    raise exception 'Only administrators can publish or archive content'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Content changes made by signed-in staff are written to the audit log.
create or replace function public.audit_content_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb;
  v_id text;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;
  v_row := to_jsonb(coalesce(new, old));
  v_id := coalesce(v_row ->> 'id', v_row ->> 'lesson_id', v_row ->> 'question_id', v_row ->> 'key', v_row ->> 'plan');
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    v_id,
    jsonb_strip_nulls(jsonb_build_object(
      'title', coalesce(v_row ->> 'title', v_row ->> 'name'),
      'status', v_row ->> 'status',
      'previous_status', case when tg_op = 'UPDATE' then to_jsonb(old) ->> 'status' end
    ))
  );
  return coalesce(new, old);
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['subjects', 'modules', 'lessons', 'questions', 'examinations',
                           'flashcard_decks', 'clinical_skills', 'medical_references', 'announcements']
  loop
    execute format('create trigger %I_guard_publish before insert or update on public.%I
                    for each row execute function public.guard_publish()', t, t);
  end loop;
  foreach t in array array['subjects', 'modules', 'lessons', 'lesson_bodies', 'questions', 'question_keys',
                           'examinations', 'clinical_skills', 'skill_checklists', 'medical_references',
                           'announcements', 'plan_entitlements', 'app_settings', 'subject_educators', 'programmes']
  loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function public.audit_content_change()', t, t);
  end loop;
end
$$;

-- Personal flashcard decks are not "content" and are never audited or publish-guarded
-- unless they are platform collections (owner_id is null).
create or replace function public.guard_publish_platform_only() returns trigger
language plpgsql as $$
begin
  if new.owner_id is not null then
    return new;
  end if;
  return public.guard_publish();
end;
$$;

-- ---------------------------------------------------------------------------
-- New users get a student profile. The role is never taken from sign-up data.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Admin-only account changes, audited.
create or replace function public.admin_set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only administrators can change roles' using errcode = '42501';
  end if;
  if p_user = auth.uid() and p_role <> 'admin' then
    raise exception 'Administrators cannot remove their own admin role' using errcode = '22023';
  end if;
  update public.profiles set role = p_role where id = p_user;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'set_role', 'profiles', p_user::text, jsonb_build_object('role', p_role));
end;
$$;

create or replace function public.admin_set_user_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only administrators can change account status' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'Administrators cannot deactivate themselves' using errcode = '22023';
  end if;
  update public.profiles set is_active = p_active where id = p_user;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when p_active then 'activate_user' else 'deactivate_user' end,
          'profiles', p_user::text, '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Turn on Row Level Security everywhere and start from no access.
-- ---------------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
  end loop;
end
$$;

revoke execute on all functions in schema public from anon, public;
grant execute on function
  public.current_app_role(), public.is_admin(), public.is_staff(), public.can_manage_subject(uuid),
  public.can_view_student(uuid), public.current_plan(), public.has_entitlement(text),
  public.admin_set_user_role(uuid, text), public.admin_set_user_active(uuid, boolean)
  to authenticated;
grant usage on all sequences in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- Reference data readable by every signed-in user
-- ---------------------------------------------------------------------------
grant select on public.roles, public.programmes, public.academic_levels, public.semesters,
  public.institutions, public.plan_entitlements, public.app_settings to authenticated;
grant insert, update, delete on public.programmes, public.academic_levels, public.semesters,
  public.institutions, public.app_settings to authenticated;
grant update on public.plan_entitlements to authenticated;

create policy roles_read on public.roles for select to authenticated using (true);
create policy plan_entitlements_read on public.plan_entitlements for select to authenticated using (true);
create policy plan_entitlements_admin on public.plan_entitlements for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

do $$
declare
  t text;
begin
  foreach t in array array['programmes', 'academic_levels', 'semesters', 'institutions', 'app_settings'] loop
    execute format('create policy %I_read on public.%I for select to authenticated using (true)', t, t);
    execute format('create policy %I_admin_insert on public.%I for insert to authenticated with check (public.is_admin())', t, t);
    execute format('create policy %I_admin_update on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
    execute format('create policy %I_admin_delete on public.%I for delete to authenticated using (public.is_admin())', t, t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Profiles: people edit their own details; roles change only through admin functions.
-- ---------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (full_name, programme_id, academic_level_id, institution_name, bio, avatar_url,
              daily_goal_minutes, daily_card_goal, notification_prefs, last_active_at)
  on public.profiles to authenticated;

create policy profiles_read on public.profiles for select to authenticated
  using (public.can_view_student(id) or (public.is_staff() and role in ('educator', 'admin')));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select on public.subject_educators to authenticated;
grant insert, delete on public.subject_educators to authenticated;
create policy subject_educators_read on public.subject_educators for select to authenticated
  using (public.is_admin() or educator_id = auth.uid());
create policy subject_educators_admin_insert on public.subject_educators for insert to authenticated
  with check (public.is_admin());
create policy subject_educators_admin_delete on public.subject_educators for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Learning content
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.subjects, public.modules, public.lessons,
  public.lesson_bodies, public.learning_activities to authenticated;

create policy subjects_read on public.subjects for select to authenticated
  using (status = 'published' or public.can_manage_subject(id));
create policy subjects_insert on public.subjects for insert to authenticated
  with check (public.is_admin());
create policy subjects_update on public.subjects for update to authenticated
  using (public.can_manage_subject(id)) with check (public.can_manage_subject(id));
create policy subjects_delete on public.subjects for delete to authenticated
  using (public.is_admin());

create policy modules_read on public.modules for select to authenticated
  using (
    (status = 'published' and exists (select 1 from public.subjects s where s.id = subject_id and s.status = 'published'))
    or public.can_manage_subject(subject_id)
  );
create policy modules_insert on public.modules for insert to authenticated
  with check (public.can_manage_subject(subject_id));
create policy modules_update on public.modules for update to authenticated
  using (public.can_manage_subject(subject_id)) with check (public.can_manage_subject(subject_id));
create policy modules_delete on public.modules for delete to authenticated
  using (public.can_manage_subject(subject_id));

create policy lessons_read on public.lessons for select to authenticated
  using (
    (status = 'published'
     and exists (select 1 from public.modules m join public.subjects s on s.id = m.subject_id
                 where m.id = module_id and m.status = 'published' and s.status = 'published'))
    or public.can_manage_subject(subject_id)
  );
create policy lessons_insert on public.lessons for insert to authenticated
  with check (public.can_manage_subject(subject_id)
              and exists (select 1 from public.modules m where m.id = module_id and m.subject_id = lessons.subject_id));
create policy lessons_update on public.lessons for update to authenticated
  using (public.can_manage_subject(subject_id))
  with check (public.can_manage_subject(subject_id)
              and exists (select 1 from public.modules m where m.id = module_id and m.subject_id = lessons.subject_id));
create policy lessons_delete on public.lessons for delete to authenticated
  using (public.can_manage_subject(subject_id));

-- Full lesson content follows the plan: free lessons for everyone, the rest with Student Pro.
create policy lesson_bodies_read on public.lesson_bodies for select to authenticated
  using (exists (
    select 1 from public.lessons l
    where l.id = lesson_id
      and (public.can_manage_subject(l.subject_id) or l.is_free or public.has_entitlement('full_content'))
  ));
create policy lesson_bodies_write on public.lesson_bodies for all to authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and public.can_manage_subject(l.subject_id)))
  with check (exists (select 1 from public.lessons l where l.id = lesson_id and public.can_manage_subject(l.subject_id)));

create policy learning_activities_read on public.learning_activities for select to authenticated
  using (exists (
    select 1 from public.lessons l
    where l.id = lesson_id
      and (public.can_manage_subject(l.subject_id) or l.is_free or public.has_entitlement('full_content'))
  ));
create policy learning_activities_write on public.learning_activities for all to authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and public.can_manage_subject(l.subject_id)))
  with check (exists (select 1 from public.lessons l where l.id = lesson_id and public.can_manage_subject(l.subject_id)));

-- ---------------------------------------------------------------------------
-- Personal learning records
-- ---------------------------------------------------------------------------
grant select, insert, delete on public.enrolments to authenticated;
create policy enrolments_read on public.enrolments for select to authenticated
  using (public.can_view_student(user_id));
create policy enrolments_insert_own on public.enrolments for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.subjects s where s.id = subject_id and s.status = 'published'));
create policy enrolments_delete_own on public.enrolments for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update on public.lesson_progress to authenticated;
create policy lesson_progress_read on public.lesson_progress for select to authenticated
  using (public.can_view_student(user_id));
create policy lesson_progress_insert_own on public.lesson_progress for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.lessons l where l.id = lesson_id and l.subject_id = lesson_progress.subject_id));
create policy lesson_progress_update_own on public.lesson_progress for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert on public.activity_log to authenticated;
create policy activity_log_read on public.activity_log for select to authenticated
  using (public.can_view_student(user_id));
create policy activity_log_insert_own on public.activity_log for insert to authenticated
  with check (user_id = auth.uid() and occurred_at <= now() + interval '5 minutes');

grant select, insert, update, delete on public.study_tasks to authenticated;
create policy study_tasks_own on public.study_tasks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Question bank and examinations
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.questions, public.question_options, public.question_keys,
  public.examinations to authenticated;

create policy questions_read on public.questions for select to authenticated
  using (
    public.can_manage_subject(subject_id)
    or (status = 'published' and (is_free or public.has_entitlement('full_exams')))
    or exists (select 1 from public.examination_attempts a
               where a.user_id = auth.uid() and questions.id = any (a.question_ids))
  );
create policy questions_insert on public.questions for insert to authenticated
  with check (public.can_manage_subject(subject_id));
create policy questions_update on public.questions for update to authenticated
  using (public.can_manage_subject(subject_id)) with check (public.can_manage_subject(subject_id));
create policy questions_delete on public.questions for delete to authenticated
  using (public.can_manage_subject(subject_id));

create policy question_options_read on public.question_options for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));
create policy question_options_write on public.question_options for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and public.can_manage_subject(q.subject_id)))
  with check (exists (select 1 from public.questions q where q.id = question_id and public.can_manage_subject(q.subject_id)));

-- Answer keys: staff only. Students see answers only through the review
-- function, and only after they submit.
create policy question_keys_staff on public.question_keys for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and public.can_manage_subject(q.subject_id)))
  with check (exists (select 1 from public.questions q where q.id = question_id and public.can_manage_subject(q.subject_id)));

create policy examinations_read on public.examinations for select to authenticated
  using (status = 'published' or public.is_admin()
         or (subject_id is not null and public.can_manage_subject(subject_id)));
create policy examinations_insert on public.examinations for insert to authenticated
  with check (public.is_admin() or (subject_id is not null and public.can_manage_subject(subject_id)));
create policy examinations_update on public.examinations for update to authenticated
  using (public.is_admin() or (subject_id is not null and public.can_manage_subject(subject_id)))
  with check (public.is_admin() or (subject_id is not null and public.can_manage_subject(subject_id)));
create policy examinations_delete on public.examinations for delete to authenticated
  using (public.is_admin());

-- Attempts are created and marked only by server functions; people read their own.
grant select on public.examination_attempts to authenticated;
create policy examination_attempts_read on public.examination_attempts for select to authenticated
  using (public.can_view_student(user_id));

grant select on public.examination_answers to authenticated;
grant insert (attempt_id, question_id, selected_option_ids, text_answer, flagged, answered_at),
      update (selected_option_ids, text_answer, flagged, answered_at)
  on public.examination_answers to authenticated;
create policy examination_answers_read on public.examination_answers for select to authenticated
  using (exists (select 1 from public.examination_attempts a
                 where a.id = attempt_id and public.can_view_student(a.user_id)));
create policy examination_answers_write_own on public.examination_answers for insert to authenticated
  with check (exists (
    select 1 from public.examination_attempts a
    where a.id = attempt_id and a.user_id = auth.uid() and a.status = 'in_progress'
      and question_id = any (a.question_ids)
      and (a.time_limit_seconds is null or now() <= a.started_at + make_interval(secs => a.time_limit_seconds + 30))
  ));
create policy examination_answers_update_own on public.examination_answers for update to authenticated
  using (exists (select 1 from public.examination_attempts a
                 where a.id = attempt_id and a.user_id = auth.uid() and a.status = 'in_progress'))
  with check (exists (
    select 1 from public.examination_attempts a
    where a.id = attempt_id and a.user_id = auth.uid() and a.status = 'in_progress'
      and (a.time_limit_seconds is null or now() <= a.started_at + make_interval(secs => a.time_limit_seconds + 30))
  ));

grant select, insert, delete on public.saved_questions to authenticated;
create policy saved_questions_own on public.saved_questions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.questions q where q.id = question_id));

-- ---------------------------------------------------------------------------
-- Flashcards
-- ---------------------------------------------------------------------------
drop trigger if exists flashcard_decks_guard_publish on public.flashcard_decks;
create trigger flashcard_decks_guard_publish before insert or update on public.flashcard_decks
  for each row execute function public.guard_publish_platform_only();

grant select, insert, update, delete on public.flashcard_decks, public.flashcards to authenticated;

create policy flashcard_decks_read on public.flashcard_decks for select to authenticated
  using (
    owner_id = auth.uid()
    or (owner_id is null and public.is_staff())
    or (owner_id is null and status = 'published' and (is_free or public.has_entitlement('full_content')))
  );
create policy flashcard_decks_insert on public.flashcard_decks for insert to authenticated
  with check (owner_id = auth.uid() or (owner_id is null and public.is_staff()));
create policy flashcard_decks_update on public.flashcard_decks for update to authenticated
  using (owner_id = auth.uid() or (owner_id is null and public.is_staff()))
  with check (owner_id = auth.uid() or (owner_id is null and public.is_staff()));
create policy flashcard_decks_delete on public.flashcard_decks for delete to authenticated
  using (owner_id = auth.uid() or (owner_id is null and public.is_admin()));

create policy flashcards_read on public.flashcards for select to authenticated
  using (exists (select 1 from public.flashcard_decks d where d.id = deck_id));
create policy flashcards_write on public.flashcards for all to authenticated
  using (exists (select 1 from public.flashcard_decks d where d.id = deck_id
                 and (d.owner_id = auth.uid() or (d.owner_id is null and public.is_staff()))))
  with check (exists (select 1 from public.flashcard_decks d where d.id = deck_id
                      and (d.owner_id = auth.uid() or (d.owner_id is null and public.is_staff()))));

grant select, insert, update, delete on public.flashcard_reviews to authenticated;
create policy flashcard_reviews_own on public.flashcard_reviews for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.flashcards f where f.id = flashcard_id));

-- ---------------------------------------------------------------------------
-- Clinical skills and references
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.clinical_skills, public.skill_checklists,
  public.medical_references to authenticated;

create policy clinical_skills_read on public.clinical_skills for select to authenticated
  using (public.is_staff()
         or (status = 'published' and (is_free or public.has_entitlement('full_content'))));
create policy clinical_skills_write on public.clinical_skills for all to authenticated
  using (public.is_admin() or (subject_id is not null and public.can_manage_subject(subject_id)))
  with check (public.is_admin() or (subject_id is not null and public.can_manage_subject(subject_id)));

create policy skill_checklists_read on public.skill_checklists for select to authenticated
  using (exists (select 1 from public.clinical_skills s where s.id = skill_id));
create policy skill_checklists_write on public.skill_checklists for all to authenticated
  using (exists (select 1 from public.clinical_skills s where s.id = skill_id
                 and (public.is_admin() or (s.subject_id is not null and public.can_manage_subject(s.subject_id)))))
  with check (exists (select 1 from public.clinical_skills s where s.id = skill_id
                      and (public.is_admin() or (s.subject_id is not null and public.can_manage_subject(s.subject_id)))));

grant select, insert, update, delete on public.skill_competencies to authenticated;
create policy skill_competencies_read on public.skill_competencies for select to authenticated
  using (public.can_view_student(user_id));
create policy skill_competencies_own on public.skill_competencies for insert to authenticated
  with check (user_id = auth.uid());
create policy skill_competencies_update_own on public.skill_competencies for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy skill_competencies_delete_own on public.skill_competencies for delete to authenticated
  using (user_id = auth.uid());

create policy medical_references_read on public.medical_references for select to authenticated
  using (public.is_staff() or (status = 'published' and (is_free or public.has_entitlement('full_content'))));
create policy medical_references_write on public.medical_references for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Notes, bookmarks, notifications
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.study_notes, public.bookmarks to authenticated;
create policy study_notes_own on public.study_notes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy bookmarks_own on public.bookmarks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_read_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on public.announcements to authenticated;
create policy announcements_read on public.announcements for select to authenticated
  using (public.is_admin()
         or (status = 'published' and (audience = 'all' or audience = public.current_app_role())));
create policy announcements_admin_insert on public.announcements for insert to authenticated
  with check (public.is_admin());
create policy announcements_admin_update on public.announcements for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy announcements_admin_delete on public.announcements for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Subscriptions and payments: read-only for people; written by the server
-- only after a payment provider confirms a payment.
-- ---------------------------------------------------------------------------
grant select on public.subscriptions, public.payment_records to authenticated;
create policy subscriptions_read on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy payment_records_read on public.payment_records for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Audit log: administrators read it; nobody can change it.
-- ---------------------------------------------------------------------------
grant select on public.audit_logs to authenticated;
create policy audit_logs_admin_read on public.audit_logs for select to authenticated
  using (public.is_admin());

-- rate_limits has RLS on and no grants: only the server can use it.
