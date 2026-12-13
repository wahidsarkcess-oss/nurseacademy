-- Phase 7: paid plans through a payment provider, scheduled reminders.
--
-- Paid access is switched on only by public.activate_verified_payment, which
-- only the server can call, and only for a payment the server has already
-- confirmed with the payment provider. Nothing a browser sends can do it.

-- Which subscription a verified payment paid for (set once, on activation).
alter table public.payment_records
  add column if not exists subscription_id uuid references public.subscriptions (id) on delete set null;
alter table public.payment_records
  add column if not exists updated_at timestamptz not null default now();
create index if not exists payment_records_status_idx on public.payment_records (status, created_at desc);

-- How long one payment keeps a paid plan active.
alter table public.plan_entitlements
  add column if not exists period_days int not null default 30 check (period_days between 1 and 366);

create or replace function public.activate_verified_payment(p_payment_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p public.payment_records%rowtype;
  days int;
  starts timestamptz;
  sub_id uuid;
begin
  select * into p from public.payment_records where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if p.status <> 'verified' or p.verified_at is null then
    raise exception 'Only a verified payment can activate a plan' using errcode = '22023';
  end if;
  if p.user_id is null or p.plan = 'free' or p.amount_minor <= 0 then
    raise exception 'This payment cannot activate a plan' using errcode = '22023';
  end if;
  -- Activating twice (a webhook and the return page both confirming) is harmless.
  if p.subscription_id is not null then
    return p.subscription_id;
  end if;

  select period_days into days from public.plan_entitlements where plan = p.plan;
  -- A renewal before the current period ends adds to it rather than replacing it.
  select greatest(now(), coalesce(max(s.current_period_end), now())) into starts
  from public.subscriptions s
  where s.user_id = p.user_id and s.plan = p.plan and s.status = 'active';

  insert into public.subscriptions (user_id, plan, status, provider, provider_reference, current_period_end)
  values (p.user_id, p.plan, 'active', p.provider, p.reference, starts + make_interval(days => coalesce(days, 30)))
  returning id into sub_id;

  update public.payment_records set subscription_id = sub_id, updated_at = now() where id = p.id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (p.user_id, 'subscription.activated', 'subscription', sub_id::text,
          jsonb_build_object('payment_id', p.id, 'plan', p.plan, 'provider', p.provider, 'reference', p.reference));
  return sub_id;
end
$$;
revoke execute on function public.activate_verified_payment(uuid) from public, anon, authenticated;

-- Reminders sent by the scheduled job carry a key, so running the job twice
-- in a day never sends the same reminder twice.
alter table public.notifications
  add column if not exists dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 120);
create unique index if not exists notifications_dedupe_idx
  on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
