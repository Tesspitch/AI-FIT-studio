begin;

create or replace function public.save_maneevej_routine_v2(
  p_session_id uuid, p_started_at timestamptz, p_ended_at timestamptz, p_rounds jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  version constant text := 'maneevej-quality-v2';
  exercise_ids constant uuid[] := array[
    'b916b62e-fe44-407d-a781-6f038abf2f01', 'b916b62e-fe44-407d-a781-6f038abf2f02',
    'b916b62e-fe44-407d-a781-6f038abf2f03', 'b916b62e-fe44-407d-a781-6f038abf2f04',
    'b916b62e-fe44-407d-a781-6f038abf2f05'
  ]::uuid[];
  saved_id uuid;
  total_rounds integer;
  rounds_per_exercise integer;
begin
  if owner_id is null then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if p_session_id is null or p_started_at is null or p_ended_at is null or p_ended_at < p_started_at
    or jsonb_typeof(p_rounds) is distinct from 'array' then
    raise exception 'Invalid routine payload' using errcode = '22023';
  end if;
  total_rounds := jsonb_array_length(p_rounds);
  if total_rounds not in (5, 10) or exists (
    select 1 from jsonb_array_elements(p_rounds) as item(value)
    where jsonb_typeof(item.value -> 'elapsed_ms') is distinct from 'number'
       or (item.value ->> 'elapsed_ms')::integer <= 0
       or not (item.value ? 'score')
       or jsonb_typeof(item.value -> 'score') not in ('null', 'number')
       or (item.value ->> 'score')::numeric not between 0 and 100
       or jsonb_typeof(item.value -> 'completed') is distinct from 'boolean'
       or (item.value -> 'score' = 'null'::jsonb and (item.value ->> 'completed')::boolean)
  ) then
    raise exception 'Invalid routine round' using errcode = '22023';
  end if;

  rounds_per_exercise := total_rounds / cardinality(exercise_ids);

  insert into public.profiles (id) values (owner_id) on conflict (id) do nothing;

  insert into public.workout_sessions (
    id, user_id, started_at, ended_at, status, total_reps, correct_reps, scoring_version
  ) values (p_session_id, owner_id, p_started_at, p_ended_at, 'completed', total_rounds, 0, version)
  on conflict (id) do nothing returning id into saved_id;

  if saved_id is null then
    if exists (select 1 from public.workout_sessions as saved
      where saved.id = p_session_id and saved.user_id = owner_id and saved.scoring_version = version and saved.total_reps = total_rounds) then
      return p_session_id;
    end if;
    raise exception 'Session unavailable' using errcode = '42501';
  end if;

  insert into public.workout_exercises (
    session_id, exercise_id, total_reps, correct_reps, overall_score, evaluation_config_snapshot
  )
  select saved_id, exercise_ids[rounds.exercise_position], rounds_per_exercise,
    count(*) filter (where rounds.completed), avg(rounds.score),
    jsonb_build_object('version', version, 'position', rounds.exercise_position,
      'duration_ms', sum(rounds.elapsed_ms), 'scored_rounds', count(rounds.score))
  from (
    select ((item.ordinality - 1) / rounds_per_exercise + 1)::integer as exercise_position,
      (item.value ->> 'score')::numeric as score, (item.value ->> 'completed')::boolean as completed,
      (item.value ->> 'elapsed_ms')::integer as elapsed_ms
    from jsonb_array_elements(p_rounds) with ordinality as item(value, ordinality)
  ) as rounds
  group by rounds.exercise_position;

  update public.workout_sessions as session
  set overall_score = totals.score, correct_reps = totals.detected
  from (
    select round(avg(entry.overall_score), 1) as score, sum(entry.correct_reps)::integer as detected
    from public.workout_exercises as entry where entry.session_id = saved_id
  ) as totals
  where session.id = saved_id;

  return saved_id;
end;
$$;

revoke all on function public.save_maneevej_routine_v2(uuid, timestamptz, timestamptz, jsonb) from public, anon;
grant execute on function public.save_maneevej_routine_v2(uuid, timestamptz, timestamptz, jsonb) to authenticated;
create or replace function public.office_garden_award_sets(p_owner uuid, p_session uuid, p_sets integer) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Bangkok')::date;
  remaining integer;
  awarded integer;
begin
  insert into public.office_gardens (user_id) values (p_owner) on conflict (user_id) do nothing;
  perform 1 from public.office_gardens where user_id = p_owner for update;

  select greatest(p_sets - count(*)::integer, 0) into remaining
  from public.office_garden_exp_rewards where user_id = p_owner and session_id = p_session;

  insert into public.office_garden_exp_rewards (user_id, reward_date, kind, session_id)
  select p_owner, today, slot.kind, p_session
  from generate_series(1, 2) as slot(kind)
  where not exists (
    select 1 from public.office_garden_exp_rewards reward
    where reward.user_id = p_owner and reward.kind = slot.kind
      and (reward.reward_date = today or reward.session_id = p_session)
  )
  order by slot.kind
  limit remaining
  on conflict do nothing;

  get diagnostics awarded = row_count;
  if awarded > 0 then
    update public.office_gardens as g
    set fertilizer_bags = g.fertilizer_bags + awarded
    where g.user_id = p_owner;
  end if;
  return awarded;
end;
$$;

create or replace function public.office_garden_reward_workout() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.user_id = auth.uid() and new.status = 'completed'
    and new.scoring_version = 'maneevej-quality-v2' and new.total_reps in (5, 10) then
    perform public.office_garden_award_sets(new.user_id, new.id, new.total_reps / 5);
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';

commit;
