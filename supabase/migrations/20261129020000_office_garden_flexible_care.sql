begin;

alter table public.office_gardens
  add column applied_fertilizer bigint not null default 0 check (applied_fertilizer >= 0),
  add column applied_water bigint not null default 0 check (applied_water >= 0);

create or replace function public.office_garden_state() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'fertilizer', coalesce(garden.fertilizer, 0),
    'water', coalesce(garden.water, 0),
    'care_count', coalesce(garden.care_count, 0),
    'applied_fertilizer', coalesce(garden.applied_fertilizer, 0),
    'applied_water', coalesce(garden.applied_water, 0),
    'cycle_day', case when garden.check_in_day = 7 and garden.last_check_in < clock.today
      then 0 else coalesce(garden.check_in_day, 0) end,
    'checked_in_today', coalesce(garden.last_check_in >= clock.today, false),
    'today', clock.today
  )
  from (select (now() at time zone 'Asia/Bangkok')::date as today) as clock
  left join public.office_gardens as garden on garden.user_id = (select auth.uid())
  where (select auth.uid()) is not null;
$$;

create function public.office_garden_apply(p_resource text, p_amount integer, p_expected_applied bigint) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if p_resource is null or p_resource not in ('fertilizer', 'water')
    or p_amount is null or p_amount <= 0 or p_expected_applied is null or p_expected_applied < 0 then
    raise exception 'Invalid garden resource or amount' using errcode = '22023';
  end if;

  if p_resource = 'fertilizer' then
    update public.office_gardens as garden
    set fertilizer = garden.fertilizer - p_amount,
      applied_fertilizer = garden.applied_fertilizer + p_amount
    where garden.user_id = owner_id and garden.fertilizer >= p_amount
      and garden.applied_fertilizer = p_expected_applied;
  else
    update public.office_gardens as garden
    set water = garden.water - p_amount,
      applied_water = garden.applied_water + p_amount
    where garden.user_id = owner_id and garden.water >= p_amount
      and garden.applied_water = p_expected_applied;
  end if;

  return public.office_garden_state();
end;
$$;

revoke all on function public.office_garden_apply(text, integer, bigint) from public, anon, authenticated;
grant execute on function public.office_garden_apply(text, integer, bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
