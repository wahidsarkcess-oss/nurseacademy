-- AI tutor: saved conversations and the daily allowance.
--
-- Students read and delete only their own conversations. Messages are written
-- by the server, and only after the AI service has actually answered, so the
-- history never holds a reply that did not come from the service.

create table public.tutor_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tutor_conversations_user_idx on public.tutor_conversations (user_id, updated_at desc);

create table public.tutor_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.tutor_conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  mode text not null check (mode in ('simple', 'academic', 'exam', 'clinical', 'revision')),
  content text not null check (char_length(content) between 1 and 40000),
  provider text,
  model text,
  created_at timestamptz not null default now()
);
create index tutor_messages_conversation_idx on public.tutor_messages (conversation_id, created_at);
create index tutor_messages_user_day_idx on public.tutor_messages (user_id, created_at) where role = 'assistant';

alter table public.tutor_conversations enable row level security;
alter table public.tutor_messages enable row level security;
revoke all on public.tutor_conversations, public.tutor_messages from anon, authenticated, public;
grant select, delete on public.tutor_conversations to authenticated;
grant select on public.tutor_messages to authenticated;

create policy tutor_conversations_own_read on public.tutor_conversations
  for select to authenticated using (user_id = auth.uid());
create policy tutor_conversations_own_delete on public.tutor_conversations
  for delete to authenticated using (user_id = auth.uid());
create policy tutor_messages_own_read on public.tutor_messages
  for select to authenticated using (user_id = auth.uid());

-- Replies allowed per day on the caller's plan. Staff get the highest plan's allowance.
create or replace function public.tutor_daily_limit() returns integer
language sql stable security definer set search_path = public as $$
  select case
    when public.is_staff() then (select max((entitlements ->> 'ai_tutor_daily')::int) from public.plan_entitlements)
    else coalesce((select (pe.entitlements ->> 'ai_tutor_daily')::int
                   from public.plan_entitlements pe where pe.plan = public.current_plan()), 0)
  end
$$;
revoke execute on function public.tutor_daily_limit() from public, anon;
grant execute on function public.tutor_daily_limit() to authenticated;
