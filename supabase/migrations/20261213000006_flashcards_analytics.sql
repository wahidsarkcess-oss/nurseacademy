-- Phase 5: flashcards, notes workspace and progress analytics.

-- Fix: the phase 1 version called guard_publish() directly, which PostgreSQL
-- refuses ("trigger functions can only be called as triggers"), so no platform
-- deck could be saved. The same check is now written out here.
create or replace function public.guard_publish_platform_only() returns trigger
language plpgsql as $$
begin
  if new.owner_id is not null then
    return new;
  end if;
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

-- Personal decks are never labelled as sample content; only platform decks are.
alter table public.flashcard_decks
  add constraint flashcard_decks_sample_platform_only check (owner_id is null or is_sample = false);

create index if not exists flashcards_deck_created_idx on public.flashcards (deck_id, created_at);
create index if not exists flashcard_reviews_card_idx on public.flashcard_reviews (flashcard_id);
create index if not exists study_notes_subject_idx on public.study_notes (user_id, subject_id);

-- Keep personal collections to a sensible size so one account cannot fill the database.
create or replace function public.limit_personal_flashcards() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  deck_owner uuid;
begin
  if tg_table_name = 'flashcard_decks' then
    if new.owner_id is not null
       and (select count(*) from public.flashcard_decks where owner_id = new.owner_id) >= 100 then
      raise exception 'You can keep up to 100 personal decks. Delete one to make another.'
        using errcode = 'P0001';
    end if;
    return new;
  end if;

  select owner_id into deck_owner from public.flashcard_decks where id = new.deck_id;
  if deck_owner is not null
     and (select count(*) from public.flashcards where deck_id = new.deck_id) >= 500 then
    raise exception 'A deck can hold up to 500 cards. Start a new deck for more.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_personal_flashcards() from public;

drop trigger if exists flashcard_decks_limit on public.flashcard_decks;
create trigger flashcard_decks_limit before insert on public.flashcard_decks
  for each row execute function public.limit_personal_flashcards();
drop trigger if exists flashcards_limit on public.flashcards;
create trigger flashcards_limit before insert on public.flashcards
  for each row execute function public.limit_personal_flashcards();

-- Lists published platform decks with their card counts, marking the ones
-- the caller cannot open. Card text is never returned here, so free accounts
-- see that a Pro deck exists without seeing its cards.
create or replace function public.deck_catalogue()
returns table (
  id uuid,
  title text,
  description text,
  subject_id uuid,
  subject_title text,
  is_free boolean,
  is_sample boolean,
  card_count int,
  locked boolean
)
language sql stable security definer set search_path = public as $$
  select d.id, d.title, d.description, d.subject_id, s.title, d.is_free, d.is_sample,
         (select count(*)::int from public.flashcards f where f.deck_id = d.id),
         not (d.is_free or public.has_entitlement('full_content'))
  from public.flashcard_decks d
  left join public.subjects s on s.id = d.subject_id
  where auth.uid() is not null
    and d.owner_id is null
    and d.status = 'published'
  order by s.title nulls last, d.title;
$$;
revoke all on function public.deck_catalogue() from public;
grant execute on function public.deck_catalogue() to authenticated;
