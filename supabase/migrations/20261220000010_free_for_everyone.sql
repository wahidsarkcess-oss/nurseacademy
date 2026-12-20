-- Free for everyone.
--
-- A site can launch with everything free: every signed-in account then gets
-- Student Pro access, whatever plan it has, and nothing can be bought. This
-- suits free hosting plans that don't allow selling, and a launch before a
-- payment account exists. Only administrators switch it, through
-- admin_set_free_for_everyone, and every change is written to the audit log.
-- Institution plans keep their extra tools. Payments already made are kept.

insert into public.app_settings (key, value) values ('free_for_everyone', 'false')
on conflict (key) do nothing;

create or replace function public.free_for_everyone() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from public.app_settings where key = 'free_for_everyone'), false)
$$;
revoke execute on function public.free_for_everyone() from public;
grant execute on function public.free_for_everyone() to authenticated, anon;

-- The caller's plan: the best active subscription, or free. While the site
-- is free for everyone, a signed-in account gets at least Student Pro.
create or replace function public.current_plan() returns public.subscription_plan
language sql stable security definer set search_path = public as $$
  with paid as (
    select s.plan from public.subscriptions s
    where s.user_id = auth.uid()
      and s.status in ('active', 'trialing', 'demo')
      and (s.current_period_end is null or s.current_period_end > now())
    order by case s.plan when 'institution' then 3 when 'pro' then 2 else 1 end desc
    limit 1
  )
  select case
    when (select plan from paid) = 'institution' then 'institution'::public.subscription_plan
    when auth.uid() is not null and public.free_for_everyone() then 'pro'::public.subscription_plan
    else coalesce((select plan from paid), 'free'::public.subscription_plan)
  end
$$;

-- The only way to switch the setting, so that every change is audited.
create or replace function public.admin_set_free_for_everyone(p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  was boolean := public.free_for_everyone();
begin
  if not public.is_admin() then
    raise exception 'Only administrators can change this setting' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'Choose on or off' using errcode = '22023';
  end if;
  if was = p_on then
    return p_on;
  end if;
  update public.app_settings set value = to_jsonb(p_on), updated_at = now() where key = 'free_for_everyone';
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), case when p_on then 'settings.free_for_everyone_on' else 'settings.free_for_everyone_off' end,
          'app_setting', 'free_for_everyone', jsonb_build_object('from', was, 'to', p_on));
  return p_on;
end
$$;
revoke execute on function public.admin_set_free_for_everyone(boolean) from public, anon;
grant execute on function public.admin_set_free_for_everyone(boolean) to authenticated;

-- Administrators could otherwise change the row directly and skip the audit log.
drop policy if exists app_settings_admin_update on public.app_settings;
create policy app_settings_admin_update on public.app_settings for update to authenticated
  using (public.is_admin() and key <> 'free_for_everyone')
  with check (public.is_admin() and key <> 'free_for_everyone');
drop policy if exists app_settings_admin_delete on public.app_settings;
create policy app_settings_admin_delete on public.app_settings for delete to authenticated
  using (public.is_admin() and key <> 'free_for_everyone');
