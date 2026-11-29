begin;

create table public.office_garden_check_ins (
  user_id uuid not null references auth.users(id) on delete cascade,
  check_in_date date not null,
  reward integer not null check (reward between 10 and 40),
  primary key (user_id, check_in_date)
);

alter table public.office_garden_check_ins enable row level security;
revoke all on public.office_garden_check_ins from public, anon, authenticated;

-- The previous schema recorded only the last known date. Keep that claim and its
-- actual reward in the current week without guessing earlier dates.
insert into public.office_garden_check_ins (user_id, check_in_date, reward)
select garden.user_id, garden.last_check_in, 10 + 5 * (garden.check_in_day - 1)
from public.office_gardens as garden
cross join (select (now() at time zone 'Asia/Bangkok')::date as today) as clock
where garden.check_in_day between 1 and 7
  and garden.last_check_in between clock.today - (extract(isodow from clock.today)::integer - 1) and clock.today;

create or replace function public.office_garden_state() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with clock as (
    select today, extract(isodow from today)::integer as weekday
    from (select (now() at time zone 'Asia/Bangkok')::date as today) as calendar
  )
  select jsonb_build_object(
    'fertilizer', coalesce(garden.fertilizer, 0),
    'water', coalesce(garden.water, 0),
    'care_count', coalesce(garden.care_count, 0),
    'applied_fertilizer', coalesce(garden.applied_fertilizer, 0),
    'applied_water', coalesce(garden.applied_water, 0),
    'cycle_day', week.claim_count,
    'week_day', clock.weekday,
    'weekly_claims', coalesce(week.claims, '[]'::jsonb),
    'checked_in_today', coalesce(week.checked_today, false),
    'today', clock.today
  )
  from clock
  left join public.office_gardens as garden on garden.user_id = (select auth.uid())
  cross join lateral (
    select count(*) as claim_count, bool_or(entry.check_in_date = clock.today) as checked_today,
      jsonb_agg(jsonb_build_object('day', extract(isodow from entry.check_in_date)::integer, 'reward', entry.reward)
        order by entry.check_in_date) as claims
    from public.office_garden_check_ins as entry
    where entry.user_id = (select auth.uid())
      and entry.check_in_date between clock.today - (clock.weekday - 1) and clock.today
  ) as week
  where (select auth.uid()) is not null;
$$;

create or replace function public.office_garden_check_in(p_expected_date date) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Bangkok')::date;
  weekday integer := extract(isodow from today)::integer;
  fertilizer_reward integer;
begin
  if owner_id is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if p_expected_date = today then
    insert into public.office_garden_check_ins (user_id, check_in_date, reward)
    values (owner_id, today, 10 + 5 * (weekday - 1))
    on conflict (user_id, check_in_date) do nothing returning reward into fertilizer_reward;

    if fertilizer_reward is not null then
      insert into public.office_gardens as garden (user_id, fertilizer, check_in_day, last_check_in)
      values (owner_id, fertilizer_reward, weekday, today)
      on conflict (user_id) do update set fertilizer = garden.fertilizer + excluded.fertilizer,
        check_in_day = excluded.check_in_day, last_check_in = excluded.last_check_in;
    end if;
  end if;
  return public.office_garden_state();
end;
$$;

notify pgrst, 'reload schema';
commit;
