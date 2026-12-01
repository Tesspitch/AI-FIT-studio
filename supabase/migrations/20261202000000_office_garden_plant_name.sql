begin;

alter table public.office_gardens add column plant_name text
  check (char_length(plant_name) between 1 and 40 and plant_name !~ '[[:cntrl:]]');

create or replace function public.office_garden_exp_state() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with context as (
    select auth.uid() as owner_id, (now() at time zone 'Asia/Bangkok')::date as today
  ), clock as (
    select *, extract(isodow from today)::integer as weekday from context
  )
  select jsonb_build_object(
    'water', coalesce(g.water_buckets, 0), 'fertilizer', coalesce(g.fertilizer_bags, 0),
    'exp', coalesce(g.exp, 0), 'today', c.today, 'week_day', c.weekday, 'plant_name', g.plant_name,
    'watered_today', case when g.exp_date = c.today then g.watered_today else 0 end,
    'fertilized_today', case when g.exp_date = c.today then g.fertilized_today else 0 end,
    'weekly_claims', coalesce(rewards.claims, '[]'::jsonb),
    'checked_in_today', coalesce(rewards.checked_in, false),
    'sets_rewarded_today', coalesce(rewards.sets_rewarded, 0)
  )
  from clock c
  left join public.office_gardens g on g.user_id = c.owner_id
  cross join lateral (
    select jsonb_agg(extract(isodow from r.reward_date)::integer order by r.reward_date)
        filter (where r.kind = 0) as claims,
      bool_or(r.reward_date = c.today) filter (where r.kind = 0) as checked_in,
      count(*) filter (where r.kind > 0 and r.reward_date = c.today) as sets_rewarded
    from public.office_garden_exp_rewards r
    where r.user_id = c.owner_id and r.reward_date between c.today - (c.weekday - 1) and c.today
  ) rewards
  where c.owner_id is not null;
$$;

create function public.office_garden_rename_plant(p_name text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  plant_label text := regexp_replace(p_name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if owner_id is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  if plant_label is null or char_length(plant_label) not between 1 and 40 or plant_label ~ '[[:cntrl:]]' then
    raise exception 'Invalid plant name' using errcode = '22023';
  end if;
  insert into public.office_gardens as g (user_id, plant_name) values (owner_id, plant_label)
  on conflict (user_id) do update set plant_name = excluded.plant_name;
  return public.office_garden_exp_state();
end;
$$;

revoke all on function public.office_garden_rename_plant(text) from public, anon, authenticated;
grant execute on function public.office_garden_rename_plant(text) to authenticated;

notify pgrst, 'reload schema';
commit;
