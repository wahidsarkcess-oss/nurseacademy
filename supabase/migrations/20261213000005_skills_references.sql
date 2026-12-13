-- Phase 4: clinical skills centre and reference library.
--
-- 1. Skills get a short self-check revision quiz.
-- 2. Students track their own competency checklists, but only educators and
--    administrators may write the educator note. Column-level grants enforce
--    that, so a student cannot set it even by calling the database directly.
-- 3. A student can only start tracking a skill they are allowed to read.

alter table public.clinical_skills
  add column if not exists quiz jsonb not null default '[]'::jsonb
    check (jsonb_typeof(quiz) = 'array');

alter table public.skill_competencies
  add column if not exists last_practised_at timestamptz,
  add constraint skill_competencies_checked_items_limit check (cardinality(checked_items) <= 50);

revoke insert, update on public.skill_competencies from authenticated;
grant insert (user_id, skill_id, checked_items, practice_count, status, updated_at, last_practised_at)
  on public.skill_competencies to authenticated;
grant update (checked_items, practice_count, status, updated_at, last_practised_at)
  on public.skill_competencies to authenticated;

drop policy if exists skill_competencies_own on public.skill_competencies;
create policy skill_competencies_own on public.skill_competencies for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.clinical_skills s where s.id = skill_id));

drop policy if exists skill_competencies_update_own on public.skill_competencies;
create policy skill_competencies_update_own on public.skill_competencies for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid()
              and exists (select 1 from public.clinical_skills s where s.id = skill_id));

-- Educators leave notes through this function, which checks that they may
-- view the student. It writes only the note.
create or replace function public.set_skill_educator_note(p_student uuid, p_skill uuid, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_staff() or not public.can_view_student(p_student) then
    raise exception 'You cannot leave a note for this student' using errcode = '42501';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'The note is too long' using errcode = '22001';
  end if;
  insert into public.skill_competencies (user_id, skill_id, educator_note, updated_at)
  values (p_student, p_skill, coalesce(p_note, ''), now())
  on conflict (user_id, skill_id) do update set educator_note = excluded.educator_note, updated_at = now();
end;
$$;
revoke execute on function public.set_skill_educator_note(uuid, uuid, text) from public, anon;
grant execute on function public.set_skill_educator_note(uuid, uuid, text) to authenticated;

create index if not exists clinical_skills_category_idx on public.clinical_skills (category, status);

-- Catalogue listings: every signed-in person can see which published skills
-- and reference tables exist (title, category, short summary), so locked Pro
-- items can be shown as locked. The content itself stays behind the read
-- policies above.
create or replace function public.skill_catalogue()
returns table (id uuid, slug text, title text, category text, purpose text, is_free boolean, is_sample boolean, locked boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.slug, s.title, s.category, s.purpose, s.is_free, s.is_sample,
         not (s.is_free or public.has_entitlement('full_content')) as locked
  from public.clinical_skills s
  where auth.uid() is not null and s.status = 'published'
  order by s.category, s.title
$$;

create or replace function public.reference_catalogue()
returns table (id uuid, slug text, category text, subcategory text, title text, summary text, is_free boolean,
               is_sample boolean, locked boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.slug, r.category, r.subcategory, r.title, r.summary, r.is_free, r.is_sample,
         not (r.is_free or public.has_entitlement('full_content')) as locked
  from public.medical_references r
  where auth.uid() is not null and r.status = 'published'
  order by r.category, r.subcategory, r.title
$$;

revoke execute on function public.skill_catalogue(), public.reference_catalogue() from public, anon;
grant execute on function public.skill_catalogue(), public.reference_catalogue() to authenticated;
