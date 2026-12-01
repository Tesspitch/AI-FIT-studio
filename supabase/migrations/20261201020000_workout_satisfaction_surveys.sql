begin;

create table public.workout_satisfaction_surveys (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  design_score smallint not null check (design_score between 1 and 5),
  usability_score smallint not null check (usability_score between 1 and 5),
  guidance_score smallint not null check (guidance_score between 1 and 5),
  motivation_score smallint not null check (motivation_score between 1 and 5),
  overall_score smallint not null check (overall_score between 1 and 5),
  completed_at timestamptz not null default now()
);

alter table public.workout_satisfaction_surveys enable row level security;
revoke all on public.workout_satisfaction_surveys from public, anon, authenticated;
grant select on public.workout_satisfaction_surveys to authenticated;
grant insert (design_score, usability_score, guidance_score, motivation_score, overall_score)
  on public.workout_satisfaction_surveys to authenticated;

create policy "Read own workout satisfaction survey" on public.workout_satisfaction_surveys
for select to authenticated using (user_id = (select auth.uid()));

create policy "Submit own survey after a completed workout" on public.workout_satisfaction_surveys
for insert to authenticated with check (
  user_id = (select auth.uid())
  and not coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
  and exists (
    select 1 from public.workout_sessions
    where user_id = (select auth.uid()) and status = 'completed' and ended_at is not null
  )
);

create function public.workout_satisfaction_status() returns text
language sql stable security invoker set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.workout_satisfaction_surveys where user_id = (select auth.uid())
    ) then 'completed'
    when exists (
      select 1 from public.workout_sessions
      where user_id = (select auth.uid()) and status = 'completed' and ended_at is not null
    ) then 'required'
    else 'not_due'
  end;
$$;

revoke all on function public.workout_satisfaction_status() from public, anon;
grant execute on function public.workout_satisfaction_status() to authenticated;

notify pgrst, 'reload schema';
commit;
