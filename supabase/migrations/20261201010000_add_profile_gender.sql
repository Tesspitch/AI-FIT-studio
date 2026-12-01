alter table public.profiles
  add column if not exists gender text
    constraint profiles_gender_check check (gender in ('male', 'female', 'other'));
