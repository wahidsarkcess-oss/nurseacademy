-- Phase 6: content studio (lesson materials) and audit coverage for platform flashcard collections.

-- Files attached to a lesson (PDFs, images, documents). The bytes live in
-- private storage under storage_key; this row decides who may download them.
create table if not exists public.lesson_materials (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in (
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  )),
  size_bytes int not null check (size_bytes between 1 and 10485760),
  storage_key text not null unique check (storage_key ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists lesson_materials_lesson_idx on public.lesson_materials (lesson_id, created_at);

alter table public.lesson_materials enable row level security;
grant select, insert, delete on public.lesson_materials to authenticated;

-- Same rule as the lesson text: staff for the subject, or anyone who can read
-- the lesson (published, and free or on a plan with full content).
create policy lesson_materials_read on public.lesson_materials for select to authenticated
  using (exists (
    select 1 from public.lessons l
    where l.id = lesson_id
      and (public.can_manage_subject(l.subject_id) or l.is_free or public.has_entitlement('full_content'))
  ));
create policy lesson_materials_insert on public.lesson_materials for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.can_manage_subject(subject_id)
    and exists (select 1 from public.lessons l where l.id = lesson_id and l.subject_id = lesson_materials.subject_id)
  );
create policy lesson_materials_delete on public.lesson_materials for delete to authenticated
  using (public.can_manage_subject(subject_id));

-- At most 30 files per lesson.
create or replace function public.limit_lesson_materials() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.lesson_materials where lesson_id = new.lesson_id) >= 30 then
    raise exception 'A lesson can have at most 30 files' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_lesson_materials() from public;
drop trigger if exists lesson_materials_limit on public.lesson_materials;
create trigger lesson_materials_limit before insert on public.lesson_materials
  for each row execute function public.limit_lesson_materials();

drop trigger if exists lesson_materials_audit on public.lesson_materials;
create trigger lesson_materials_audit after insert or delete on public.lesson_materials
  for each row execute function public.audit_content_change();

-- Platform flashcard collections (owner_id is null) are content too: audit them.
-- Personal decks are private study material and are not logged.
drop trigger if exists flashcard_decks_audit on public.flashcard_decks;
create trigger flashcard_decks_audit after insert or update on public.flashcard_decks
  for each row when (new.owner_id is null) execute function public.audit_content_change();
drop trigger if exists flashcard_decks_audit_delete on public.flashcard_decks;
create trigger flashcard_decks_audit_delete after delete on public.flashcard_decks
  for each row when (old.owner_id is null) execute function public.audit_content_change();

-- Content that students have used is archived, not deleted, so their progress,
-- exam results and revision history are never wiped by a cascade. These checks
-- run in the database, whoever asks.
create or replace function public.protect_used_content() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'subjects' then
    if exists (select 1 from public.lessons where subject_id = old.id)
       or exists (select 1 from public.questions where subject_id = old.id)
       or exists (select 1 from public.enrolments where subject_id = old.id) then
      raise exception 'This subject has lessons, questions or enrolled students. Archive it instead.' using errcode = '23503';
    end if;
  elsif tg_table_name = 'lessons' then
    if exists (select 1 from public.lesson_progress where lesson_id = old.id) then
      raise exception 'Students have started this lesson. Archive it instead.' using errcode = '23503';
    end if;
  elsif tg_table_name = 'questions' then
    if exists (select 1 from public.examination_answers where question_id = old.id) then
      raise exception 'Students have answered this question in an exam. Archive it instead.' using errcode = '23503';
    end if;
  elsif tg_table_name = 'clinical_skills' then
    -- An educator's note alone is not practice; only the student's own records count.
    if exists (select 1 from public.skill_competencies sc where sc.skill_id = old.id
               and (sc.practice_count > 0 or cardinality(sc.checked_items) > 0 or sc.status <> 'learning')) then
      raise exception 'Students have recorded practice on this skill. Archive it instead.' using errcode = '23503';
    end if;
  elsif tg_table_name = 'flashcard_decks' then
    if old.owner_id is null and exists (
      select 1 from public.flashcard_reviews r join public.flashcards f on f.id = r.flashcard_id where f.deck_id = old.id
    ) then
      raise exception 'Students have studied this collection. Archive it instead.' using errcode = '23503';
    end if;
  end if;
  return old;
end;
$$;
revoke all on function public.protect_used_content() from public;

