-- Plans given by hand.
--
-- Some sites start without a payment gateway: a student pays another way (for
-- example by mobile money) and an administrator then gives them the plan here.
-- Only administrators can do this, every grant needs a note (such as the
-- payment's reference), and every grant and ending is written to the audit log.
-- Nothing here records a payment: payment_records stay for payments that a
-- provider confirmed.

create or replace function public.admin_grant_plan(
  p_user_id uuid,
  p_plan public.subscription_plan,
  p_days int,
  p_note text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  note text := btrim(coalesce(p_note, ''));
  starts timestamptz;
  ends timestamptz;
  sub_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can give plans' using errcode = '42501';
  end if;
  if p_plan not in ('pro', 'institution') then
    raise exception 'Choose Student Pro or Institution' using errcode = '22023';
  end if;
  if p_days is null or p_days < 1 or p_days > 366 then
    raise exception 'A plan can be given for 1 to 366 days' using errcode = '22023';
  end if;
  if char_length(note) < 3 or char_length(note) > 300 then
    raise exception 'Add a note of 3 to 300 characters, such as the payment reference' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;

  -- Giving more time before the current period ends adds to it.
  select greatest(now(), coalesce(max(s.current_period_end), now())) into starts
  from public.subscriptions s
  where s.user_id = p_user_id and s.plan = p_plan and s.status = 'active';
  ends := starts + make_interval(days => p_days);

  insert into public.subscriptions (user_id, plan, status, provider, current_period_end)
  values (p_user_id, p_plan, 'active', 'manual', ends)
  returning id into sub_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'subscription.granted', 'subscription', sub_id::text,
          jsonb_build_object('user_id', p_user_id, 'plan', p_plan, 'days', p_days, 'ends_at', ends, 'note', note));
  return sub_id;
end
$$;
revoke execute on function public.admin_grant_plan(uuid, public.subscription_plan, int, text) from public, anon;
grant execute on function public.admin_grant_plan(uuid, public.subscription_plan, int, text) to authenticated;

-- Ends a plan that was given by hand. Plans paid through a provider are not
-- changed here.
create or replace function public.admin_end_manual_plan(p_subscription_id uuid, p_note text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  note text := btrim(coalesce(p_note, ''));
  sub public.subscriptions%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can end plans' using errcode = '42501';
  end if;
  if char_length(note) > 300 then
    raise exception 'Keep the note to 300 characters' using errcode = '22023';
  end if;
  select * into sub from public.subscriptions
  where id = p_subscription_id and provider = 'manual' and status = 'active'
  for update;
  if not found then
    return false;
  end if;

  update public.subscriptions set status = 'cancelled' where id = sub.id;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'subscription.ended', 'subscription', sub.id::text,
          jsonb_build_object('user_id', sub.user_id, 'plan', sub.plan, 'note', note));
  return true;
end
$$;
revoke execute on function public.admin_end_manual_plan(uuid, text) from public, anon;
grant execute on function public.admin_end_manual_plan(uuid, text) to authenticated;
