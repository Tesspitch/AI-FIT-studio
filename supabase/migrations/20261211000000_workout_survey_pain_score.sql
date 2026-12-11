begin;

alter table public.workout_satisfaction_surveys
  add column post_workout_pain_score smallint
    check (post_workout_pain_score between 0 and 10);

grant insert (post_workout_pain_score) on public.workout_satisfaction_surveys to authenticated;

notify pgrst, 'reload schema';
commit;
