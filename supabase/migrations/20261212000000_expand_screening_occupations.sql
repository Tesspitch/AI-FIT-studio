begin;

alter table public.first_login_screenings
  drop constraint first_login_screenings_occupation_category_check,
  add constraint first_login_screenings_occupation_category_check check (occupation_category in (
    'employee', 'government_worker', 'student', 'service', 'driver', 'field_worker', 'other', 'office_worker'
  ));

commit;
