begin;

create table if not exists public.maneevej_set_pain_assessments (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  set_number smallint not null check (set_number between 1 and 2),
  score smallint not null check (score between 0 and 10),
  completed_at timestamptz not null default now(),
  primary key (user_id, session_id, set_number)
);

-- A set can be completed before the full workout exists in history.
alter table public.maneevej_set_pain_assessments enable row level security;
revoke all on public.maneevej_set_pain_assessments from public, anon, authenticated;

create or replace function public.save_maneevej_set_pain(
  p_session_id uuid, p_set_number integer, p_score integer, p_started_at timestamptz, p_elapsed_ms integer[]
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if p_session_id is null or p_started_at is null or not isfinite(p_started_at)
    or p_set_number is null or p_set_number not between 1 and 2
    or p_score is null or p_score not between 0 and 10
    or cardinality(p_elapsed_ms) is distinct from p_set_number * 5
    or exists (select 1 from unnest(p_elapsed_ms) as round(ms) where ms is null or ms <= 0)
    or p_started_at + (select sum(ms) from unnest(p_elapsed_ms) as round(ms)) * interval '1 millisecond'
      > now() + interval '3 seconds' then
    raise exception 'Invalid set assessment' using errcode = '22023';
  end if;

  insert into public.maneevej_set_pain_assessments (user_id, session_id, set_number, score)
  values (owner_id, p_session_id, p_set_number, p_score)
  on conflict (user_id, session_id, set_number) do nothing;
end;
$$;

revoke all on function public.save_maneevej_set_pain(uuid, integer, integer, timestamptz, integer[]) from public, anon;
grant execute on function public.save_maneevej_set_pain(uuid, integer, integer, timestamptz, integer[]) to authenticated;

create or replace function public.momo_admin_user_report(p_user_id uuid, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.momo_report_require_admin();
  return (
    select jsonb_build_object(
      'profile', jsonb_build_object('display_name', p.display_name, 'age', p.age, 'gender', p.gender,
        'height_cm', p.height_cm, 'weight_kg', p.weight_kg),
      'screening', (select to_jsonb(s) - 'user_id' from public.first_login_screenings s where s.user_id = u.id),
      'survey', (select to_jsonb(s) - 'user_id' from public.workout_satisfaction_surveys s where s.user_id = u.id),
      'post_workout_pain', coalesce(
        (select to_jsonb(a) - 'user_id' from public.workout_pain_assessments a where a.user_id = u.id),
        (select jsonb_build_object('score', s.post_workout_pain_score, 'completed_at', s.completed_at)
          from public.workout_satisfaction_surveys s where s.user_id = u.id and s.post_workout_pain_score is not null)
      ),
      'set_pain_assessments', (
        select coalesce(jsonb_agg(to_jsonb(a) - 'user_id' order by a.completed_at desc, a.session_id, a.set_number), '[]'::jsonb)
        from public.maneevej_set_pain_assessments a where a.user_id = u.id
      ),
      'workouts', (
        select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'started_at', w.started_at,
          'duration_seconds', coalesce(i.active_seconds, extract(epoch from w.ended_at - w.started_at)),
          'score', w.overall_score, 'exercises', i.exercises) order by w.started_at desc, w.id), '[]'::jsonb)
        from (
          select id, started_at, ended_at, overall_score from public.workout_sessions
          where user_id = p_user_id and status = 'completed'
          order by started_at desc, id limit 21 offset greatest(p_offset, 0)
        ) w
        cross join lateral (
          select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'score', we.overall_score)
            order by we.evaluation_config_snapshot ->> 'position', e.name), '[]'::jsonb) as exercises,
            sum(case when jsonb_typeof(we.evaluation_config_snapshot -> 'duration_ms') = 'number'
              then (we.evaluation_config_snapshot ->> 'duration_ms')::numeric / 1000 end) as active_seconds
          from public.workout_exercises we join public.exercises e on we.exercise_id = e.id
          where we.session_id = w.id
        ) i
      )
    ) from auth.users u left join public.profiles p on p.id = u.id
    where u.id = p_user_id and not coalesce(u.is_anonymous, false)
  );
end;
$$;

notify pgrst, 'reload schema';
commit;
