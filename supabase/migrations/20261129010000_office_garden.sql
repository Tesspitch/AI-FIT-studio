begin;

create table public.office_gardens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  fertilizer integer not null default 0 check (fertilizer >= 0),
  water integer not null default 0 check (water >= 0),
  care_count integer not null default 0 check (care_count >= 0),
  check_in_day integer not null default 0 check (check_in_day between 0 and 7),
  last_check_in date
);

alter table public.office_gardens enable row level security;
revoke all on public.office_gardens from public, anon, authenticated;

create function public.office_garden_state() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'fertilizer', coalesce(garden.fertilizer, 0),
    'water', coalesce(garden.water, 0),
    'care_count', coalesce(garden.care_count, 0),
    'cycle_day', case when garden.check_in_day = 7 and garden.last_check_in < clock.today
      then 0 else coalesce(garden.check_in_day, 0) end,
    'checked_in_today', coalesce(garden.last_check_in >= clock.today, false),
    'today', clock.today
  )
  from (select (now() at time zone 'Asia/Bangkok')::date as today) as clock
  left join public.office_gardens as garden on garden.user_id = (select auth.uid())
  where (select auth.uid()) is not null;
$$;

create function public.office_garden_check_in(p_expected_date date) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if owner_id is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if p_expected_date is not distinct from today then
    insert into public.office_gardens (user_id) values (owner_id) on conflict (user_id) do nothing;
    update public.office_gardens as garden
    set fertilizer = garden.fertilizer + 10 + 5 * (garden.check_in_day % 7),
      check_in_day = garden.check_in_day % 7 + 1,
      last_check_in = today
    where garden.user_id = owner_id and (garden.last_check_in is null or garden.last_check_in < today);
  end if;
  return public.office_garden_state();
end;
$$;

create function public.office_garden_care(p_expected_care_count integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  update public.office_gardens as garden
  set fertilizer = garden.fertilizer - 25,
    water = garden.water - 20,
    care_count = garden.care_count + 1
  where garden.user_id = owner_id and garden.care_count = p_expected_care_count
    and garden.fertilizer >= 25 and garden.water >= 20;
  return public.office_garden_state();
end;
$$;

-- Rewards share the workout transaction. Existing session IDs already deduplicate saves.
-- Writes go through the existing RPCs, which validate inputs and derive the owner from auth.uid().
revoke insert, update on public.workout_sessions, public.workout_exercises, public.rep_evaluations from anon, authenticated;
alter function public.save_shoulder_raise_demo(uuid, timestamptz, timestamptz, jsonb) security definer;
alter function public.save_maneevej_routine(uuid, timestamptz, timestamptz, jsonb) security definer;
alter function public.save_maneevej_routine_v2(uuid, timestamptz, timestamptz, jsonb) security definer;

create function public.office_garden_reward_workout() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.user_id = auth.uid() and new.status = 'completed' and new.total_reps > 0
    and new.scoring_version in ('shoulder-raise-demo-v1', 'maneevej-completion-v1', 'maneevej-quality-v2') then
    insert into public.office_gardens as garden (user_id, water) values (new.user_id, 20)
    on conflict (user_id) do update set water = garden.water + excluded.water;
  end if;
  return new;
end;
$$;

create trigger office_garden_reward_saved_workout after insert on public.workout_sessions
for each row execute function public.office_garden_reward_workout();

revoke all on function public.office_garden_reward_workout() from public, anon, authenticated;
revoke all on function public.office_garden_state(), public.office_garden_check_in(date),
  public.office_garden_care(integer) from public, anon, authenticated;
grant execute on function public.office_garden_state(), public.office_garden_check_in(date),
  public.office_garden_care(integer) to authenticated;

notify pgrst, 'reload schema';
commit;
