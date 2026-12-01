begin;

alter table public.office_gardens
  add column water_buckets integer not null default 0 check (water_buckets >= 0),
  add column fertilizer_bags integer not null default 0 check (fertilizer_bags >= 0),
  add column exp bigint not null default 0 check (exp >= 0),
  add column exp_date date,
  add column watered_today integer not null default 0 check (watered_today between 0 and 1),
  add column fertilized_today integer not null default 0 check (fertilized_today between 0 and 2);

-- Convert whole units at the previous care prices and preserve the attained plant level.
update public.office_gardens set water_buckets = water / 20, fertilizer_bags = fertilizer / 25,
  exp = case
    when care_count + least(applied_water / 20, applied_fertilizer / 25) >= 10 then 105
    when care_count + least(applied_water / 20, applied_fertilizer / 25) >= 6 then 60
    when care_count + least(applied_water / 20, applied_fertilizer / 25) >= 3 then 30
    when care_count + least(applied_water / 20, applied_fertilizer / 25) >= 1 then 15
    else 0 end;

create table public.office_garden_exp_rewards (
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_date date not null,
  kind smallint not null check (kind between 0 and 2),
  session_id uuid,
  primary key (user_id, reward_date, kind),
  unique (user_id, session_id, kind),
  check ((kind = 0) = (session_id is null))
);
alter table public.office_garden_exp_rewards enable row level security;
revoke all on public.office_garden_exp_rewards from public, anon, authenticated;

create function public.office_garden_exp_state() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with context as (
    select auth.uid() as owner_id, (now() at time zone 'Asia/Bangkok')::date as today
  ), clock as (
    select *, extract(isodow from today)::integer as weekday from context
  )
  select jsonb_build_object(
    'water', coalesce(g.water_buckets, 0), 'fertilizer', coalesce(g.fertilizer_bags, 0),
    'exp', coalesce(g.exp, 0), 'today', c.today, 'week_day', c.weekday,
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

create function public.office_garden_exp_check_in(p_expected_date date) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if owner_id is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  if p_expected_date = today then
    insert into public.office_garden_exp_rewards (user_id, reward_date, kind) values (owner_id, today, 0)
    on conflict do nothing;
    if found then
      insert into public.office_gardens as g (user_id, water_buckets) values (owner_id, 1)
      on conflict (user_id) do update set water_buckets = g.water_buckets + 1;
    end if;
  end if;
  return public.office_garden_exp_state();
end;
$$;

create function public.office_garden_exp_apply(p_resource text, p_expected_exp bigint, p_expected_date date) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if owner_id is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  if p_resource is null or p_resource not in ('water', 'fertilizer') then
    raise exception 'Invalid resource' using errcode = '22023';
  end if;
  if p_expected_date = today then
    update public.office_gardens as g set
      exp = g.exp + 5, exp_date = today,
      water_buckets = g.water_buckets - (p_resource = 'water')::integer,
      fertilizer_bags = g.fertilizer_bags - (p_resource = 'fertilizer')::integer,
      watered_today = (case when g.exp_date = today then g.watered_today else 0 end) + (p_resource = 'water')::integer,
      fertilized_today = (case when g.exp_date = today then g.fertilized_today else 0 end) + (p_resource = 'fertilizer')::integer
    where g.user_id = owner_id and g.exp = p_expected_exp and (
      (p_resource = 'water' and g.water_buckets > 0 and (g.exp_date is distinct from today or g.watered_today < 1))
      or (p_resource = 'fertilizer' and g.fertilizer_bags > 0 and (g.exp_date is distinct from today or g.fertilized_today < 2))
    );
  end if;
  return public.office_garden_exp_state();
end;
$$;

create function public.office_garden_award_sets(p_owner uuid, p_session uuid, p_sets integer) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  awarded integer;
begin
  insert into public.office_garden_exp_rewards (user_id, reward_date, kind, session_id)
  select p_owner, (now() at time zone 'Asia/Bangkok')::date, set_number, p_session
  from generate_series(1, p_sets) as set_number
  on conflict do nothing;
  get diagnostics awarded = row_count;
  if awarded > 0 then
    insert into public.office_gardens as g (user_id, fertilizer_bags) values (p_owner, awarded)
    on conflict (user_id) do update set fertilizer_bags = g.fertilizer_bags + awarded;
  end if;
  return awarded;
end;
$$;

create function public.office_garden_first_set(p_session uuid, p_started_at timestamptz, p_elapsed_ms integer[])
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  if p_session is null or p_started_at is null or p_started_at < now() - interval '12 hours'
    or cardinality(p_elapsed_ms) is distinct from 5
    or exists (select 1 from unnest(p_elapsed_ms) as ms where ms is null or ms not between 2000 and 600000)
    or p_started_at + (select sum(ms) from unnest(p_elapsed_ms) as ms) * interval '1 millisecond' > now() + interval '3 seconds' then
    raise exception 'Invalid set completion' using errcode = '22023';
  end if;
  return public.office_garden_award_sets(owner_id, p_session, 1) > 0;
end;
$$;

create or replace function public.office_garden_reward_workout() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.user_id = auth.uid() and new.status = 'completed'
    and new.scoring_version = 'maneevej-quality-v2' and new.total_reps = 10 then
    perform public.office_garden_award_sets(new.user_id, new.id, 2);
  end if;
  return new;
end;
$$;

revoke all on function public.office_garden_award_sets(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.office_garden_exp_state(), public.office_garden_exp_check_in(date),
  public.office_garden_exp_apply(text, bigint, date), public.office_garden_first_set(uuid, timestamptz, integer[])
  from public, anon, authenticated;
grant execute on function public.office_garden_exp_state(), public.office_garden_exp_check_in(date),
  public.office_garden_exp_apply(text, bigint, date), public.office_garden_first_set(uuid, timestamptz, integer[])
  to authenticated;

notify pgrst, 'reload schema';
commit;