do $$
declare t text;
begin
  foreach t in array array['subjects', 'lessons', 'questions', 'clinical_skills', 'flashcard_decks'] loop
    execute format('drop trigger if exists %I_protect_used on public.%I', t, t);
    execute format('create trigger %I_protect_used before delete on public.%I
                    for each row execute function public.protect_used_content()', t, t);
  end loop;
end
$$;

-- How much a piece of content has been used, for staff deciding between
-- deleting and archiving. Counts across all students, without revealing who.
create or replace function public.content_usage(p_kind text, p_id uuid) returns int
language sql stable security definer set search_path = public as $$
  select case p_kind
    when 'question' then (
      select count(*)::int from public.examination_answers ea
      where ea.question_id = p_id
        and exists (select 1 from public.questions q where q.id = p_id and public.can_manage_subject(q.subject_id)))
    when 'lesson' then (
      select count(*)::int from public.lesson_progress lp
      where lp.lesson_id = p_id
        and exists (select 1 from public.lessons l where l.id = p_id and public.can_manage_subject(l.subject_id)))
    when 'skill' then (
      select count(*)::int from public.skill_competencies sc
      where sc.skill_id = p_id and (sc.practice_count > 0 or cardinality(sc.checked_items) > 0 or sc.status <> 'learning')
        and exists (select 1 from public.clinical_skills k where k.id = p_id
                    and (public.is_admin() or (k.subject_id is not null and public.can_manage_subject(k.subject_id)))))
    when 'deck' then (
      select count(distinct r.user_id)::int from public.flashcard_reviews r join public.flashcards f on f.id = r.flashcard_id
      where f.deck_id = p_id and public.is_staff()
        and exists (select 1 from public.flashcard_decks d where d.id = p_id and d.owner_id is null))
    else 0
  end
$$;
revoke all on function public.content_usage(text, uuid) from public;
grant execute on function public.content_usage(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Educator notes on a student's skill practice: only for a skill in a subject
-- the caller manages (administrators: any skill), and only for a student the
-- caller may see. Replaces the Phase 4 version, which checked the student only.
-- ---------------------------------------------------------------------------
create or replace function public.set_skill_educator_note(p_student uuid, p_skill uuid, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_subject uuid;
begin
  if auth.uid() is null or not public.is_staff() or not public.can_view_student(p_student) then
    raise exception 'You cannot leave a note for this student' using errcode = '42501';
  end if;
  select subject_id into v_subject from clinical_skills where id = p_skill;
  if not found then
    raise exception 'That skill was not found' using errcode = '22023';
  end if;
  if not public.is_admin() and (v_subject is null or not public.can_manage_subject(v_subject)) then
    raise exception 'You can only leave notes on skills in your subjects' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'The note is too long' using errcode = '22001';
  end if;
  insert into skill_competencies (user_id, skill_id, educator_note, updated_at)
  values (p_student, p_skill, coalesce(p_note, ''), now())
  on conflict (user_id, skill_id) do update set educator_note = excluded.educator_note, updated_at = now();
end;
$$;
revoke execute on function public.set_skill_educator_note(uuid, uuid, text) from public, anon;
grant execute on function public.set_skill_educator_note(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Announcements: publishing one notifies its audience once. Re-publishing an
-- announcement that was published before sends nothing new, so students are
-- never notified twice about the same thing. People who turned announcement
-- notifications off still see it on their Notifications page.
-- ---------------------------------------------------------------------------
create or replace function public.publish_announcement(p_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  a public.announcements%rowtype;
  v_count int := 0;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only administrators can publish announcements' using errcode = '42501';
  end if;
  select * into a from announcements where id = p_id for update;
  if not found then
    raise exception 'That announcement was not found' using errcode = '22023';
  end if;
  update announcements set status = 'published', published_at = coalesce(published_at, now()) where id = p_id;
  if a.published_at is null then
    insert into notifications (user_id, kind, title, body, link)
    select p.id, 'announcements', left(a.title, 200), left(a.body, 300) || case when char_length(a.body) > 300 then '…' else '' end,
           '/notifications'
    from profiles p
    where p.is_active
      and coalesce((p.notification_prefs ->> 'announcements')::boolean, true)
      and (a.audience = 'all' or p.role = a.audience);
    get diagnostics v_count = row_count;
  end if;
  return v_count;
end;
$$;
revoke execute on function public.publish_announcement(uuid) from public, anon;
grant execute on function public.publish_announcement(uuid) to authenticated;
