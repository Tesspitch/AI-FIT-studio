begin;

alter table public.first_login_screenings
  add column occupation_category text check (occupation_category in (
    'office_worker', 'student', 'service', 'driver', 'field_worker', 'other'
  )),
  add column exercise_frequency text check (exercise_frequency in (
    'none', 'one_to_two_days', 'three_to_five_days', 'six_to_seven_days'
  )),
  add column exercise_duration text check (exercise_duration in (
    'none', 'under_fifteen_minutes', 'fifteen_to_thirty_minutes', 'thirty_one_to_sixty_minutes', 'over_sixty_minutes'
  )),
  add column sitting_duration text check (sitting_duration in (
    'under_thirty_minutes', 'thirty_minutes_to_one_hour', 'one_to_two_hours', 'over_two_hours'
  )),
  add column movement_frequency text check (movement_frequency in (
    'every_thirty_minutes', 'every_hour', 'every_two_hours', 'every_three_hours_or_more', 'rarely'
  )),
  add constraint first_login_screenings_extended_answers_complete check (
    num_nonnulls(occupation_category, exercise_frequency, exercise_duration, sitting_duration, movement_frequency) in (0, 5)
  );

grant insert (occupation_category, exercise_frequency, exercise_duration, sitting_duration, movement_frequency)
  on table public.first_login_screenings to authenticated;

notify pgrst, 'reload schema';
commit;
