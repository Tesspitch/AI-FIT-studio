begin;

create table public.workout_pain_assessments (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  score smallint not null check (score between 0 and 10),
  completed_at timestamptz not null default now()
);

insert into public.workout_pain_assessments (user_id, score, completed_at)
select user_id, post_workout_pain_score, completed_at from public.workout_satisfaction_surveys
where post_workout_pain_score is not null;

alter table public.workout_pain_assessments enable row level security;
revoke all on public.workout_pain_assessments from public, anon, authenticated;
grant select on public.workout_pain_assessments to authenticated;
grant insert (score) on public.workout_pain_assessments to authenticated;
create policy "Read own pain assessment" on public.workout_pain_assessments
for select to authenticated using (user_id = (select auth.uid()));
create policy "Submit own pain assessment after a completed workout" on public.workout_pain_assessments
for insert to authenticated with check (
  user_id = (select auth.uid())
  and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  and exists (select 1 from public.workout_sessions
    where user_id = (select auth.uid()) and status = 'completed' and ended_at is not null)
);

alter policy "Submit own survey after a completed workout" on public.workout_satisfaction_surveys
rename to "Submit own website satisfaction survey";
alter policy "Submit own website satisfaction survey" on public.workout_satisfaction_surveys
to authenticated with check (
  user_id = (select auth.uid())
  and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  and (post_workout_pain_score is null or exists (select 1 from public.workout_sessions
    where user_id = (select auth.uid()) and status = 'completed' and ended_at is not null))
);

create function public.workout_pain_status() returns text
language sql stable security invoker set search_path = ''
as $$
  select case
    when exists (select 1 from public.workout_pain_assessments where user_id = (select auth.uid()))
      or exists (select 1 from public.workout_satisfaction_surveys
        where user_id = (select auth.uid()) and post_workout_pain_score is not null) then 'completed'
    when exists (select 1 from public.workout_sessions
      where user_id = (select auth.uid()) and status = 'completed' and ended_at is not null) then 'required'
    else 'not_due'
  end;
$$;
revoke all on function public.workout_pain_status() from public, anon;
grant execute on function public.workout_pain_status() to authenticated;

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
